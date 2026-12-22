import { useState, useEffect } from 'react';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';

export interface OrderReturnItem {
  id: string;
  product_id: string;
  product_name: string;
  product_sku: string;
  price: number;
  quantity: number;
  subtotal: number;
  /** Уже возвращённое количество по этой позиции заказа (из предыдущих частичных возвратов) */
  already_returned?: number;
}

export interface ReturnItem extends OrderReturnItem {
  return_quantity: number;
}

export const QUICK_RETURN_REASONS = ['Брак', 'Повреждение', 'Перепутали товар'];

export interface UseOrderReturnParams {
  orderId: string;
  orderNumber: string;
  storeId: string;
  isOpen: boolean;
  onSuccess: () => void;
  onClose: () => void;
}

export function useOrderReturn({
  orderId,
  orderNumber,
  storeId,
  isOpen,
  onSuccess,
  onClose,
}: UseOrderReturnParams) {
  const { user } = useAuth();
  const [returnType, setReturnType] = useState<'full' | 'partial'>('full');
  const [orderItems, setOrderItems] = useState<OrderReturnItem[]>([]);
  const [returnItems, setReturnItems] = useState<ReturnItem[]>([]);
  const [reason, setReason] = useState('');
  const [refundAmount, setRefundAmount] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen && orderId) {
      loadOrderItems();
    }
  }, [isOpen, orderId]);

  useEffect(() => {
    if (returnType === 'full') {
      setReturnItems(orderItems.map(item => ({
        ...item,
        return_quantity: getQuantityAvailable(item),
      })));
    } else {
      setReturnItems(orderItems.map(item => ({
        ...item,
        return_quantity: 0,
      })));
    }
  }, [returnType, orderItems]);

  useEffect(() => {
    const total = returnItems.reduce((sum, item) => {
      return sum + item.price * item.return_quantity;
    }, 0);
    setRefundAmount(total);
  }, [returnItems]);

  /** Доступное к возврату количество по позиции (с учётом уже возвращённого) */
  function getQuantityAvailable(item: OrderReturnItem): number {
    const returned = item.already_returned ?? 0;
    return Math.max(0, item.quantity - returned);
  }

  async function loadOrderItems() {
    const { data: itemsData } = await apiClient
      .from('order_items')
      .select('*')
      .eq('order_id', orderId)
      .execute();

    if (!itemsData?.length) {
      setOrderItems([]);
      return;
    }

    const { data: returnsData } = await apiClient
      .from('order_returns')
      .select('id')
      .eq('order_id', orderId)
      .execute();

    const returnIds = (returnsData ?? []).map((r: { id: string }) => r.id);
    let alreadyReturnedByOrderItemId: Record<string, number> = {};

    if (returnIds.length > 0) {
      const { data: returnItemsData } = await apiClient
        .from('order_return_items')
        .select('order_item_id, quantity')
        .in('order_return_id', returnIds)
        .execute();

      for (const row of returnItemsData ?? []) {
        const oiId = row.order_item_id;
        if (oiId) {
          alreadyReturnedByOrderItemId[oiId] = (alreadyReturnedByOrderItemId[oiId] ?? 0) + Number(row.quantity ?? 0);
        }
      }
    }

    const itemsWithReturned: OrderReturnItem[] = itemsData.map((item: OrderReturnItem) => ({
      ...item,
      already_returned: alreadyReturnedByOrderItemId[item.id] ?? 0,
    }));

    setOrderItems(itemsWithReturned);
  }

  function updateReturnQuantity(index: number, quantity: number) {
    const updated = [...returnItems];
    const maxQty = getQuantityAvailable(orderItems[index]);
    updated[index].return_quantity = Math.max(0, Math.min(quantity, maxQty));
    setReturnItems(updated);
  }

  function handleQuickReason(quickReason: string) {
    setReason(prev =>
      prev.includes(quickReason)
        ? prev.replace(quickReason, '').trim()
        : prev ? `${prev} ${quickReason}` : quickReason
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const itemsToReturn = returnItems.filter(item => item.return_quantity > 0);
    if (itemsToReturn.length === 0) {
      alert('Выберите товары для возврата');
      return;
    }

    setLoading(true);
    try {
      const { data: returnData, error: returnError } = await apiClient
        .from('order_returns')
        .insert({
          order_id: orderId,
          store_id: storeId,
          return_type: returnType,
          return_amount: refundAmount,
          return_reason: reason,
        })
        .select('*')
        .single()
        .execute();

      if (returnError) throw returnError;

      const returnItemsData = itemsToReturn.map(item => ({
        return_id: returnData.id,
        order_item_id: item.id,
        product_id: item.product_id,
        product_name: item.product_name,
        product_sku: item.product_sku,
        quantity: item.return_quantity,
        price: item.price,
        subtotal: item.price * item.return_quantity,
      }));

      const { error: itemsError } = await apiClient
        .from('order_return_items')
        .insert(returnItemsData)
        .execute();

      if (itemsError) throw itemsError;

      const updateData: Record<string, unknown> = {
        return_amount: refundAmount,
      };
      if (returnType === 'full') {
        updateData.status = 'returned';
      }

      const { error: orderError } = await apiClient
        .from('orders')
        .update(updateData)
        .eq('id', orderId)
        .execute();

      if (orderError) throw orderError;

      // Запись в историю оплат (возврат — отрицательная сумма), пересчёт «Оплачено» на бэкенде
      const { error: paymentError } = await apiClient
        .from('payments')
        .insert({
          order_id: orderId,
          amount: -refundAmount,
          payment_method: 'refund',
          notes: `Возврат заказа ${orderNumber}. ${reason || 'Без указания причины'}`,
        })
        .execute();

      if (paymentError) throw paymentError;

      for (const item of itemsToReturn) {
        const { data: product } = await apiClient
          .from('products')
          .select('stock_quantity')
          .eq('id', item.product_id)
          .single()
          .execute();

        if (product) {
          await apiClient
            .from('products')
            .update({
              stock_quantity: product.stock_quantity + item.return_quantity,
            })
            .eq('id', item.product_id)
            .execute();
        }

        await apiClient
          .from('inventory_transactions')
          .insert({
            store_id: storeId,
            product_id: item.product_id,
            quantity: item.return_quantity,
            type: 'return',
            notes: `Возврат из заказа ${orderNumber}`,
            reference_id: orderId,
            reference_type: 'order',
          })
          .execute();
      }

      // Комментарий с типом возврата и составом для отображения в истории статусов
      const typeLabel = returnType === 'full' ? 'Полный возврат' : 'Частичный возврат';
      const itemsText = itemsToReturn
        .map((i) => `${i.product_name} — ${i.return_quantity} шт`)
        .join('; ');
      const historyComment =
        returnType === 'full'
          ? `${typeLabel}. Причина: ${reason || '—'}`
          : `${typeLabel}: ${itemsText}. Причина: ${reason || '—'}`;

      await apiClient
        .from('order_status_history')
        .insert({
          order_id: orderId,
          status: 'returned',
          changed_by: user?.id,
          comment: historyComment,
        })
        .execute();

      onSuccess();
      onClose();
    } catch (error: unknown) {
      console.error('Error creating return:', error);
      const message = error instanceof Error ? error.message : String(error);
      alert(`Ошибка при создании возврата: ${message}`);
    } finally {
      setLoading(false);
    }
  }

  return {
    returnType,
    setReturnType,
    returnItems,
    reason,
    setReason,
    refundAmount,
    loading,
    updateReturnQuantity,
    handleQuickReason,
    handleSubmit,
  };
}
