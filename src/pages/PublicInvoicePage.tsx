import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { generateInvoiceHTML, printDocument } from '../lib/documents';
import { Database } from '../lib/database.types';

type Order = Database['public']['Tables']['orders']['Row'];
type OrderItem = Database['public']['Tables']['order_items']['Row'];
type Store = Database['public']['Tables']['stores']['Row'];
type CustomPaymentMethod = Database['public']['Tables']['custom_payment_methods']['Row'];

export default function PublicInvoicePage() {
  const { orderId } = useParams();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [store, setStore] = useState<Store | null>(null);
  const [customPaymentMethods, setCustomPaymentMethods] = useState<CustomPaymentMethod[]>([]);

  useEffect(() => {
    if (orderId) {
      loadInvoice();
    }
  }, [orderId, searchParams]);

  const loadInvoice = async () => {
    if (!orderId) return;

    const phone = searchParams.get('phone');
    if (!phone) {
      setError('Не указан телефон клиента');
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/functions/public-invoice/${orderId}?phone=${encodeURIComponent(phone)}`
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Ошибка загрузки накладной' }));
        setError(errorData.error || 'Ошибка загрузки накладной');
        setLoading(false);
        return;
      }

      const data = await response.json();
      setOrder(data.order as Order);
      setItems(data.items as OrderItem[]);
      setStore(data.store as Store);
      setCustomPaymentMethods(data.custom_payment_methods || []);

      // Автоматически генерируем и показываем накладную
      if (data.order && data.items && data.store) {
        const invoiceHTML = generateInvoiceHTML(
          { ...data.order, items: data.items },
          data.store,
          data.custom_payment_methods || []
        );
        
        // Открываем накладную в новом окне для печати
        const printWindow = window.open('', '_blank');
        if (printWindow) {
          printWindow.document.write(invoiceHTML);
          printWindow.document.close();
        }
      }
    } catch (err) {
      console.error('Error loading invoice:', err);
      setError('Ошибка при загрузке накладной');
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    if (!order || !store) return;
    
    const invoiceHTML = generateInvoiceHTML(
      { ...order, items },
      store,
      customPaymentMethods
    );
    printDocument(invoiceHTML);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Загрузка накладной...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center max-w-md">
          <h2 className="text-2xl font-bold text-red-600 mb-4">Ошибка</h2>
          <p className="text-gray-600 mb-4">{error}</p>
          <button
            onClick={() => window.close()}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
          >
            Закрыть
          </button>
        </div>
      </div>
    );
  }

  if (!order || !store) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <p className="text-gray-600">Накладная не найдена</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <div className="bg-white rounded-lg shadow-lg p-6 mb-4">
          <div className="flex items-center justify-between mb-4">
            <h1 className="text-2xl font-bold text-gray-900">
              Накладная №{order.order_number}
            </h1>
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
            >
              Печать
            </button>
          </div>
          <div className="text-sm text-gray-600">
            <p>Клиент: {order.customer_name}</p>
            <p>Телефон: {order.customer_phone}</p>
            <p>Дата: {new Date(order.created_at).toLocaleDateString('ru-RU')}</p>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow-lg p-6">
          <p className="text-gray-600 text-center">
            Накладная открыта в новом окне для печати. Если окно не открылось, нажмите кнопку "Печать" выше.
          </p>
        </div>
      </div>
    </div>
  );
}

