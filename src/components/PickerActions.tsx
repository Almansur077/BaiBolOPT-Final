import { Package } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface Order {
  id: string;
  order_number: string;
  customer_name: string;
  status: string;
  total_amount: number;
  created_at: string;
  updated_at: string;
}

interface PickerActionsProps {
  orders: Order[];
}

export default function PickerActions({ orders }: PickerActionsProps) {
  const navigate = useNavigate();

  const pickingOrders = orders.filter((o) => o.status === 'picking');

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
        <div className="flex items-center gap-2 sm:gap-3 mb-4 sm:mb-6">
          <Package className="w-5 h-5 sm:w-6 sm:h-6 text-purple-600 flex-shrink-0" />
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-gray-900 truncate">Готовы к сборке</h2>
            <p className="text-xs sm:text-sm text-gray-600">
              Количество заказов ({pickingOrders.length})
            </p>
          </div>
        </div>

        {pickingOrders.length === 0 ? (
          <div className="text-center py-6 sm:py-8 text-sm sm:text-base text-gray-500">
            Нет заказов в сборке
          </div>
        ) : (
          <div className="space-y-3">
            {pickingOrders.map((order) => (
              <div
                key={order.id}
                className="border border-gray-200 rounded-lg p-3 sm:p-4 hover:shadow-md transition"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm sm:text-base text-gray-900 truncate">
                      Заказ #{order.order_number}
                    </div>
                  </div>
                  <button
                    onClick={() => navigate(`/orders/${order.id}`)}
                    className="w-full sm:w-auto px-3 sm:px-4 py-2 text-xs sm:text-sm bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition flex items-center justify-center gap-1.5 sm:gap-2 flex-shrink-0"
                  >
                    <Package className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    Собрать
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
