import { Database } from './database.types';
import ExcelJS from 'exceljs';
import { formatCurrency, getOrderStatusLabel, getPaymentMethodLabel } from './localization';
import type { CurrencyCode } from './localization';
import { deliveryMethodLabels } from './constants';

type Order = Database['public']['Tables']['orders']['Row'];
type OrderItem = Database['public']['Tables']['order_items']['Row'];
type Product = Database['public']['Tables']['products']['Row'];
type Store = Database['public']['Tables']['stores']['Row'];

interface OrderWithItems extends Order {
  items: OrderItem[];
}

export function generatePickerChecklistHTML(order: OrderWithItems, store: Store): string {
  const now = new Date();
  const formattedDate = now.toLocaleDateString('ru-RU');

  const itemsHTML = order.items
    .map(
      (item, index) => `
      <tr>
        <td style="border: 1px solid #ddd; padding: 12px; text-align: center;">
          <input type="checkbox" style="width: 24px; height: 24px; cursor: pointer;" />
        </td>
        <td style="border: 1px solid #ddd; padding: 12px; text-align: center;">${index + 1}</td>
        <td style="border: 1px solid #ddd; padding: 12px;">
          <strong>${item.product_name}</strong><br/>
          <span style="color: #666; font-size: 13px;">Артикул: ${item.product_sku}</span>
        </td>
        <td style="border: 1px solid #ddd; padding: 12px; text-align: center; font-size: 20px; font-weight: bold;">
          ${item.quantity}
        </td>
        <td style="border: 1px solid #ddd; padding: 12px; background-color: #f9fafb;">
          <div style="min-height: 60px;"></div>
        </td>
      </tr>
    `
    )
    .join('');

  return `
    <!DOCTYPE html>
    <html lang="ru">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Чек-лист сборщика - Заказ ${order.order_number}</title>
      <style>
        @media print {
          body { margin: 0; padding: 15px; }
          .no-print { display: none; }
        }
        body {
          font-family: Arial, sans-serif;
          max-width: 1000px;
          margin: 20px auto;
          padding: 20px;
          color: #333;
        }
        .header {
          border-bottom: 3px solid #2563eb;
          padding-bottom: 20px;
          margin-bottom: 30px;
        }
        .company-name {
          font-size: 24px;
          font-weight: bold;
          color: #2563eb;
          margin-bottom: 10px;
        }
        .order-info {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 15px;
          margin: 20px 0;
          padding: 20px;
          background-color: #f9fafb;
          border-radius: 8px;
        }
        .info-item {
          display: flex;
          flex-direction: column;
        }
        .info-label {
          font-size: 12px;
          color: #6b7280;
          font-weight: 600;
          margin-bottom: 4px;
        }
        .info-value {
          font-size: 16px;
          color: #111827;
          font-weight: 500;
        }
        h2 {
          font-size: 20px;
          font-weight: bold;
          margin: 30px 0 15px 0;
          color: #111827;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin: 20px 0;
        }
        th {
          background-color: #2563eb;
          color: white;
          padding: 12px;
          text-align: left;
          border: 1px solid #ddd;
          font-weight: 600;
        }
        .signature-section {
          margin-top: 50px;
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 40px;
        }
        .signature-box {
          padding: 20px;
          border: 2px solid #e5e7eb;
          border-radius: 8px;
        }
        .signature-label {
          font-weight: 600;
          color: #6b7280;
          margin-bottom: 15px;
        }
        .signature-line {
          border-bottom: 2px solid #111827;
          padding-top: 40px;
          margin-bottom: 8px;
        }
        .signature-caption {
          font-size: 12px;
          color: #6b7280;
          text-align: center;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="company-name">${store.name}</div>
        <div style="color: #6b7280;">Чек-лист сборщика</div>
      </div>

      <div style="text-align: center; margin-bottom: 30px;">
        <h1 style="font-size: 28px; color: #111827; margin: 0;">Заказ №${order.order_number}</h1>
        <div style="color: #6b7280; margin-top: 8px;">Дата формирования: ${formattedDate}</div>
      </div>

      <div class="order-info">
        <div class="info-item">
          <span class="info-label">КЛИЕНТ</span>
          <span class="info-value">${order.customer_name}</span>
        </div>
        <div class="info-item">
          <span class="info-label">ТЕЛЕФОН</span>
          <span class="info-value">${order.customer_phone}</span>
        </div>
        ${
          order.delivery_address
            ? `
        <div class="info-item" style="grid-column: span 2;">
          <span class="info-label">АДРЕС ДОСТАВКИ</span>
          <span class="info-value">${order.delivery_address}</span>
        </div>
        `
            : ''
        }
        ${
          order.notes
            ? `
        <div class="info-item" style="grid-column: span 2;">
          <span class="info-label">ПРИМЕЧАНИЯ</span>
          <span class="info-value">${order.notes}</span>
        </div>
        `
            : ''
        }
      </div>

      <h2>Список товаров для сборки</h2>

      <table>
        <thead>
          <tr>
            <th style="text-align: center; width: 60px;">✓</th>
            <th style="text-align: center; width: 60px;">№</th>
            <th>Наименование товара</th>
            <th style="text-align: center; width: 100px;">Количество</th>
            <th style="width: 200px;">Комментарий</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHTML}
        </tbody>
      </table>

      <div style="margin-top: 30px; padding: 15px; background-color: #fef3c7; border-left: 4px solid #f59e0b; border-radius: 4px;">
        <strong style="color: #92400e;">Важно:</strong>
        <ul style="margin: 10px 0; padding-left: 20px; color: #78350f;">
          <li>Отметьте галочкой собранные позиции</li>
          <li>Укажите комментарии при замене или отсутствии товара</li>
          <li>Проверьте упаковку перед отправкой</li>
        </ul>
      </div>

      <div class="signature-section">
        <div class="signature-box">
          <div class="signature-label">Сборщик</div>
          <div class="signature-line"></div>
          <div class="signature-caption">ФИО и подпись</div>
          <div style="margin-top: 15px; color: #6b7280; font-size: 12px;">
            Дата: _______________
          </div>
        </div>
        <div class="signature-box">
          <div class="signature-label">Проверил</div>
          <div class="signature-line"></div>
          <div class="signature-caption">ФИО и подпись</div>
          <div style="margin-top: 15px; color: #6b7280; font-size: 12px;">
            Дата: _______________
          </div>
        </div>
      </div>

      <button
        onclick="window.print()"
        class="no-print"
        style="position: fixed; bottom: 20px; right: 20px; background-color: #2563eb; color: white; padding: 12px 24px; border: none; border-radius: 8px; font-size: 16px; cursor: pointer; box-shadow: 0 4px 6px rgba(0,0,0,0.1); font-weight: 600;"
      >
        Печать
      </button>
    </body>
    </html>
  `;
}

function downloadExcelBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function getColWidth(data: any[], key: string): number {
  const maxLength = Math.max(
    key.length,
    ...data.map((row) => String(row[key] ?? '').length)
  );
  return Math.min(maxLength + 2, 50);
}

export async function exportToExcel(data: any[] | { Sheets: Record<string, any[]> }, filename: string) {
  const workbook = new ExcelJS.Workbook();

  if (Array.isArray(data)) {
    if (data.length === 0) return;

    const worksheet = workbook.addWorksheet('Data', { properties: { defaultColWidth: 15 } });
    const headers = Object.keys(data[0]);
    worksheet.columns = headers.map((key) => ({
      header: key,
      key,
      width: getColWidth(data, key),
    }));
    worksheet.addRows(data);

    const buffer = await workbook.xlsx.writeBuffer();
    downloadExcelBlob(new Blob([buffer]), filename);
  } else if (data.Sheets) {
    for (const [sheetName, sheetData] of Object.entries(data.Sheets)) {
      if (sheetData.length === 0) continue;

      const safeName = sheetName.slice(0, 31);
      const worksheet = workbook.addWorksheet(safeName, { properties: { defaultColWidth: 15 } });
      const headers = Object.keys(sheetData[0]);
      worksheet.columns = headers.map((key) => ({
        header: key,
        key,
        width: getColWidth(sheetData, key),
      }));
      worksheet.addRows(sheetData);
    }

    const buffer = await workbook.xlsx.writeBuffer();
    downloadExcelBlob(new Blob([buffer]), filename);
  }
}

