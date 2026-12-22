import { X, AlertTriangle } from 'lucide-react';
import { StockError } from '../lib/inventory';
import { CartItem } from '../types';

interface StockErrorModalProps {
  errors: StockError[];
  onClose: () => void;
  onFixCart: (updates: { index: number; newQuantity: number }[]) => void;
}

export default function StockErrorModal({ errors, onClose, onFixCart }: StockErrorModalProps) {
  const handleAutoFix = () => {
    const updates = errors.map(error => ({
      index: error.cartItemIndex,
      newQuantity: error.availableStock
    }));
    onFixCart(updates);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-red-600" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">
                Недостаточно товара на складе
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                Остатки некоторых товаров изменились
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          <p className="text-gray-700 mb-4">
            Следующие товары недоступны в запрошенном количестве:
          </p>

          <div className="space-y-4">
            {errors.map((error, index) => (
              <div
                key={index}
                className="border border-red-200 bg-red-50 rounded-lg p-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <h3 className="font-semibold text-gray-900">
                      {error.productName}
                    </h3>
                    {error.variantName && (
                      <p className="text-sm text-gray-600 mt-1">
                        Вариант: {error.variantName}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-600">Запрошено:</span>
                    <p className="font-semibold text-red-700">
                      {error.requestedQuantity} шт
                    </p>
                  </div>
                  <div>
                    <span className="text-gray-600">Доступно:</span>
                    <p className="font-semibold text-green-700">
                      {error.availableStock} шт
                    </p>
                  </div>
                </div>

                {error.availableStock === 0 && (
                  <div className="mt-3 p-2 bg-red-100 border border-red-300 rounded text-sm text-red-800">
                    <strong>Товар закончился!</strong> Удалите его из корзины или обновите количество позже.
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 border-t border-gray-200 bg-gray-50">
          <div className="flex gap-3">
            <button
              onClick={handleAutoFix}
              className="flex-1 bg-primary-600 text-white px-6 py-3 rounded-lg font-medium hover:bg-primary-700 transition"
            >
              Обновить корзину автоматически
            </button>
            <button
              onClick={onClose}
              className="px-6 py-3 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50 transition"
            >
              Исправить вручную
            </button>
          </div>
          <p className="text-xs text-gray-500 mt-3 text-center">
            При автоматическом обновлении количество будет скорректировано до доступного
          </p>
        </div>
      </div>
    </div>
  );
}
