import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { useAuth } from '../contexts/AuthContext';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import { sendTelegramNotification, formatOrderStatusNotification, formatPaymentNotification } from '../lib/telegram';
import { useStore } from '../contexts/StoreContext';
import { useToast } from '../components/ToastContainer';
import ConfirmModal from '../components/ConfirmModal';
import { useCurrency } from '../hooks/useCurrency';
import { ArrowLeft, Calendar, User, Phone, MapPin, CreditCard, Package, Clock, Plus, CheckCircle, FileText, Printer, ClipboardList, Award, ShoppingCart, Percent, CreditCard as Edit, Download, AlertCircle } from 'lucide-react';
import { generatePickerChecklistHTML, exportOrderToExcel } from '../lib/export';
import { generateInvoiceHTML, generateTaxInvoiceHTML, downloadDocument, printDocument, printTaxInvoice } from '../lib/documents';
import { generateFormZ2, downloadFormZ2 } from '../lib/form-z2-generator';
import AddPaymentModal from '../components/AddPaymentModal';
import OrderReturnModal from '../components/OrderReturnModal';
import EditOrderModal from '../components/EditOrderModal';
import OrderPickingModal from '../components/OrderPickingModal';
import { statusConfig, deliveryMethodLabels, paymentMethodLabels } from '../lib/constants';
import { getPaymentMethodLabel } from '../lib/localization';
import { Order, OrderItem } from '../types';

type OrderItemWithProduct = OrderItem & {
  product?: {
    image_url: string | null;
  };
};
type OrderHistory = Database['public']['Tables']['order_status_history']['Row'] & {
  changed_by_profile?: { full_name: string };
};
type Payment = Database['public']['Tables']['payments']['Row'];

type OrderReturnRow = {
  id: string;
  order_id: string;
  return_type: 'full' | 'partial';
  return_amount: number;
  reason?: string | null;
  return_reason?: string | null;
  created_at: string;
};
type OrderReturnItemRow = {
  id: string;
  order_return_id?: string;
  return_id?: string;
  product_name: string;
  product_sku?: string;
  quantity: number;
  price: number;
  subtotal?: number;
};

