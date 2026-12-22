import { useEffect, useState } from 'react';
import Layout from '../components/Layout';
import { useStore } from '../contexts/StoreContext';
import { useCurrency } from '../hooks/useCurrency';
import { apiClient } from '../lib/api-client';
import { Database } from '../lib/database.types';
import { Package, Printer, Search } from 'lucide-react';
import { statusConfig } from '../lib/constants';

type Order = Database['public']['Tables']['orders']['Row'] & {
  customer?: { full_name: string; phone: string | null };
  picker?: { full_name: string };
};

type Profile = Database['public']['Tables']['profiles']['Row'];

export default function ShippingLabelsPage() {
  const { store } = useStore();
  const currency = useCurrency();
  const [orders, setOrders] = useState<Order[]>([]);
  const [pickers, setPickers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('picking');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [selectedPicker, setSelectedPicker] = useState<string>('');
  const [selectedOrders, setSelectedOrders] = useState<Set<string>>(new Set());

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 500);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (store?.id) {
      loadPickers();
    }
  }, [store?.id]);

  useEffect(() => {
    if (store?.id) {
      loadOrders();
    }
  }, [store?.id, statusFilter, debouncedSearchQuery, selectedPicker]);

  async function loadPickers() {
    if (!store?.id) return;

    try {
      const result = await apiClient
        .from('profiles')
        .select('*')
        .eq('store_id', store.id)
        .in('role', ['seller', 'manager', 'picker'])
        .order('full_name', { ascending: true });

      if (result.data) setPickers(result.data);
    } catch (error) {
      console.error('Error loading pickers:', error);
    }
  }

  async function loadOrders() {
    if (!store?.id) return;

    setLoading(true);
    try {
      let ordersQuery = apiClient
        .from('orders')
        .select('*')
        .eq('store_id', store.id)
        .in('status', ['picking', 'completed'])
        .order('created_at', { ascending: false });

      if (statusFilter) {
        ordersQuery = ordersQuery.eq('status', statusFilter);
      }

      if (debouncedSearchQuery) {
        const searchTerm = debouncedSearchQuery.trim();
        ordersQuery = ordersQuery.or(
          `order_number.ilike.*${searchTerm}*,customer_name.ilike.*${searchTerm}*,customer_phone.ilike.*${searchTerm}*`
        );
      }

      if (selectedPicker) {
        ordersQuery = ordersQuery.eq('picker_id', selectedPicker);
      }

      const result = await ordersQuery;

      if (result.data) setOrders(result.data as any);
    } catch (error) {
      console.error('Error loading orders:', error);
    } finally {
      setLoading(false);
    }
  }

  async function assignPicker(orderId: string, pickerId: string) {
    try {
      await apiClient.from('orders').update({ picker_id: pickerId }).eq('id', orderId);
      loadOrders();
    } catch (error) {
      console.error('Error assigning picker:', error);
    }
  }

  function toggleOrderSelection(orderId: string) {
    const newSelected = new Set(selectedOrders);
    if (newSelected.has(orderId)) {
      newSelected.delete(orderId);
    } else {
      newSelected.add(orderId);
    }
    setSelectedOrders(newSelected);
  }

  function selectAll() {
    if (selectedOrders.size === orders.length) {
      setSelectedOrders(new Set());
    } else {
      setSelectedOrders(new Set(orders.map((o) => o.id)));
    }
  }

  function printLabels() {
    const ordersToRepeat = orders.filter((o) => selectedOrders.has(o.id));
    if (ordersToRepeat.length === 0) {
      alert('Выберите заказы для печати');
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const labelsHtml = ordersToRepeat.map((order) => generateLabelHtml(order)).join('<div style="page-break-after: always;"></div>');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <title>Бланки доставки</title>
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
            .label-title {
              font-size: 36px;
              font-weight: bold;
              color: #2563eb;
              text-align: center;
              margin-bottom: 10mm;
              text-transform: uppercase;
            }
            .label-subtitle {
              font-size: 28px;
              color: #1e40af;
              text-align: center;
              margin-bottom: 15mm;
            }
            .label-instruction {
              font-size: 20px;
              color: #374151;
              text-align: center;
              margin-bottom: 20mm;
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
          ${labelsHtml}
        </body>
      </html>
    `);

    printWindow.document.close();
    setTimeout(() => {
      printWindow.print();
    }, 250);
  }

  function generateLabelHtml(order: Order): string {
    const store_info = store!;
    return `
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
              <td>${store_info.name}</td>
            </tr>
            <tr>
              <td>Тел:</td>
              <td>${store_info.phone || order.customer_phone || ''}</td>
            </tr>
            <tr>
              <td>Адрес:</td>
              <td>${store_info.address || store_info.city || ''}</td>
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
          ${order.picker ? `
            <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #d1d5db;">
              <div style="font-size: 14px; color: #6b7280;">Сборщик: <span style="font-weight: bold; color: #111827;">${order.picker.full_name}</span></div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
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

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Бланки доставки</h1>
            <p className="text-sm sm:text-base text-gray-600 mt-1">
              Печать бланков для отправки посылок
            </p>
          </div>
          <button
            onClick={printLabels}
            disabled={selectedOrders.size === 0}
            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition flex items-center gap-2 justify-center disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Printer className="w-5 h-5" />
            Печать выбранных ({selectedOrders.size})
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="relative">
            <Search className="w-5 h-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Поиск по номеру, клиенту..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
          >
            <option value="">Все статусы</option>
            <option value="picking">Сборка</option>
            <option value="completed">Завершено</option>
          </select>

          <select
            value={selectedPicker}
            onChange={(e) => setSelectedPicker(e.target.value)}
            className="px-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
          >
            <option value="">Все сборщики</option>
            {pickers.map((picker) => (
              <option key={picker.id} value={picker.id}>
                {picker.full_name} ({picker.role})
              </option>
            ))}
          </select>

          <button
            onClick={selectAll}
            className="px-4 py-2 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
          >
            {selectedOrders.size === orders.length ? 'Снять выбор' : 'Выбрать все'}
          </button>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          {orders.length === 0 ? (
            <div className="text-center py-12">
              <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">Нет заказов</h3>
              <p className="text-gray-600">Заказы в статусе "Сборка" или "Отправлено" появятся здесь</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left">
                      <input
                        type="checkbox"
                        checked={selectedOrders.size === orders.length && orders.length > 0}
                        onChange={selectAll}
                        className="rounded border-gray-300 text-blue-600 focus:ring-primary-500"
                      />
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700">
                      Заказ
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700">
                      Клиент
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700">
                      Адрес доставки
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700">
                      Сборщик
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700">
                      Статус
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-700">
                      Сумма
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {orders.map((order) => (
                    <tr key={order.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedOrders.has(order.id)}
                          onChange={() => toggleOrderSelection(order.id)}
                          className="rounded border-gray-300 text-blue-600 focus:ring-primary-500"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-sm font-medium text-gray-900">
                          #{order.order_number}
                        </div>
                        <div className="text-xs text-gray-500">
                          {new Date(order.created_at).toLocaleDateString('ru-RU')}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-sm text-gray-900">{order.customer_name}</div>
                        <div className="text-xs text-gray-500">{order.customer_phone}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-sm text-gray-600 max-w-xs truncate">
                          {order.delivery_address || '-'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {order.picker_id ? (
                          <div className="text-sm text-gray-900">{order.picker?.full_name}</div>
                        ) : (
                          <select
                            value=""
                            onChange={(e) => assignPicker(order.id, e.target.value)}
                            className="text-xs px-2 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-primary-500 outline-none"
                          >
                            <option value="">Назначить</option>
                            {pickers.map((picker) => (
                              <option key={picker.id} value={picker.id}>
                                {picker.full_name}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-1 text-xs font-medium rounded-full ${
                            statusConfig[order.status as keyof typeof statusConfig]?.color
                          }`}
                        >
                          {statusConfig[order.status as keyof typeof statusConfig]?.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="text-sm font-medium text-gray-900">
                          {currency.format(order.total_amount)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