export async function exportOrdersToExcel(
  orders: Array<{
    order_number: string;
    customer_name: string;
    customer_phone: string;
    status: string;
    total_amount: number;
    paid_amount: number;
    debt_amount: number;
    created_at: string;
  }>
) {
  const data = orders.map((order) => ({
    'Номер заказа': order.order_number,
    'Клиент': order.customer_name,
    'Телефон': order.customer_phone,
    'Статус': order.status,
    'Сумма': Math.round(order.total_amount),
    'Оплачено': Math.round(order.paid_amount),
    'Долг': Math.round(order.debt_amount),
    'Дата': new Date(order.created_at).toLocaleString('ru-RU'),
  }));

  await exportToExcel(data, `orders-${new Date().toISOString().split('T')[0]}`);
}

export interface ExportOrderParams {
  order: {
    order_number: string;
    customer_name: string;
    customer_phone: string;
    delivery_address?: string | null;
    delivery_city?: string | null;
    delivery_method?: string | null;
    delivery_info?: string | null;
    payment_method?: string | null;
    payment_comment?: string | null;
    status: string;
    total_amount: number;
    paid_amount: number;
    debt_amount: number;
    notes?: string | null;
    created_at: string;
    updated_at?: string;
    [key: string]: unknown;
  };
  items: Array<{
    product_name: string;
    product_sku: string;
    variant_name?: string | null;
    price: number;
    quantity: number;
    subtotal: number;
    picker_comment?: string | null;
    is_picked?: boolean;
  }>;
  payments?: Array<{
    amount: number;
    payment_method: string;
    custom_payment_method_id?: string | null;
    notes?: string | null;
    created_at: string;
  }>;
  history?: Array<{
    status: string;
    comment?: string | null;
    created_at: string;
    changed_by_profile?: { full_name?: string };
  }>;
  store: Store;
  customPaymentMethods?: Array<{ id: string; name: string }>;
}

export async function exportOrderToExcel(params: ExportOrderParams) {
  const { order, items, payments = [], history = [], store, customPaymentMethods = [] } = params;
  const currencyCode = (store.currency as CurrencyCode) || 'KZT';

  const orderSheet = [
    { Поле: 'Номер заказа', Значение: order.order_number },
    { Поле: 'Дата создания', Значение: new Date(order.created_at).toLocaleString('ru-RU') },
    { Поле: 'Статус', Значение: getOrderStatusLabel(order.status) },
    { Поле: 'Клиент', Значение: order.customer_name },
    { Поле: 'Телефон', Значение: order.customer_phone },
    { Поле: 'Город', Значение: order.delivery_city || order.customer_city || '' },
    { Поле: 'Адрес доставки', Значение: order.delivery_address || '' },
    {
      Поле: 'Способ доставки',
      Значение: order.delivery_method
        ? (deliveryMethodLabels as Record<string, string>)[order.delivery_method] || order.delivery_method
        : '',
    },
    { Поле: 'Информация о доставке', Значение: order.delivery_info || '' },
    {
      Поле: 'Способ оплаты',
      Значение: getPaymentMethodLabel(order.payment_method || '', customPaymentMethods),
    },
    { Поле: 'Комментарий по оплате', Значение: order.payment_comment || '' },
    { Поле: 'Сумма заказа', Значение: formatCurrency(order.total_amount, currencyCode) },
    { Поле: 'Оплачено', Значение: formatCurrency(order.paid_amount, currencyCode) },
    { Поле: 'Долг', Значение: formatCurrency(order.debt_amount, currencyCode) },
    { Поле: 'Примечания', Значение: order.notes || '' },
  ];

  const itemsSheet = items.map((item, index) => ({
    '№': index + 1,
    Артикул: item.product_sku,
    Наименование: item.product_name,
    Вариант: item.variant_name || '',
    'Цена (ед.)': formatCurrency(item.price, currencyCode),
    Количество: item.quantity,
    Сумма: formatCurrency(item.subtotal, currencyCode),
    'Комментарий сборщика': item.picker_comment || '',
    Собран: item.is_picked ? 'Да' : 'Нет',
  }));

  const paymentsSheet = payments.map((p) => ({
    Дата: new Date(p.created_at).toLocaleString('ru-RU'),
    Сумма: formatCurrency(p.amount, currencyCode),
    'Способ оплаты': getPaymentMethodLabel(p.payment_method, customPaymentMethods, p.custom_payment_method_id),
    Комментарий: p.notes || '',
  }));

  const historySheet = history.map((h) => ({
    Дата: new Date(h.created_at).toLocaleString('ru-RU'),
    Статус: getOrderStatusLabel(h.status),
    Комментарий: h.comment || '',
    'Изменил': h.changed_by_profile?.full_name || '',
  }));

  const sheets: Record<string, any[]> = {
    Заказ: orderSheet,
    Товары: itemsSheet,
    Оплаты: paymentsSheet,
    'История статусов': historySheet,
  };

  await exportToExcel({ Sheets: sheets }, `order-${order.order_number}-${new Date().toISOString().split('T')[0]}`);
}