export default function OrderDetailPage() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { store } = useStore();
  const currency = useCurrency();
  const [order, setOrder] = useState<Order | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [history, setHistory] = useState<OrderHistory[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [pickingSessions, setPickingSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [changingStatus, setChangingStatus] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showPickingModal, setShowPickingModal] = useState(false);
  const [deliveryInfo, setDeliveryInfo] = useState<string>('');
  const [isEditingDeliveryInfo, setIsEditingDeliveryInfo] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showReturnConfirm, setShowReturnConfirm] = useState(false);
  const [customPaymentMethods, setCustomPaymentMethods] = useState<Array<{ id: string; name: string; coefficient: number }>>([]);
  const [showFullHistory, setShowFullHistory] = useState(false);
  const [orderReturns, setOrderReturns] = useState<OrderReturnRow[]>([]);
  const [orderReturnItems, setOrderReturnItems] = useState<OrderReturnItemRow[]>([]);
  const [expandedHistoryReturnId, setExpandedHistoryReturnId] = useState<string | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (orderId) {
      loadOrder();
    }
  }, [orderId]);

  useEffect(() => {
    if (store?.id) {
      loadCustomPaymentMethods();
    }
  }, [store?.id]);

  async function loadCustomPaymentMethods() {
    if (!store?.id) return;

    const result = await apiClient
      .from('custom_payment_methods')
      .select('id, name, coefficient')
      .eq('store_id', store.id)
      .eq('is_active', true);

    if (result.data) {
      setCustomPaymentMethods(result.data);
    }
  }

  async function loadOrder() {
    if (!orderId) return;

    try {
      const [orderData, itemsData, historyData, paymentsData, pickingSessionsData, returnsData] = await Promise.all([
        apiClient.from('orders').select('*').eq('id', orderId).single(),
        apiClient.from('order_items').select('*').eq('order_id', orderId),
        apiClient
          .from('order_status_history')
          .select('*')
          .eq('order_id', orderId)
          .order('created_at', { ascending: false }),
        apiClient
          .from('payments')
          .select('*')
          .eq('order_id', orderId)
          .order('created_at', { ascending: false }),
        apiClient
          .from('order_picking_sessions')
          .select('*')
          .eq('order_id', orderId)
          .eq('status', 'completed')
          .order('completed_at', { ascending: false }),
        apiClient
          .from('order_returns')
          .select('id, order_id, return_type, return_amount, return_reason, created_at')
          .eq('order_id', orderId)
          .order('created_at', { ascending: false }),
      ]);

      if (orderData.data) {
        setOrder(orderData.data);
        setDeliveryInfo(orderData.data.delivery_info || '');
      }
      if (itemsData.data) setItems(itemsData.data);
      if (historyData.data) setHistory(historyData.data as any);
      if (paymentsData.data) setPayments(paymentsData.data);
      if (pickingSessionsData.data) setPickingSessions(pickingSessionsData.data);
      const returns = (returnsData.data ?? []) as OrderReturnRow[];
      setOrderReturns(returns);
      if (returns.length > 0) {
        const returnIds = returns.map((r) => r.id);
        const { data: returnItemsData } = await apiClient
          .from('order_return_items')
          .select('id, order_return_id, return_id, product_name, product_sku, quantity, price, subtotal')
          .in('order_return_id', returnIds)
          .execute();
        setOrderReturnItems((returnItemsData ?? []) as OrderReturnItemRow[]);
      } else {
        setOrderReturnItems([]);
      }
    } catch (error) {
      console.error('Error loading order:', error);
    } finally {
      setLoading(false);
    }
  }

  async function changeStatus(newStatus: string, comment?: string) {
    if (!order || !profile) return;

    // Проверка: нельзя перевести в статус "Сборка" без оплаты или долга
    if (newStatus === 'picking' && order.paid_amount === 0 && !order.is_debt) {
      showToast('Нельзя перевести заказ на сборку без указания данных по оплате', 'warning');
      return;
    }

    const oldStatus = order.status;
    setChangingStatus(true);

    try {
      if (newStatus === 'completed') {
        // Снятие с брони и запись движения (sale). Остаток уже списан при создании заказа.
        for (const item of items) {
          const productResult = await apiClient
            .from('products')
            .select('reserved_quantity')
            .eq('id', item.product_id)
            .single();
          const product = productResult.data;

          if (product) {
            const newReserved = Math.max(0, (product.reserved_quantity ?? 0) - item.quantity);
            await apiClient
              .from('products')
              .update({ reserved_quantity: newReserved })
              .eq('id', item.product_id)
              .execute();

            await apiClient
              .from('inventory_transactions')
              .insert({
                store_id: store!.id,
                product_id: item.product_id,
                variant_id: item.product_variant_id ?? null,
                quantity: -item.quantity,
                type: 'sale',
                reference_type: 'order',
                reference_id: order.id,
                notes: `Заказ №${order.order_number} выполнен`,
              })
              .execute();
          }
        }
      }

      if (newStatus === 'cancelled') {
        // При отмене возвращаем количество на склад (stock_quantity) и снимаем с брони (reserved_quantity)
        for (const item of items) {
          const productResult = await apiClient
            .from('products')
            .select('stock_quantity, reserved_quantity')
            .eq('id', item.product_id)
            .single();
          const product = productResult.data;

          if (product) {
            const updates: { reserved_quantity: number; stock_quantity?: number } = {
              reserved_quantity: Math.max(0, (product.reserved_quantity ?? 0) - item.quantity),
            };
            if (!item.product_variant_id) {
              updates.stock_quantity = (product.stock_quantity ?? 0) + item.quantity;
            }
            await apiClient
              .from('products')
              .update(updates)
              .eq('id', item.product_id)
              .execute();
          }

          if (item.product_variant_id) {
            const variantResult = await apiClient
              .from('product_variants')
              .select('stock_quantity')
              .eq('id', item.product_variant_id)
              .single();
            const variant = variantResult.data;
            if (variant) {
              await apiClient
                .from('product_variants')
                .update({
                  stock_quantity: (variant.stock_quantity ?? 0) + item.quantity,
                })
                .eq('id', item.product_variant_id)
                .execute();
            }
          }
        }
      }

      await apiClient.from('orders').update({ status: newStatus }).eq('id', order.id);

      await apiClient.from('order_status_history').insert({
        order_id: order.id,
        status: newStatus,
        changed_by: profile.id,
        comment: comment || `Статус изменен на "${statusConfig[newStatus as keyof typeof statusConfig].label}"`,
      });

      if (store?.id) {
        const session = localStorage.getItem('session');
        const token = session ? (JSON.parse(session) as { access_token?: string })?.access_token : '';
        fetch(`${import.meta.env.VITE_API_URL || ''}/api/functions/send-order-status-notification`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            order_id: order.id,
            order_number: order.order_number,
            new_status: newStatus,
            customer_name: order.customer_name ?? '',
            customer_phone: order.customer_phone ?? '',
            delivery_method: order.delivery_method ?? '',
            delivery_info: order.delivery_info ?? '',
          }),
        }).catch(err => console.error('Failed to send status change notification:', err));

        if (order.customer_id && newStatus !== 'completed') {
          sendTelegramNotification({
            storeId: store.id,
            eventType: 'order_status_change',
            message: formatOrderStatusNotification(
              order.order_number,
              newStatus,
              order.customer?.full_name || order.customer_name,
              order.customer_phone,
              order.delivery_method || undefined,
              order.delivery_info || undefined
            ),
            userId: order.customer_id,
            newStatus,
          }).catch(err => console.error('Failed to send customer status notification:', err));
        }
      }

      loadOrder();
      if (newStatus === 'cancelled') setShowCancelConfirm(false);
    } catch (error) {
      console.error('Error changing status:', error);
      alert('Ошибка при изменении статуса');
    } finally {
      setChangingStatus(false);
    }
  }

  async function saveDeliveryInfo() {
    if (!order) return;

    try {
      const result = await apiClient
        .from('orders')
        .update({ delivery_info: deliveryInfo })
        .eq('id', order.id);

      if (result.error) throw result.error;
      setIsEditingDeliveryInfo(false);
      loadOrder();
    } catch (error) {
      console.error('Error saving delivery info:', error);
      alert('Ошибка при сохранении информации о доставке');
    }
  }

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </Layout>
    );
  }

  if (!order) {
    return (
      <Layout>
        <div className="text-center py-12">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Заказ не найден</h2>
          <button
            onClick={() => navigate('/orders')}
            className="px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition"
          >
            Вернуться к заказам
          </button>
        </div>
      </Layout>
    );
  }

  const canChangeStatus = profile?.role === 'seller' || profile?.role === 'manager' ||
    (profile?.role === 'picker' && ['picking'].includes(order.status));

  async function handleExportOrder() {
    if (!order || !store) return;
    await exportOrderToExcel({
      order: { ...order, delivery_info: deliveryInfo },
      items,
      payments,
      history,
      store,
      customPaymentMethods,
    });
    showToast('Заказ экспортирован в Excel', 'success');
  }

  function handlePrintInvoice() {
    if (!order || !store) return;
    const html = generateInvoiceHTML({ ...order, items }, store, customPaymentMethods);
    printDocument(html);
    showToast('Накладная открыта в новом окне', 'success');
  }

  function handlePrintTaxInvoice() {
    if (!order || !store) return;
    printTaxInvoice({ ...order, items }, store, customPaymentMethods);
  }

  function handlePrintChecklist() {
    if (!order || !store) return;
    const html = generatePickerChecklistHTML({ ...order, items }, store);
    printDocument(html);
  }

  function handleDownloadInvoice() {
    if (!order || !store) return;
    const html = generateInvoiceHTML({ ...order, items }, store, customPaymentMethods);
    downloadDocument(html, `invoice-${order.order_number}.html`);
  }

  function handlePrintShippingLabel() {
    if (!order || !store) return;

    const labelHtml = `
      <div class="label-container">
        <div class="label-section">
          <div class="label-header">
            <svg class="label-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
              <circle cx="12" cy="10" r="3"></circle>
            </svg>
            Отправитель
          </div>
          <table class="label-table">
            <tr>
              <td>Имя:</td>
              <td>${store.name}</td>
            </tr>
            <tr>
              <td>Тел:</td>
              <td>${store.phone || order.customer_phone || ''}</td>
            </tr>
            <tr>
              <td>Адрес:</td>
              <td>${store.address || store.city || ''}</td>
            </tr>
          </table>
        </div>

        <div class="label-section">
          <div class="label-header">
            <svg class="label-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
            Получатель
          </div>
          <table class="label-table">
            <tr>
              <td>Имя:</td>
              <td>${order.customer_name}</td>
            </tr>
            <tr>
              <td>Тел:</td>
              <td>${order.customer_phone || ''}</td>
            </tr>
            <tr>
              <td>Город:</td>
              <td>${order.delivery_city || ''}</td>
            </tr>
          </table>
        </div>

        <div style="margin-top: 15mm; padding: 10mm; background: #f9fafb; border: 2px dashed #9ca3af; border-radius: 8px;">
          <div>
            <div style="font-size: 14px; color: #6b7280; margin-bottom: 4px;">Номер заказа</div>
            <div style="font-size: 24px; font-weight: bold; color: #111827;">#${order.order_number}</div>
          </div>
        </div>
      </div>
    `;

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <title>Бланк доставки #${order.order_number}</title>
          <style>
            @page {
              size: A4;
              margin: 0;
            }
            * {
              margin: 0;
              padding: 0;
              box-sizing: border-box;
            }
            body {
              font-family: Arial, sans-serif;
              background: white;
            }
            .label-container {
              width: 210mm;
              height: 297mm;
              padding: 20mm;
              position: relative;
            }
            .label-section {
              border: 2px solid #000;
              margin-bottom: 15mm;
              padding: 10mm;
            }
            .label-icon {
              width: 50px;
              height: 50px;
              margin-bottom: 10px;
            }
            .label-table {
              width: 100%;
              border-collapse: collapse;
            }
            .label-table td {
              padding: 8px;
              border: 1px solid #000;
              font-size: 16px;
            }
            .label-table td:first-child {
              font-weight: bold;
              width: 30%;
              background: #f3f4f6;
            }
            .label-header {
              font-weight: bold;
              font-size: 18px;
              margin-bottom: 8px;
              display: flex;
              align-items: center;
              gap: 10px;
            }
            @media print {
              body {
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
              }
            }
          </style>
        </head>
        <body>
          ${labelHtml}
        </body>
      </html>
    `);

    printWindow.document.close();
    setTimeout(() => {
      printWindow.print();
    }, 250);
  }

  async function handleDownloadFormZ2() {
    if (!order || !store) return;

    if (!store.company_legal_name || !store.bin) {
      showToast('Заполните реквизиты компании в настройках: юридическое название и ИИН/БИН', 'error');
      return;
    }

    try {
      const blob = await generateFormZ2({
        sellerName: store.company_legal_name,
        sellerBin: store.bin,
        orderNumber: order.order_number,
        orderDate: new Date(order.created_at),
        items: items.map(item => ({
          product_name: item.product_name,
          product_sku: item.product_sku,
          quantity: item.quantity,
          price: item.price,
          subtotal: item.subtotal,
        })),
        extraExpenses: (order as any).extra_expenses || undefined,
        extraExpensesName: store.extra_expenses_name || undefined,
        deliveryMethod: order.delivery_method || undefined,
        vatEnabled: store.vat_enabled || false,
        vatRate: store.vat_rate || 12,
      });

      downloadFormZ2(blob, order.order_number, new Date(order.created_at));
      showToast('Форма З-2 успешно сформирована', 'success');
    } catch (error) {
      console.error('Error generating Form Z-2:', error);
      showToast('Ошибка при формировании формы З-2', 'error');
    }
  }

  return (
    <Layout>
      {changingStatus && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100]">
          <div className="bg-white rounded-xl shadow-2xl p-8 flex flex-col items-center gap-4 min-w-[200px]">
            <div className="animate-spin rounded-full h-12 w-12 border-2 border-primary-200 border-t-primary-600"></div>
            <p className="text-lg font-medium text-gray-900">Идёт смена статуса</p>
          </div>
        </div>
      )}
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/orders')}
              className="p-2 hover:bg-gray-100 rounded-lg transition"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Заказ #{order.order_number}</h1>
              <p className="text-gray-600 mt-1">
                Создан {new Date(order.created_at).toLocaleString('ru-RU')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {(profile?.role === 'seller' || profile?.role === 'manager') &&
             (order.status === 'new' || order.status === 'in_progress' || order.status === 'picking') && (
              <button
                onClick={() => setShowEditModal(true)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2"
              >
                <Edit className="w-4 h-4" />
                Редактировать
              </button>
            )}
            <button
              onClick={handlePrintInvoice}
              className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition flex items-center gap-2"
            >
              <FileText className="w-4 h-4" />
              Накладная
            </button>
            <button
              onClick={handleExportOrder}
              className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              Экспорт
            </button>
            <div className="flex items-center gap-2">
              <button
                onClick={handleDownloadFormZ2}
                className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Форма З-2
              </button>
              <div className="relative group">
                <AlertCircle className="w-5 h-5 text-amber-500 cursor-help" />
                <div className="absolute right-0 top-full mt-2 w-64 p-3 bg-gray-900 text-white text-sm rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
                  По Форме З-2 не выставляется комиссия за оплату и доп расход по грузоперевозке
                </div>
              </div>
            </div>
            {(profile?.role === 'seller' || profile?.role === 'manager' || profile?.role === 'picker') && (
              <button
                onClick={handlePrintChecklist}
                className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition flex items-center gap-2"
              >
                <ClipboardList className="w-4 h-4" />
                Чек-лист
              </button>
            )}
            <span
              className={`px-4 py-2 text-sm font-medium rounded-full ${
                statusConfig[order.status as keyof typeof statusConfig].color
              }`}
            >
              {statusConfig[order.status as keyof typeof statusConfig].label}
            </span>
          </div>
        </div>

        <div className="flex flex-col lg:grid lg:grid-cols-3 gap-6">
          <div className="contents lg:col-span-2 lg:block">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 order-4 lg:order-1">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Информация о клиенте</h2>
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <User className="w-5 h-5 text-gray-400" />
                  <span className="font-medium">{order.customer_name}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="w-5 h-5 text-gray-400" />
                  <a href={`tel:${order.customer_phone}`} className="hover:text-blue-600">
                    {order.customer_phone}
                  </a>
                </div>
                {(order as any).delivery_city && (
                  <div className="flex items-center gap-3">
                    <MapPin className="w-5 h-5 text-gray-400" />
                    <span className="text-gray-700">
                      <span className="font-medium">Город:</span> {(order as any).delivery_city}
                    </span>
                  </div>
                )}
                {order.delivery_method && (
                  <div className="flex items-center gap-3">
                    <Package className="w-5 h-5 text-gray-400" />
                    <span className="text-gray-700">
                      <span className="font-medium">Доставка:</span> {deliveryMethodLabels[order.delivery_method] || order.delivery_method}
                    </span>
                  </div>
                )}
                {order.payment_method && (
                  <div className="flex items-center gap-3">
                    <CreditCard className="w-5 h-5 text-gray-400" />
                    <span className="text-gray-700">
                      <span className="font-medium">Оплата:</span> {getPaymentMethodLabel(order.payment_method, customPaymentMethods, (order as any).custom_payment_method_id)}
                    </span>
                  </div>
                )}
                {order.notes && (
                  <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                    <p className="text-sm text-gray-600">
                      <strong>Примечания:</strong> {order.notes}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 order-5 lg:order-4">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Товары</h2>
              <div className="divide-y divide-gray-200">
                {items.map((item) => (
                  <div key={item.id} className="py-4">
                    <div className="flex gap-4 items-start mb-2">
                      {item.product?.image_url && (
                        <img
                          src={item.product.image_url}
                          alt={item.product_name}
                          className="w-16 h-16 object-cover rounded-lg border border-gray-200"
                        />
                      )}
                      <div className="flex-1 flex justify-between items-start">
                        <div>
                          <div className="font-medium text-gray-900">{item.product_name}</div>
                          <div className="text-sm text-gray-600">Артикул: {item.product_sku}</div>
                          <div className="text-sm text-gray-600">
                            {item.quantity} шт × {currency.format(item.price)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-gray-900">
                            {currency.format(item.subtotal)}
                          </div>
                        </div>
                      </div>
                    </div>
                    {item.picker_comment && profile?.role !== 'picker' && (
                      <div className="mt-2 text-sm text-gray-600 italic">
                        Комментарий: {item.picker_comment}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t border-gray-200">
                <div className="flex justify-between text-lg font-bold">
                  <span>Итого:</span>
                  <span>{currency.format(order.total_amount)}</span>
                </div>
              </div>
            </div>

            {order.status === 'picking' && (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 order-1 lg:hidden">
                <h2 className="text-xl font-bold text-gray-900 mb-4">Действия сборщика</h2>
                <div className="space-y-3">
                  <button
                    onClick={() => setShowPickingModal(true)}
                    className="w-full px-4 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition flex items-center justify-center gap-2 font-medium"
                  >
                    <CheckCircle className="w-5 h-5" />
                    Проверить сборку
                  </button>
                  <button
                    onClick={handlePrintChecklist}
                    className="w-full px-4 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition flex items-center justify-center gap-2 font-medium"
                  >
                    <ClipboardList className="w-5 h-5" />
                    Распечатать чек-лист
                  </button>
                  {order.delivery_method !== 'pickup' && (
                    <button
                      onClick={handlePrintShippingLabel}
                      className="w-full px-4 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition flex items-center justify-center gap-2 font-medium"
                    >
                      <Printer className="w-5 h-5" />
                      Бланк доставки
                    </button>
                  )}
                  {order.delivery_method === 'cargo' && (
                    <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Информация о грузоперевозке
                      </label>
                      {isEditingDeliveryInfo ? (
                        <div className="space-y-2">
                          <textarea
                            value={deliveryInfo}
                            onChange={(e) => setDeliveryInfo(e.target.value)}
                            placeholder="Номер фуры, грузоперевозчик..."
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none text-sm"
                            rows={3}
                          />
                          <div className="flex gap-2">
                            <button
                              onClick={saveDeliveryInfo}
                              className="flex-1 px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition text-sm font-medium"
                            >
                              Сохранить
                            </button>
                            <button
                              onClick={() => {
                                setDeliveryInfo(order.delivery_info || '');
                                setIsEditingDeliveryInfo(false);
                              }}
                              className="flex-1 px-3 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition text-sm font-medium"
                            >
                              Отмена
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          {deliveryInfo ? (
                            <div className="text-sm text-gray-700 mb-2 whitespace-pre-wrap">{deliveryInfo}</div>
                          ) : (
                            <div className="text-sm text-gray-500 italic mb-2">Не указано</div>
                          )}
                          <button
                            onClick={() => setIsEditingDeliveryInfo(true)}
                            className="text-sm text-blue-600 hover:text-blue-700 font-medium"
                          >
                            {deliveryInfo ? 'Редактировать' : 'Добавить'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {pickingSessions.length > 0 && (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 order-2 lg:order-5">
                <h2 className="text-xl font-bold text-gray-900 mb-4">Результаты сборки</h2>
                {pickingSessions.map((session) => (
                  <div key={session.id} className="mb-6 last:mb-0">
                    <div className="flex items-center justify-between mb-3">
                      <div className="text-sm text-gray-600">
                        Сборщик: <span className="font-medium text-gray-900">{session.picker?.full_name || 'Неизвестно'}</span>
                      </div>
                      <div className="text-sm text-gray-600">
                        {new Date(session.completed_at).toLocaleString('ru-RU')}
                      </div>
                    </div>
                    <div className="space-y-2">
                      {session.items && Array.isArray(session.items) && session.items.map((item: any, idx: number) => (
                        <div
                          key={idx}
                          className={`p-3 rounded-lg border ${
                            item.status === 'Совпадает' ? 'bg-green-50 border-green-200' :
                            item.status === 'Проверьте количество' ? 'bg-yellow-50 border-yellow-200' :
                            'bg-red-50 border-red-200'
                          }`}
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="font-medium text-sm">{item.product_name}</div>
                              <div className="text-xs text-gray-600">
                                {item.product_sku}
                                {item.variant_name && ` • ${item.variant_name}`}
                              </div>
                              <div className="text-xs text-gray-600 mt-1">
                                Отсканировано: {item.quantity} шт
                                {item.expected_quantity > 0 && ` (ожидалось: ${item.expected_quantity} шт)`}
                              </div>
                            </div>
                            <div className={`text-xs font-semibold px-2 py-1 rounded ${
                              item.status === 'Совпадает' ? 'bg-green-100 text-green-700' :
                              item.status === 'Проверьте количество' ? 'bg-yellow-100 text-yellow-700' :
                              'bg-red-100 text-red-700'
                            }`}>
                              {item.status}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6 order-6 lg:order-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg sm:text-xl font-bold text-gray-900">История статусов</h2>
                {history.length > 1 && (
                  <button
                    onClick={() => setShowFullHistory(!showFullHistory)}
                    className="text-sm text-blue-600 hover:text-blue-700 font-medium transition-colors"
                  >
                    {showFullHistory ? 'Скрыть историю' : `Показать всё (${history.length})`}
                  </button>
                )}
              </div>
              <div className="space-y-3">
                {(showFullHistory ? history : history.slice(0, 1)).map((item, index, displayedArray) => {
                  const historyItemCreated = item.created_at ? new Date(item.created_at).getTime() : 0;
                  const matchedReturn = item.status === 'returned' ? orderReturns.find((r) => new Date(r.created_at).getTime() <= historyItemCreated) : null;
                  const returnId = matchedReturn?.id;
                  const returnItemsForThis = returnId ? orderReturnItems.filter((ri) => (ri.order_return_id ?? ri.return_id) === returnId) : [];
                  const isExpanded = expandedHistoryReturnId === item.id;
                  return (
                    <div key={item.id} className="flex gap-3 sm:gap-4">
                      <div className="flex flex-col items-center">
                        <div
                          className={`w-3 h-3 rounded-full flex-shrink-0 ${
                            index === 0 ? 'bg-blue-600' : 'bg-gray-300'
                          }`}
                        ></div>
                        {index < displayedArray.length - 1 && (
                          <div className="w-0.5 flex-1 bg-gray-300 mt-1"></div>
                        )}
                      </div>
                      <div className="flex-1 pb-4 min-w-0">
                        <div className="font-medium text-gray-900 text-sm sm:text-base">
                          {statusConfig[item.status as keyof typeof statusConfig]?.label || item.status}
                        </div>
                        <div className="text-xs sm:text-sm text-gray-600 mt-0.5">
                          {item.created_at
                            ? new Date(item.created_at).toLocaleString('ru-RU')
                            : '—'}
                        </div>
                        {item.status === 'returned' && matchedReturn ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setExpandedHistoryReturnId((prev) => (prev === item.id ? null : item.id))}
                              className="mt-2 text-sm text-blue-600 hover:text-blue-700 font-medium"
                            >
                              {isExpanded ? 'Скрыть детали возврата' : 'Детали возврата'}
                            </button>
                            {isExpanded && (
                              <div className="mt-3 p-3 bg-gray-50 border border-gray-200 rounded-lg text-sm space-y-2">
                                <div className="font-medium text-gray-800">
                                  Тип возврата: {matchedReturn.return_type === 'full' ? 'Полный возврат' : 'Частичный возврат'}
                                </div>
                                <div className="font-medium text-gray-800">Товары:</div>
                                <ul className="list-disc list-inside space-y-1 text-gray-700">
                                  {returnItemsForThis.map((ri) => (
                                    <li key={ri.id}>
                                      {ri.product_name}
                                      {ri.product_sku && ` (${ri.product_sku})`} — {ri.quantity} шт
                                      {ri.price != null && ` × ${currency.format(ri.price)}`}
                                    </li>
                                  ))}
                                </ul>
                                <div className="pt-2 border-t border-gray-200">
                                  <span className="font-medium text-gray-800">Причина: </span>
                                  <span className="text-gray-700">
                                    {(matchedReturn.reason ?? matchedReturn.return_reason) || '—'}
                                  </span>
                                </div>
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            {item.comment && (
                              <div className="text-xs sm:text-sm text-gray-600 mt-1 break-words">{item.comment}</div>
                            )}
                          </>
                        )}
                        {item.changed_by_profile?.full_name && (
                          <div className="text-xs text-gray-500 mt-1">
                            {item.changed_by_profile.full_name}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="contents lg:flex lg:flex-col lg:gap-6">
            {order.status === 'picking' && (
              <div className="hidden lg:block bg-white rounded-xl shadow-sm border border-gray-200 p-6 lg:order-2">
                <h2 className="text-xl font-bold text-gray-900 mb-4">Действия сборщика</h2>
                <div className="space-y-3">
                  <button
                    onClick={() => setShowPickingModal(true)}
                    className="w-full px-4 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition flex items-center justify-center gap-2 font-medium"
                  >
                    <CheckCircle className="w-5 h-5" />
                    Проверить сборку
                  </button>
                  <button
                    onClick={handlePrintChecklist}
                    className="w-full px-4 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition flex items-center justify-center gap-2 font-medium"
                  >
                    <ClipboardList className="w-5 h-5" />
                    Распечатать чек-лист
                  </button>
                  {order.delivery_method !== 'pickup' && (
                    <button
                      onClick={handlePrintShippingLabel}
                      className="w-full px-4 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition flex items-center justify-center gap-2 font-medium"
                    >
                      <Printer className="w-5 h-5" />
                      Бланк доставки
                    </button>
                  )}
                  {order.delivery_method === 'cargo' && (
                    <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Информация о грузоперевозке
                      </label>
                      {isEditingDeliveryInfo ? (
                        <div className="space-y-2">
                          <textarea
                            value={deliveryInfo}
                            onChange={(e) => setDeliveryInfo(e.target.value)}
                            placeholder="Номер фуры, грузоперевозчик..."
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none text-sm"
                            rows={3}
                          />
                          <div className="flex gap-2">
                            <button
                              onClick={saveDeliveryInfo}
                              className="flex-1 px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition text-sm font-medium"
                            >
                              Сохранить
                            </button>
                            <button
                              onClick={() => {
                                setDeliveryInfo(order.delivery_info || '');
                                setIsEditingDeliveryInfo(false);
                              }}
                              className="flex-1 px-3 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition text-sm font-medium"
                            >
                              Отмена
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          {deliveryInfo ? (
                            <div className="text-sm text-gray-700 mb-2 whitespace-pre-wrap">{deliveryInfo}</div>
                          ) : (
                            <div className="text-sm text-gray-500 italic mb-2">Не указано</div>
                          )}
                          <button
                            onClick={() => setIsEditingDeliveryInfo(true)}
                            className="text-sm text-blue-600 hover:text-blue-700 font-medium"
                          >
                            {deliveryInfo ? 'Редактировать' : 'Добавить'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {canChangeStatus && order.status !== 'returned' && (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 order-3 lg:order-3">
                <h2 className="text-xl font-bold text-gray-900 mb-4">Изменить статус</h2>
                <div className="space-y-2">
                  {statusConfig[order.status as keyof typeof statusConfig].next
                    .filter(nextStatus => nextStatus !== 'cancelled' && nextStatus !== 'returned')
                    .map((nextStatus) => (
                    <button
                      key={nextStatus}
                      onClick={() => changeStatus(nextStatus)}
                      className="w-full px-4 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition text-left font-medium"
                    >
                      → {statusConfig[nextStatus as keyof typeof statusConfig].label}
                    </button>
                  ))}
                  {!['cancelled', 'returned', 'completed'].includes(order.status) && (
                    <button
                      onClick={() => setShowCancelConfirm(true)}
                      className="w-full px-4 py-3 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition text-left font-medium mt-3"
                    >
                      Отменить заказ
                    </button>
                  )}
                  {order.status === 'completed' && (profile?.role === 'seller' || profile?.role === 'manager') && (
                    <button
                      onClick={() => setShowReturnConfirm(true)}
                      className="w-full px-4 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition text-left font-medium mt-3"
                    >
                      Возврат товара
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6 order-7 lg:order-4">
              <div className="mb-4">
                <h2 className="text-lg sm:text-xl font-bold text-gray-900">Оплаты</h2>
              </div>

              <div className="space-y-3 mb-4">
                {(order as any).wholesale_discount_amount > 0 ? (
                  <>
                    <div className="flex justify-between text-sm text-gray-500">
                      <span>Сумма без оптовой скидки:</span>
                      <span className="line-through">{currency.format((order as any).subtotal_before_wholesale || 0)}</span>
                    </div>
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 my-2">
                      <div className="flex items-center gap-2 mb-1">
                        <ShoppingCart className="w-5 h-5 text-blue-600" />
                        <span className="font-semibold text-blue-900 text-sm">
                          Оптовая скидка
                        </span>
                      </div>
                      {(order as any).wholesale_discount_details && (() => {
                        let discountDetails: any[] = [];
                        try {
                          const details = (order as any).wholesale_discount_details;
                          if (typeof details === 'string') {
                            discountDetails = JSON.parse(details);
                          } else if (Array.isArray(details)) {
                            discountDetails = details;
                          }
                        } catch (e) {
                          console.error('Error parsing wholesale_discount_details:', e);
                        }
                        return discountDetails.length > 0 ? (
                          <div className="space-y-1 text-xs text-blue-700 mb-2">
                            {discountDetails.map((detail: any, idx: number) => (
                              <div key={idx}>
                                • {detail.product_name}: скидка {detail.discount_percent}% при заказе от {detail.quantity} шт
                              </div>
                            ))}
                          </div>
                        ) : null;
                      })()}
                      <div className="flex justify-between text-blue-700 text-sm pt-2 border-t border-blue-200">
                        <span className="flex items-center gap-1 font-medium">
                          <Percent className="w-4 h-4" />
                          Экономия:
                        </span>
                        <span className="font-semibold">-{currency.format((order as any).wholesale_discount_amount || 0)}</span>
                      </div>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600 font-medium">Сумма с оптовой скидкой:</span>
                      <span className="font-medium">{currency.format((order as any).subtotal_before_discount || 0)}</span>
                    </div>
                  </>
                ) : (
                  (order as any).subtotal_before_discount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Сумма товаров:</span>
                      <span className="font-medium">{currency.format((order as any).subtotal_before_discount || 0)}</span>
                    </div>
                  )
                )}
                {(order as any).loyalty_discount_percent > 0 && (
                  <div className="bg-green-50 border border-green-200 rounded-lg p-2 my-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-green-700 flex items-center gap-1">
                        <Award className="w-4 h-4" />
                        Скидка {(order as any).customer_status || 'STANDARD'}:
                      </span>
                      <span className="font-semibold text-green-700">
                        -{currency.format((order as any).loyalty_discount_amount || 0)}
                      </span>
                    </div>
                  </div>
                )}
                {(order as any).extra_expenses > 0 && (order as any).customer_chose_extra_expenses && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Доп. расходы:</span>
                    <span className="font-medium">+{currency.format((order as any).extra_expenses || 0)}</span>
                  </div>
                )}
                {(order as any).kaspi_commission_amount > 0 && (
                  <div className="flex justify-between text-sm text-orange-700">
                    <span>Комиссия Kaspi:</span>
                    <span className="font-medium">+{currency.format((order as any).kaspi_commission_amount || 0)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Сумма заказа:</span>
                  <span className="font-medium">{currency.format(order.total_amount)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Оплачено:</span>
                  <span className="font-medium text-green-600">
                    {currency.format(order.paid_amount)}
                  </span>
                </div>
                {order.status !== 'cancelled' && (
                  <div className="flex justify-between text-lg font-bold pt-2 border-t">
                    <span>{order.debt_amount < 0 ? 'Переплата:' : 'Остаток:'}</span>
                    <span className={order.debt_amount > 0 ? 'text-red-600' : 'text-green-600'}>
                      {currency.format(Math.abs(order.debt_amount))}
                    </span>
                  </div>
                )}
              </div>

              {payments.length > 0 && (
                <div className="mt-4 pt-4 border-t border-gray-200">
                  <h3 className="font-medium text-gray-900 mb-3">История оплат</h3>
                  <div className="space-y-2">
                    {payments.map((payment) => (
                      <div key={payment.id} className="text-sm">
                        <div className="flex justify-between">
                          <span className="text-gray-600">
                            {payment.payment_method === 'refund' && 'Возврат'}
                            {payment.payment_method === 'kaspi' && 'Kaspi'}
                            {payment.payment_method === 'cash' && 'Наличные'}
                            {payment.payment_method === 'transfer' && 'Перевод'}
                            {!['refund', 'kaspi', 'cash', 'transfer'].includes(payment.payment_method) &&
                              getPaymentMethodLabel(payment.payment_method, customPaymentMethods, (payment as any).custom_payment_method_id)}
                          </span>
                          <span className={`font-medium ${payment.amount < 0 ? 'text-red-600' : ''}`}>
                            {payment.amount < 0 ? '−' : ''}{currency.format(Math.abs(payment.amount))}
                          </span>
                        </div>
                        <div className="text-xs text-gray-500">
                          {new Date(payment.created_at).toLocaleString('ru-RU')}
                        </div>
                        {payment.notes && (
                          <div className="text-xs text-gray-600 mt-1">{payment.notes}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(profile?.role === 'seller' || profile?.role === 'manager') && order?.status !== 'cancelled' && (
                <button
                  onClick={() => setShowPaymentModal(true)}
                  className="w-full mt-4 px-4 py-2.5 sm:py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-medium text-sm sm:text-base"
                >
                  Принять оплату
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <AddPaymentModal
        isOpen={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        orderId={order.id}
        totalAmount={order.total_amount}
        paidAmount={order.paid_amount}
        orderPaymentMethod={order.payment_method || undefined}
        orderNumber={order.order_number}
        customerName={order.customer_name}
        customerPhone={order.customer_phone}
        customerId={order.customer_id || undefined}
        onSuccess={loadOrder}
      />

      <OrderReturnModal
        isOpen={showReturnModal}
        onClose={() => setShowReturnModal(false)}
        orderId={order.id}
        orderNumber={order.order_number}
        storeId={order.store_id}
        onSuccess={loadOrder}
      />

      <ConfirmModal
        isOpen={showCancelConfirm}
        onClose={() => setShowCancelConfirm(false)}
        onConfirm={() => changeStatus('cancelled')}
        title="Отменить заказ?"
        message="Вы уверены, что хотите отменить этот заказ? Все зарезервированные товары будут возвращены на склад."
        confirmText="Да, отменить"
        cancelText="Нет, оставить"
        type="warning"
        loading={changingStatus}
      />

      <ConfirmModal
        isOpen={showReturnConfirm}
        onClose={() => setShowReturnConfirm(false)}
        onConfirm={() => {
          setShowReturnConfirm(false);
          setShowReturnModal(true);
        }}
        title="Возврат товара"
        message="Действительно хотите совершить возврат, статус заказа изменится"
        confirmText="Да"
        cancelText="Нет"
        type="warning"
      />

      {showEditModal && order && (
        <EditOrderModal
          order={order}
          orderItems={items}
          onClose={() => setShowEditModal(false)}
          onSave={() => {
            setShowEditModal(false);
            loadOrder();
          }}
        />
      )}

      {showPickingModal && order && (
        <OrderPickingModal
          orderId={order.id}
          orderNumber={order.order_number}
          customerName={order.customer_name || 'Гость'}
          orderItems={items.map(item => ({
            id: item.id,
            product_id: item.product_id,
            product_name: item.product_name,
            product_sku: item.product_sku,
            quantity: item.quantity,
            variant_id: item.product_variant_id,
            variant_name: item.variant_name
          }))}
          onClose={() => setShowPickingModal(false)}
          onComplete={() => {
            setShowPickingModal(false);
            loadOrder();
          }}
        />
      )}
    </Layout>
  );
}
