import { useState, useEffect } from 'react';
import { X, Percent } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useStore } from '../contexts/StoreContext';
import { useCurrency } from '../hooks/useCurrency';
import { sendTelegramNotification, formatPaymentNotification } from '../lib/telegram';
import { getPaymentMethodLabel } from '../lib/localization';

interface AddPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderId: string;
  totalAmount: number;
  paidAmount: number;
  orderPaymentMethod?: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerId?: string;
  onSuccess: () => void;
}

interface CustomPaymentMethod {
  id: string;
  name: string;
  coefficient: number;
}

export default function AddPaymentModal({
  isOpen,
  onClose,
  orderId,
  totalAmount,
  paidAmount,
  orderPaymentMethod,
  orderNumber,
  customerName,
  customerPhone,
  customerId,
  onSuccess,
}: AddPaymentModalProps) {
  const { store } = useStore();
  const currency = useCurrency();
  const [amount, setAmount] = useState(0);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const [customMethods, setCustomMethods] = useState<CustomPaymentMethod[]>([]);

  const remainingAmount = totalAmount - paidAmount;
  const paymentType = orderPaymentMethod || 'cash';

  useEffect(() => {
    if (isOpen && store?.id) {
      loadCustomPaymentMethods();
    }
  }, [isOpen, store?.id]);

  async function loadCustomPaymentMethods() {
    if (!store?.id) return;

    const { data } = await apiClient
      .from('custom_payment_methods')
      .select('*')
      .eq('store_id', store.id)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .execute();

    if (data) {
      setCustomMethods(data);
    }
  }

  function setQuickAmount(percentage: number) {
    const quickAmount = Math.round(remainingAmount * percentage);
    setAmount(quickAmount);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (amount <= 0) {
      alert('Введите сумму оплаты');
      return;
    }

    setLoading(true);
    try {
      // Клиент платит ровно указанную сумму - без добавления комиссии сверху
      const finalAmount = amount;

      // Добавляем запись об оплате
      const { error: paymentError } = await apiClient
        .from('payments')
        .insert({
          order_id: orderId,
          amount: finalAmount,
          payment_method: paymentType,
          notes: comment || null,
        })
        .execute();

      if (paymentError) throw paymentError;

      // Обновляем сумму оплаты в заказе (явный PATCH, чтобы запрос гарантированно отправлялся)
      const newPaidAmount = paidAmount + finalAmount;
      const newDebtAmount = totalAmount - newPaidAmount;

      const { error: orderError } = await apiClient.patch('orders', orderId, {
        paid_amount: newPaidAmount,
        debt_amount: newDebtAmount,
        is_debt: newDebtAmount > 0,
      });

      if (orderError) throw orderError;

      if (store?.id) {
        const paymentMethodLabel = getPaymentMethodLabel(paymentType, customMethods);
        const session = localStorage.getItem('session');
        const token = session ? (JSON.parse(session) as { access_token?: string })?.access_token : '';
        fetch(`${import.meta.env.VITE_API_URL || ''}/api/functions/send-payment-received-notification`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            order_id: orderId,
            order_number: orderNumber,
            amount: finalAmount,
            payment_type: paymentMethodLabel,
            customer_name: customerName ?? '',
            customer_phone: customerPhone ?? '',
            currency: (currency.currency as string) || 'KZT',
          }),
        }).catch(err => console.error('Failed to send payment notification:', err));

        if (customerId) {
          sendTelegramNotification({
            storeId: store.id,
            eventType: 'payment_received',
            message: formatPaymentNotification(
              orderNumber,
              finalAmount,
              paymentMethodLabel,
              customerName,
              customerPhone,
              (currency.currency as import('../lib/localization').CurrencyCode) || 'KZT'
            ),
            userId: customerId,
          }).catch(err => console.error('Failed to send customer payment notification:', err));
        }
      }

      onSuccess();
      onClose();
    } catch (error: any) {
      console.error('Error adding payment:', error);
      alert(`Ошибка при добавлении оплаты: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  async function handleTakeOnCredit() {
    setLoading(true);
    try {
      // Добавляем запись о том, что заказ взят в долг
      const { error: paymentError } = await apiClient
        .from('payments')
        .insert({
          order_id: orderId,
          amount: 0,
          payment_method: 'credit',
          notes: comment || `Заказ взят в долг на сумму ${currency.format(remainingAmount)}`,
        })
        .execute();

      if (paymentError) throw paymentError;

      // Помечаем заказ как долговой (явный PATCH)
      const { error: orderError } = await apiClient.patch('orders', orderId, {
        is_debt: true,
        debt_amount: remainingAmount,
      });

      if (orderError) throw orderError;

      onSuccess();
      onClose();
    } catch (error: any) {
      console.error('Error marking as credit:', error);
      alert(`Ошибка при оформлении долга: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  if (!isOpen) return null;

  const getPaymentMethodName = (type: string) => {
    if (type === 'cash') return 'Наличные';
    if (type === 'kaspi') return 'Kaspi';
    if (type === 'transfer') return 'Перевод';
    if (type === 'credit') return 'В долг';

    if (type.startsWith('custom_')) {
      const customId = type.replace('custom_', '');
      const custom = customMethods.find(m => m.id === customId);
      return custom?.name || type;
    }

    return type;
  };

  const debtAmount = remainingAmount - amount;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div className="bg-white rounded-xl max-w-md w-full my-8 max-h-[90vh] flex flex-col">
        <div className="border-b border-gray-200 px-4 sm:px-6 py-4 flex items-center justify-between flex-shrink-0">
          <h2 className="text-lg sm:text-xl font-bold text-gray-900">Добавить оплату</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {/* Информация о сумме */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-700">Всего к оплате:</span>
              <span className="font-semibold">{currency.format(totalAmount)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-700">Уже оплачено:</span>
              <span className="font-semibold text-green-600">{currency.format(paidAmount)}</span>
            </div>
            <div className="flex justify-between text-base border-t border-blue-300 pt-2">
              <span className="font-bold text-gray-900">Остаток:</span>
              <span className="font-bold text-red-600">{currency.format(remainingAmount)}</span>
            </div>
          </div>

          {/* Сумма оплаты */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Сумма оплаты ({currency.symbol}) *
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={amount || ''}
              onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none text-lg font-semibold"
              placeholder="0"
            />
          </div>

          {/* Быстрый выбор суммы */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Быстрый выбор:
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setQuickAmount(1)}
                className="px-4 py-2 bg-blue-100 hover:bg-blue-200 text-blue-700 rounded-lg transition font-medium"
              >
                100%
              </button>
              <button
                type="button"
                onClick={() => setQuickAmount(0.5)}
                className="px-4 py-2 bg-green-100 hover:bg-green-200 text-green-700 rounded-lg transition font-medium"
              >
                50%
              </button>
              <button
                type="button"
                onClick={() => setQuickAmount(0.1)}
                className="px-4 py-2 bg-yellow-100 hover:bg-yellow-200 text-yellow-700 rounded-lg transition font-medium"
              >
                10%
              </button>
            </div>
          </div>

          {/* Остаток в долг */}
          {amount > 0 && amount < remainingAmount && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-amber-800">Остаток в долг:</span>
                <span className="font-bold text-amber-900">{currency.format(debtAmount)}</span>
              </div>
            </div>
          )}

          {/* Способ оплаты (только отображение) */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Способ оплаты
            </label>
            <div className="w-full px-3 py-2 border border-gray-200 bg-gray-50 rounded-lg text-gray-900">
              {getPaymentMethodName(paymentType)}
            </div>
          </div>

          {/* Комментарий */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Комментарий
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none resize-none"
              placeholder="Дополнительная информация..."
            />
          </div>

          {/* Кнопки */}
          <div className="space-y-2 sm:space-y-3 pt-4 pb-2">
            <button
              type="submit"
              disabled={loading || amount <= 0}
              className="w-full px-4 py-2.5 sm:py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition disabled:opacity-50 font-medium text-sm sm:text-base"
            >
              {loading ? 'Добавление...' : 'Добавить оплату'}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-full px-4 py-2 sm:py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition text-sm sm:text-base"
            >
              Отмена
            </button>

            {paidAmount === 0 && (
              <button
                type="button"
                onClick={handleTakeOnCredit}
                disabled={loading}
                className="w-full px-4 py-2.5 sm:py-3 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition disabled:opacity-50 font-medium text-sm sm:text-base"
              >
                {loading ? 'Обработка...' : 'Заказ в долг'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