export async function exportProductsToExcel(
  products: Array<{
    sku: string;
    name: string;
    description: string | null;
    price: number;
    stock_quantity: number;
    discount_percent: number;
    has_variants: boolean;
    min_quantity?: number;
    is_sold_in_packages?: boolean;
    package_quantity?: number;
    package_type?: 'unit' | 'package' | 'line' | 'box';
    line_quantity?: number;
    box_quantity?: number;
    badge?: string | null;
    instagram_url?: string | null;
    social_media_type?: 'instagram' | 'youtube' | null;
    is_active?: boolean;
    category?: { name: string; parent?: { name: string } | null } | null;
    brand?: { name: string } | null;
    variants?: Array<{
      name: string;
      sku: string;
      price_adjustment: number;
      stock_quantity: number;
    }>;
  }>,
  currencyCode: CurrencyCode = 'KZT'
) {
  const data: any[] = [];
  let rowNumber = 1;

  products.forEach((product) => {
    const categoryName = product.category?.parent?.name
      ? product.category.parent.name
      : product.category?.name || '';
    const subcategoryName = product.category?.parent?.name
      ? product.category.name
      : '';
    const brandName = product.brand?.name || '';

    const hasRealVariants = product.has_variants && product.variants && product.variants.length > 0;
    const productRowNumber = rowNumber;

    const finalPrice = product.price * (1 - (product.discount_percent || 0) / 100);

    const getPackageInfo = () => {
      const type = product.package_type || 'unit';
      if (type === 'unit') return 'Поштучно';
      if (type === 'package') return `Упак: ${product.package_quantity || 1} шт`;
      if (type === 'line') return `Линия: ${(product.package_quantity || 1) * (product.line_quantity || 1)} шт`;
      if (type === 'box') return `Короб: ${(product.package_quantity || 1) * (product.line_quantity || 1) * (product.box_quantity || 1)} шт`;
      return '';
    };

    const getBadge = () => {
      if (product.badge === 'hit') return 'ХИТ';
      if (product.badge === 'new') return 'НОВИНКА';
      if (product.badge === 'sale') return 'АКЦИЯ';
      return '';
    };

    const getSocialMediaType = () => {
      if (product.social_media_type === 'instagram') return 'Instagram';
      if (product.social_media_type === 'youtube') return 'YouTube';
      return '';
    };

    data.push({
      '№': productRowNumber,
      'Артикул': product.sku,
      'Наименование': product.name,
      'Описание': product.description || '',
      'Категория': categoryName,
      'Подкатегория': subcategoryName,
      'Бренд': brandName,
      'Цена': formatCurrency(product.price, currencyCode),
      'Скидка %': product.discount_percent || '',
      'Финал. цена': formatCurrency(finalPrice, currencyCode),
      'Остаток': product.stock_quantity,
      'Мин. заказ': product.min_quantity || 1,
      'Упаковка': getPackageInfo(),
      'Бейдж': getBadge(),
      'Instagram URL': product.instagram_url || '',
      'Тип соцсети': getSocialMediaType(),
      'Активен': product.is_active ? 'Да' : 'Нет',
    });

    rowNumber++;

    if (hasRealVariants) {
      product.variants!.forEach((variant, index) => {
        const variantPrice = product.price + variant.price_adjustment;
        const variantFinalPrice = variantPrice * (1 - (product.discount_percent || 0) / 100);

        data.push({
          '№': `${productRowNumber}.${index + 1}`,
          'Артикул': variant.sku,
          'Наименование': `${product.name} - ${variant.name}`,
          'Описание': '',
          'Категория': categoryName,
          'Подкатегория': subcategoryName,
          'Бренд': brandName,
          'Цена': formatCurrency(variantPrice, currencyCode),
          'Скидка %': product.discount_percent || '',
          'Финал. цена': formatCurrency(variantFinalPrice, currencyCode),
          'Остаток': variant.stock_quantity,
          'Мин. заказ': '',
          'Упаковка': '',
          'Бейдж': '',
          'Instagram URL': '',
          'Тип соцсети': '',
          'Активен': '',
        });
      });
    }
  });

  await exportToExcel(data, `products-${new Date().toISOString().split('T')[0]}`);
}

