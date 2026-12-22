import { X, AlertCircle } from 'lucide-react';
import { useOrderReturn, QUICK_RETURN_REASONS } from '../hooks/useOrderReturn';
import { useCurrency } from '../hooks/useCurrency';

interface OrderReturnModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderId: string;
  orderNumber: string;
  storeId: string;
  onSuccess: () => void;
}

export default function OrderReturnModal({
  isOpen,
  onClose,
  orderId,
  orderNumber,
  storeId,
  onSuccess,
}: OrderReturnModalProps) {
  const {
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
  } = useOrderReturn({
    orderId,
    orderNumber,
    storeId,
    isOpen,
    onSuccess,
    onClose,
  });

  const currency = useCurrency();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-2 sm:p-4 z-50">
      <div className="bg-white rounded-xl max-w-3xl w-full max-h-[95vh] sm:max-h-[90vh] flex flex-col">
        <div className="border-b border-gray-200 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between flex-shrink-0">
          <h2 className="text-lg sm:text-xl font-bold text-gray-900">Возврат заказа {orderNumber}</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto">
          <div className="p-4 sm:p-6 space-y-4 sm:space-y-6">
          {/* Тип возврата */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2 sm:mb-3">
              Тип возврата *
            </label>
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setReturnType('full')}
                className={`px-3 sm:px-4 py-2 sm:py-3 rounded-lg border-2 transition ${
                  returnType === 'full'
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-gray-300 hover:border-gray-400'
                }`}
              >
                <div className="font-semibold text-sm sm:text-base">Полный возврат</div>
                <div className="text-xs sm:text-sm text-gray-600">Все товары</div>
              </button>
              <button
                type="button"
                onClick={() => setReturnType('partial')}
                className={`px-3 sm:px-4 py-2 sm:py-3 rounded-lg border-2 transition ${
                  returnType === 'partial'
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-gray-300 hover:border-gray-400'
                }`}
              >
                <div className="font-semibold text-sm sm:text-base">Частичный возврат</div>
                <div className="text-xs sm:text-sm text-gray-600">Выбрать товары</div>
              </button>
            </div>
          </div>

          {/* Список товаров */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2 sm:mb-3">
              Товары для возврата
            </label>
            <div className="border border-gray-200 rounded-lg divide-y divide-gray-200">
              {returnItems.map((item, index) => {
                const alreadyReturned = item.already_returned ?? 0;
                const quantityAvailable = Math.max(0, item.quantity - alreadyReturned);
                return (
                  <div key={item.id} className={`p-3 sm:p-4 ${quantityAvailable === 0 ? 'opacity-60' : ''}`}>
                    <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-gray-900 text-sm sm:text-base break-words">{item.product_name}</div>
                        <div className="text-xs sm:text-sm text-gray-500">Артикул: {item.product_sku}</div>
                        <div className="text-xs sm:text-sm text-gray-500">
                          Цена: {currency.format(item.price)} × {item.quantity} шт
                          {alreadyReturned > 0 && (
                            <span className="text-amber-600 ml-1">(возвращено {alreadyReturned}, доступно {quantityAvailable})</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                        {quantityAvailable === 0 ? (
                          <span className="text-xs sm:text-sm text-gray-500">Уже возвращено полностью</span>
                        ) : returnType === 'partial' ? (
                          <>
                            <label className="text-xs sm:text-sm text-gray-700 whitespace-nowrap">Количество:</label>
                            <input
                              type="number"
                              min="0"
                              max={quantityAvailable}
                              value={item.return_quantity === 0 ? '' : item.return_quantity}
                              onChange={(e) => {
                                const value = e.target.value === '' ? 0 : parseInt(e.target.value, 10);
                                updateReturnQuantity(index, value);
                              }}
                              className="w-16 sm:w-20 px-2 py-1 border border-gray-300 rounded text-center text-sm"
                            />
                            <span className="text-xs sm:text-sm text-gray-500 whitespace-nowrap">из {quantityAvailable}</span>
                          </>
                        ) : (
                          <div className="text-xs sm:text-sm text-gray-700 font-medium whitespace-nowrap">
                            Возврат: {item.return_quantity} шт
                          </div>
                        )}
                      </div>
                    </div>
                    {item.return_quantity > 0 && (
                      <div className="mt-2 text-xs sm:text-sm text-green-600 font-medium">
                        Сумма возврата: {currency.format(item.price * item.return_quantity)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Сумма возврата */}
          <div className="bg-green-50 border border-green-200 rounded-lg p-3 sm:p-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="font-semibold text-gray-900 text-sm sm:text-base">Общая сумма возврата:</span>
              <span className="text-xl sm:text-2xl font-bold text-green-600">
                {currency.format(refundAmount)}
              </span>
            </div>
          </div>

          {/* Причина возврата */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Причина возврата
            </label>
            <div className="flex flex-wrap gap-2 mb-3">
              {QUICK_RETURN_REASONS.map((quickReason) => (
                <button
                  key={quickReason}
                  type="button"
                  onClick={() => handleQuickReason(quickReason)}
                  className={`px-3 py-1.5 text-sm rounded-lg border-2 transition ${
                    reason.includes(quickReason)
                      ? 'border-blue-500 bg-blue-50 text-blue-700 font-medium'
                      : 'border-gray-300 hover:border-gray-400 text-gray-700'
                  }`}
                >
                  {quickReason}
                </button>
              ))}
            </div>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none resize-none"
              placeholder="Укажите причину возврата..."
            />
          </div>

          {/* Предупреждение */}
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 sm:p-4 flex items-start gap-2 sm:gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-amber-800">
              <p className="font-medium mb-1">Важно:</p>
              <ul className="list-disc list-inside space-y-1">
                <li>Товары будут возвращены на склад</li>
                <li>Статус заказа будет изменен на "Возврат"</li>
                <li>Операцию нельзя будет отменить</li>
              </ul>
            </div>
          </div>
          </div>

          {/* Кнопки */}
          <div className="border-t border-gray-200 p-4 sm:p-6 flex-shrink-0 bg-white">
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-2.5 sm:py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition font-medium"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={loading || refundAmount === 0}
                className="flex-1 px-4 py-2.5 sm:py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition disabled:opacity-50 font-medium"
              >
                {loading ? 'Обработка...' : 'Оформить возврат'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