/** Строка прайс-листа (каталог: товары + варианты) */
export type PriceListRow = {
  name: string;
  sku: string;
  price: number;
  discount_percent: number | null;
  category_name: string;
  brand_name: string | null;
  stock_quantity: number;
  min_quantity: number | null;
  is_sold_in_packages?: boolean | null;
  package_quantity?: number | null;
  package_type?: string | null;
  line_quantity?: number | null;
  box_quantity?: number | null;
  badge?: string | null;
};

export async function exportPriceListToExcel(
  rows: PriceListRow[],
  options: { currency?: CurrencyCode; storeName?: string } = {}
) {
  const currencyCode = (options.currency as CurrencyCode) ?? 'KZT';
  const data = rows.map((row, index) => {
    const finalPrice = row.price * (1 - (row.discount_percent || 0) / 100);
    const packageType = row.package_type || 'unit';
    let packLabel = 'Поштучно';
    if (packageType === 'package') packLabel = `Упак: ${row.package_quantity || 1} шт`;
    if (packageType === 'line') packLabel = `Линия: ${(row.package_quantity || 1) * (row.line_quantity || 1)} шт`;
    if (packageType === 'box') packLabel = `Короб: ${(row.package_quantity || 1) * (row.line_quantity || 1) * (row.box_quantity || 1)} шт`;
    const badge = row.badge === 'hit' ? 'ХИТ' : row.badge === 'new' ? 'НОВИНКА' : row.badge === 'sale' ? 'АКЦИЯ' : '';
    return {
      '№': index + 1,
      'Артикул': row.sku,
      'Наименование': row.name,
      'Категория': row.category_name,
      'Бренд': row.brand_name || '',
      'Цена': formatCurrency(row.price, currencyCode),
      'Скидка %': row.discount_percent ?? '',
      'Итог. цена': formatCurrency(finalPrice, currencyCode),
      'Остаток': row.stock_quantity,
      'Мин. заказ': row.min_quantity ?? 1,
      'Упаковка': packLabel,
      'Бейдж': badge,
    };
  });
  const filename = options.storeName
    ? `price-list-${options.storeName}-${new Date().toISOString().split('T')[0]}`
    : `price-list-${new Date().toISOString().split('T')[0]}`;
  await exportToExcel(data, filename);
}
