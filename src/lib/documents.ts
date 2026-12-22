import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { Database } from './database.types';
import { getPaymentMethodLabel, formatCurrency, CountryCode, CurrencyCode } from './localization';
import { Order, OrderItem, Store } from '../types';

interface OrderWithItems extends Order {
  items: Array<OrderItem & { wholesale_discount?: number }>;
}

interface CustomPaymentMethod {
  id: string;
  name: string;
  coefficient: number;
}

export function generateInvoiceHTML(
  order: OrderWithItems,
  store: Store,
  customPaymentMethods?: CustomPaymentMethod[],
  options?: { forPdf?: boolean }
): string {
  const curr = (store.currency as CurrencyCode) || 'KZT';
  const now = new Date();
  const formattedDate = now.toLocaleDateString('ru-RU');
  const formattedTime = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

  const itemsHTML = order.items
    .map(
      (item, index) => {
        const imageHTML = item.product_image_url
          ? `<img src="${item.product_image_url}" alt="${item.product_name}" style="width: 40px; height: 40px; object-fit: cover; border-radius: 4px; display: block; margin: 0 auto;" />`
          : '<div style="width: 40px; height: 40px; background-color: #f3f4f6; border-radius: 4px; display: flex; align-items: center; justify-content: center; margin: 0 auto;"><span style="color: #9ca3af; font-size: 10px;">Нет фото</span></div>';

        const priceCell = item.wholesale_discount && item.wholesale_discount > 0
          ? `<span style="text-decoration: line-through; color: #6b7280; font-size: 10px;">${formatCurrency(item.price, curr)}</span><br>
             <span style="color: #16a34a; font-weight: 600;">${formatCurrency(item.price - item.wholesale_discount, curr)}</span>`
          : formatCurrency(item.price, curr);

        const subtotalCell = item.wholesale_discount && item.wholesale_discount > 0
          ? `<span style="font-weight: 600;">${formatCurrency(item.subtotal, curr)}</span><br>
             <span style="color: #16a34a; font-size: 10px;">Оптовая скидка: -${formatCurrency(item.wholesale_discount * item.quantity, curr)}</span>`
          : formatCurrency(item.subtotal, curr);

        return `
      <tr>
        <td style="border: 1px solid #ddd; padding: 8px; text-align: center;">${index + 1}</td>
        <td style="border: 1px solid #ddd; padding: 6px; text-align: center;">${imageHTML}</td>
        <td style="border: 1px solid #ddd; padding: 8px;">${item.product_name}</td>
        <td style="border: 1px solid #ddd; padding: 8px; text-align: center;">${item.product_sku}</td>
        <td style="border: 1px solid #ddd; padding: 8px; text-align: right;">${priceCell}</td>
        <td style="border: 1px solid #ddd; padding: 8px; text-align: center;">${item.quantity}</td>
        <td style="border: 1px solid #ddd; padding: 8px; text-align: right; font-weight: 600;">${subtotalCell}</td>
      </tr>
    `;
      }
    )
    .join('');

  return `
    <!DOCTYPE html>
    <html lang="ru">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Счет №${order.order_number}</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          max-width: 800px;
          margin: 10px auto;
          padding: 10px;
          color: #333;
          font-size: 12px;
        }
        .header {
          text-align: center;
          margin-bottom: 12px;
          border-bottom: 2px solid #2563eb;
          padding-bottom: 10px;
        }
        .company-name {
          font-size: 20px;
          font-weight: bold;
          color: #2563eb;
          margin-bottom: 8px;
        }
        .invoice-title {
          font-size: 18px;
          font-weight: bold;
          margin: 10px 0;
        }
        .info-section {
          margin: 10px 0;
          padding: 8px;
          background-color: #f9fafb;
          border-radius: 4px;
        }
        .info-row {
          display: flex;
          align-items: center;
          gap: 8px;
          margin: 3px 0;
          font-size: 11px;
        }
        .info-label {
          font-weight: 600;
          color: #6b7280;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin: 10px 0;
          font-size: 11px;
        }
        th {
          background-color: #2563eb;
          color: white;
          padding: 12px;
          text-align: left;
          border: 1px solid #ddd;
        }
        .totals {
          margin-top: 10px;
          text-align: right;
        }
        .total-row {
          display: flex;
          justify-content: flex-end;
          gap: 20px;
          margin: 5px 0;
          font-size: 14px;
        }
        .total-label {
          font-weight: 600;
          min-width: 150px;
          text-align: right;
        }
        .total-value {
          min-width: 150px;
          text-align: right;
        }
        .grand-total {
          font-size: 18px;
          font-weight: bold;
          color: #2563eb;
          border-top: 2px solid #ddd;
          padding-top: 8px;
          margin-top: 8px;
        }
        .footer {
          margin-top: 20px;
          padding-top: 10px;
          border-top: 1px solid #ddd;
          text-align: center;
          color: #6b7280;
          font-size: 12px;
          line-height: 1.4;
        }
        @media print {
          body {
            margin: 0;
            padding: 15px;
          }
        }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="company-name">${store.name}</div>
      </div>

      <div class="invoice-title">Счет №${order.order_number}</div>

      <div class="info-section">
        <div class="info-row">
          <span class="info-label">Дата:</span>
          <span>${formattedDate} ${formattedTime}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Клиент:</span>
          <span>${order.customer_name}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Телефон:</span>
          <span>${order.customer_phone}</span>
        </div>
        ${
          (order as any).delivery_city
            ? `
        <div class="info-row">
          <span class="info-label">Город:</span>
          <span>${(order as any).delivery_city}</span>
        </div>
        `
            : ''
        }
        ${
          order.delivery_address
            ? `
        <div class="info-row">
          <span class="info-label">Адрес доставки:</span>
          <span>${order.delivery_address}</span>
        </div>
        `
            : ''
        }
        ${
          (order as any).delivery_method
            ? `
        <div class="info-row">
          <span class="info-label">Способ доставки:</span>
          <span>${(order as any).delivery_method === 'pickup' ? 'Самовывоз' : 'Грузоперевозка'}</span>
        </div>
        `
            : ''
        }
        ${
          (order as any).payment_method
            ? `
        <div class="info-row">
          <span class="info-label">Способ оплаты:</span>
          <span>${getPaymentMethodLabel((order as any).payment_method, customPaymentMethods, (order as any).custom_payment_method_id)}</span>
        </div>
        `
            : ''
        }
      </div>

      <table>
        <thead>
          <tr>
            <th style="text-align: center; width: 50px;">№</th>
            <th style="text-align: center; width: 60px;">Фото</th>
            <th>Наименование</th>
            <th style="text-align: center; width: 120px;">Артикул</th>
            <th style="text-align: right; width: 120px;">Цена</th>
            <th style="text-align: center; width: 80px;">Кол-во</th>
            <th style="text-align: right; width: 120px;">Сумма</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHTML}
        </tbody>
      </table>

      <div class="totals">
        ${(() => {
          const sbw = (order as any).subtotal_before_wholesale;
          const initialSum = sbw != null && sbw > 0
            ? sbw
            : order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
          const wda = (order as any).wholesale_discount_amount;
          const lda = (order as any).loyalty_discount_amount;
          const exe = (order as any).extra_expenses;
          const pm = (order as any).payment_method;
          const kc = (order as any).kaspi_commission_amount || 0;
          let html = '';
          if (initialSum > 0) {
            html += `
        <div class="total-row" style="font-size: 12px;">
          <span class="total-label">Первоначальная сумма за товары:</span>
          <span class="total-value">${formatCurrency(initialSum, (store.currency as CurrencyCode) || 'KZT')}</span>
        </div>`;
          }
          if (sbw && wda && wda > 0) {
            html += `
        <div class="total-row" style="font-size: 12px; color: #16a34a;">
          <span class="total-label">Оптовая скидка:</span>
          <span class="total-value">-${formatCurrency(wda, (store.currency as CurrencyCode) || 'KZT')}</span>
        </div>`;
          }
          if (lda && lda > 0) {
            html += `
        <div class="total-row" style="font-size: 12px; color: #2563eb;">
          <span class="total-label">Скидка по программе лояльности${(order as any).customer_status ? ' (' + (order as any).customer_status + ')' : ''}:</span>
          <span class="total-value">-${formatCurrency(lda, (store.currency as CurrencyCode) || 'KZT')}</span>
        </div>`;
          }
          if (exe && exe > 0) {
            html += `
        <div class="total-row" style="font-size: 12px;">
          <span class="total-label">${(order as any).extra_expenses_note || 'Доп. расходы'}:</span>
          <span class="total-value">+${formatCurrency(exe, (store.currency as CurrencyCode) || 'KZT')}</span>
        </div>`;
          }
          if (pm) {
            if (pm.startsWith('custom_') && customPaymentMethods) {
              const custom = customPaymentMethods.find(m => m.id === pm.replace('custom_', ''));
              if (custom && custom.coefficient > 0) {
                const sub = order.total_amount / (1 + custom.coefficient / 100);
                html += `
        <div class="total-row" style="font-size: 12px; color: #dc2626;">
          <span class="total-label">Комиссия ${custom.name} (${custom.coefficient}%):</span>
          <span class="total-value">+${formatCurrency(Math.round(order.total_amount - sub), (store.currency as CurrencyCode) || 'KZT')}</span>
        </div>`;
              }
            } else if (pm === 'kaspi' && kc > 0) {
              const sub = order.total_amount - kc;
              html += `
        <div class="total-row" style="font-size: 12px; color: #dc2626;">
          <span class="total-label">Комиссия Kaspi:</span>
          <span class="total-value">+${formatCurrency(Math.round(kc), (store.currency as CurrencyCode) || 'KZT')}</span>
        </div>`;
            }
          }
          html += `
        <div class="total-row" style="border-top: 1px solid #ddd; padding-top: 5px; margin-top: 5px;">
          <span class="total-label">Итого:</span>
          <span class="total-value">${formatCurrency(order.total_amount, (store.currency as CurrencyCode) || 'KZT')}</span>
        </div>`;
          if (order.paid_amount > 0) {
            html += `
        <div class="total-row">
          <span class="total-label">Оплачено:</span>
          <span class="total-value">${formatCurrency(order.paid_amount, (store.currency as CurrencyCode) || 'KZT')}</span>
        </div>
        <div class="total-row" style="color: #dc2626;">
          <span class="total-label">Остаток к оплате:</span>
          <span class="total-value">${formatCurrency(order.debt_amount, (store.currency as CurrencyCode) || 'KZT')}</span>
        </div>`;
          }
          return html;
        })()}
      </div>

      ${
        order.notes
          ? `
      <div class="info-section">
        <div class="info-label">Примечания:</div>
        <div style="margin-top: 8px;">${order.notes}</div>
      </div>
      `
          : ''
      }

      <div class="footer">
        <p style="margin: 5px 0; font-weight: 600;">Спасибо за ваш заказ!</p>
        ${store.whatsapp ? `<p style="margin: 3px 0;">WhatsApp: ${store.whatsapp}</p>` : ''}
        <p style="margin: 3px 0;">Онлайн каталог: <a href="https://baibol-opt.kz/catalog" style="color: #2563eb;">https://baibol-opt.kz/catalog</a></p>
      </div>

      ${
        options?.forPdf
          ? ''
          : `<script>
        window.onload = function() {
          window.print();
        };
      </script>`
      }
    </body>
    </html>
  `;
}

export function generateTaxInvoiceHTML(
  order: OrderWithItems,
  store: Store,
  customPaymentMethods?: CustomPaymentMethod[]
): string {
  const currency = (store.currency as CountryCode) || 'KZT';
  const country = (store.country as CountryCode) || 'KZ';
  const date = new Date(order.created_at);
  const formattedDate = date.toLocaleDateString('ru-RU');

  const itemsSubtotal = order.items.reduce((sum, item) => sum + item.subtotal, 0);
  const vatRate = country === 'KZ' ? 0.12 : 0.20;
  const vatAmount = itemsSubtotal * vatRate;
  const totalWithVAT = itemsSubtotal + vatAmount;

  return `
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Счет-фактура №${order.order_number}</title>
  <style>
    @page {
      size: A4;
      margin: 20mm;
    }

    body {
      font-family: 'Times New Roman', Times, serif;
      font-size: 11pt;
      line-height: 1.3;
      color: #000;
      margin: 0;
      padding: 20px;
      background: white;
    }

    .document {
      max-width: 210mm;
      margin: 0 auto;
      background: white;
      padding: 10mm;
    }

    .header {
      text-align: center;
      margin-bottom: 20px;
      border: 2px solid #000;
      padding: 15px;
    }

    .header h1 {
      font-size: 16pt;
      font-weight: bold;
      margin: 5px 0;
    }

    .info-grid {
      display: table;
      width: 100%;
      border: 1px solid #000;
      margin: 15px 0;
    }

    .info-row {
      display: table-row;
    }

    .info-cell {
      display: table-cell;
      border: 1px solid #000;
      padding: 8px;
    }

    .info-cell.label {
      width: 35%;
      font-weight: bold;
      background-color: #f0f0f0;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      margin: 20px 0;
    }

    table th,
    table td {
      border: 1px solid #000;
      padding: 6px;
      text-align: left;
    }

    table th {
      background-color: #e0e0e0;
      font-weight: bold;
      text-align: center;
      font-size: 10pt;
    }

    table td.number {
      text-align: center;
      width: 30px;
    }

    table td.quantity,
    table td.vat-rate {
      text-align: center;
      width: 70px;
    }

    table td.price,
    table td.amount {
      text-align: right;
      width: 100px;
    }

    .totals {
      margin: 20px 0;
      float: right;
      width: 50%;
    }

    .totals-table {
      width: 100%;
      border-collapse: collapse;
    }

    .totals-table td {
      border: 1px solid #000;
      padding: 8px;
    }

    .totals-table td.label {
      font-weight: bold;
      background-color: #f0f0f0;
    }

    .totals-table td.value {
      text-align: right;
      font-weight: bold;
    }

    .signatures {
      clear: both;
      margin-top: 60px;
    }

    .signature-block {
      margin: 30px 0;
    }

    .signature-block .position {
      font-weight: bold;
      margin-bottom: 5px;
    }

    .signature-block .line {
      border-bottom: 1px solid #000;
      margin: 20px 0;
      position: relative;
    }

    .signature-block .hint {
      text-align: center;
      font-size: 9pt;
      color: #666;
    }

    @media print {
      body {
        padding: 0;
      }

      .document {
        max-width: 100%;
        padding: 0;
      }

      .no-print {
        display: none;
      }
    }
  </style>
</head>
<body>
  <div class="document">
    <div class="header">
      <h1>СЧЕТ-ФАКТУРА №${order.order_number}</h1>
      <div style="font-size: 12pt;">от ${formattedDate}</div>
    </div>

    <div class="info-grid">
      <div class="info-row">
        <div class="info-cell label">Поставщик</div>
        <div class="info-cell">${store.name}</div>
      </div>
      ${store.bin ? `
      <div class="info-row">
        <div class="info-cell label">${country === 'KZ' ? 'БИН/ИИН' : 'ИНН'}</div>
        <div class="info-cell">${store.bin}</div>
      </div>` : ''}
      ${store.address ? `
      <div class="info-row">
        <div class="info-cell label">Адрес</div>
        <div class="info-cell">${store.address}${store.city ? ', ' + store.city : ''}</div>
      </div>` : ''}
      ${store.bank_name ? `
      <div class="info-row">
        <div class="info-cell label">Банк</div>
        <div class="info-cell">${store.bank_name}</div>
      </div>` : ''}
      ${store.bank_account ? `
      <div class="info-row">
        <div class="info-cell label">Расчетный счет</div>
        <div class="info-cell">${store.bank_account}</div>
      </div>` : ''}
    </div>

    <div class="info-grid">
      <div class="info-row">
        <div class="info-cell label">Покупатель</div>
        <div class="info-cell">${order.customer_name}</div>
      </div>
      <div class="info-row">
        <div class="info-cell label">Телефон</div>
        <div class="info-cell">${order.customer_phone}</div>
      </div>
      ${order.delivery_city ? `
      <div class="info-row">
        <div class="info-cell label">Адрес доставки</div>
        <div class="info-cell">${order.delivery_city}</div>
      </div>` : ''}
    </div>

    <table>
      <thead>
        <tr>
          <th class="number">№</th>
          <th>Наименование товара, описание</th>
          <th class="quantity">Кол-во</th>
          <th class="price">Цена</th>
          <th class="amount">Сумма</th>
          <th class="vat-rate">Ставка НДС</th>
          <th class="amount">Сумма НДС</th>
          <th class="amount">Всего</th>
        </tr>
      </thead>
      <tbody>
        ${order.items.map((item, index) => {
          const itemVAT = item.subtotal * vatRate;
          const itemTotal = item.subtotal + itemVAT;
          return `
        <tr>
          <td class="number">${index + 1}</td>
          <td>
            ${item.product_name}${item.product_variant_name ? ` (${item.product_variant_name})` : ''}
            <br/><small>Артикул: ${item.product_sku}</small>
          </td>
          <td class="quantity">${item.quantity}</td>
          <td class="price">${formatCurrency(item.price, currency)}</td>
          <td class="amount">${formatCurrency(item.subtotal, currency)}</td>
          <td class="vat-rate">${Math.round(vatRate * 100)}%</td>
          <td class="amount">${formatCurrency(itemVAT, currency)}</td>
          <td class="amount">${formatCurrency(itemTotal, currency)}</td>
        </tr>
        `;
        }).join('')}
      </tbody>
    </table>

    <div class="totals">
      <table class="totals-table">
        <tr>
          <td class="label">Всего без НДС:</td>
          <td class="value">${formatCurrency(itemsSubtotal, currency)}</td>
        </tr>
        <tr>
          <td class="label">Сумма НДС (${Math.round(vatRate * 100)}%):</td>
          <td class="value">${formatCurrency(vatAmount, currency)}</td>
        </tr>
        <tr style="background-color: #f0f0f0;">
          <td class="label" style="font-size: 13pt;">ИТОГО К ОПЛАТЕ:</td>
          <td class="value" style="font-size: 13pt;">${formatCurrency(totalWithVAT, currency)}</td>
        </tr>
      </table>
    </div>

    <div class="signatures">
      ${store.director_name ? `
      <div class="signature-block">
        <div class="position">Руководитель: ${store.director_name}</div>
        <div class="line"></div>
        <div class="hint">(подпись)</div>
      </div>
      ` : `
      <div class="signature-block">
        <div class="position">Руководитель: _______________________</div>
        <div class="line"></div>
        <div class="hint">(подпись)</div>
      </div>
      `}

      ${store.accountant_name ? `
      <div class="signature-block">
        <div class="position">Главный бухгалтер: ${store.accountant_name}</div>
        <div class="line"></div>
        <div class="hint">(подпись)</div>
      </div>
      ` : `
      <div class="signature-block">
        <div class="position">Главный бухгалтер: _______________________</div>
        <div class="line"></div>
        <div class="hint">(подпись)</div>
      </div>
      `}

      <div style="margin-top: 30px; text-align: right;">
        <div>М.П.</div>
        <div style="font-size: 9pt; color: #666;">(место для печати)</div>
      </div>
    </div>

    <div class="no-print" style="margin-top: 40px; text-align: center;">
      <button onclick="window.print()" style="padding: 10px 30px; font-size: 14pt; cursor: pointer; background: #3B82F6; color: white; border: none; border-radius: 8px;">
        Печать
      </button>
      <button onclick="window.close()" style="padding: 10px 30px; font-size: 14pt; cursor: pointer; background: #6B7280; color: white; border: none; border-radius: 8px; margin-left: 10px;">
        Закрыть
      </button>
    </div>
  </div>
</body>
</html>
  `;
}

export function printTaxInvoice(
  order: OrderWithItems,
  store: Store,
  customPaymentMethods?: CustomPaymentMethod[]
) {
  const html = generateTaxInvoiceHTML(order, store, customPaymentMethods);
  const printWindow = window.open('', '_blank');
  if (printWindow) {
    printWindow.document.write(html);
    printWindow.document.close();
  }
}

export function generatePriceListHTML(
  products: Array<{
    name: string;
    sku: string;
    price: number;
    discount_percent: number;
    category_name?: string;
    brand_name?: string | null;
    image_url?: string | null;
    isVariant?: boolean;
    stock_quantity?: number;
    min_quantity?: number;
    is_sold_in_packages?: boolean;
    package_quantity?: number;
    package_type?: 'unit' | 'package' | 'line' | 'box';
    line_quantity?: number;
    box_quantity?: number;
    badge?: string | null;
  }>,
  store: Store,
  options?: { siteUrl?: string }
): string {
  const now = new Date();
  const formattedDate = now.toLocaleDateString('ru-RU');
  const primaryColor = store.primary_color || '#2563eb';
  const siteUrl = options?.siteUrl ?? '';

  const groupedByCategory: { [key: string]: typeof products } = {};
  products.forEach((product) => {
    const category = product.category_name || 'Без категории';
    if (!groupedByCategory[category]) {
      groupedByCategory[category] = [];
    }
    groupedByCategory[category].push(product);
  });

  let globalIndex = 0;
  const currCode = (store.currency as CurrencyCode) || 'KZT';

  const categoriesHTML = Object.entries(groupedByCategory)
    .map(([category, items]) => {
      const itemsHTML = items
        .map((item) => {
          // Нумеруем только основные товары, не варианты
          if (!item.isVariant) {
            globalIndex++;
          }
          const currentIndex = item.isVariant ? '' : globalIndex;
          const discount = item.price * (item.discount_percent / 100);
          const finalPrice = item.price - discount;
          const imageHTML = item.image_url
            ? `<img src="${item.image_url}" alt="${item.name}" style="width: 50px; height: 50px; object-fit: cover; border-radius: 4px; display: block; margin: 0 auto;" />`
            : '<div style="width: 50px; height: 50px; background-color: #f3f4f6; border-radius: 4px; display: flex; align-items: center; justify-content: center; margin: 0 auto;"><span style="color: #9ca3af; font-size: 9px;">Нет<br/>фото</span></div>';

          const rowStyle = item.isVariant
            ? 'background-color: #f9fafb;'
            : '';

          const nameStyle = item.isVariant
            ? 'padding-left: 20px; font-style: italic; color: #6b7280;'
            : '';

          const stockColor = (item.stock_quantity || 0) > 10 ? '#16a34a' : (item.stock_quantity || 0) > 0 ? '#ca8a04' : '#dc2626';

          const badges = [];
          if (item.badge === 'hit') badges.push('<span style="background-color: #dc2626; color: white; padding: 2px 6px; border-radius: 3px; font-size: 8px; font-weight: 600; margin-right: 4px;">ХИТ</span>');
          if (item.badge === 'new') badges.push('<span style="background-color: #16a34a; color: white; padding: 2px 6px; border-radius: 3px; font-size: 8px; font-weight: 600; margin-right: 4px;">НОВИНКА</span>');
          if (item.badge === 'sale') badges.push('<span style="background-color: #f59e0b; color: white; padding: 2px 6px; border-radius: 3px; font-size: 8px; font-weight: 600; margin-right: 4px;">АКЦИЯ</span>');
          const badgesHTML = badges.length > 0 ? `<div style="margin-top: 4px;">${badges.join('')}</div>` : '';

          return `
          <tr style="${rowStyle}">
            <td style="border: 1px solid #ddd; padding: 6px; text-align: center; font-size: 10px;">${currentIndex}</td>
            <td style="border: 1px solid #ddd; padding: 4px; text-align: center;">${imageHTML}</td>
            <td style="border: 1px solid #ddd; padding: 6px; font-size: 10px; ${nameStyle}">${item.name}${badgesHTML}</td>
            <td style="border: 1px solid #ddd; padding: 6px; text-align: center; font-size: 10px;">${item.sku}</td>
            <td style="border: 1px solid #ddd; padding: 6px; text-align: center; font-size: 10px;">${item.brand_name || '—'}</td>
            <td style="border: 1px solid #ddd; padding: 6px; text-align: center; font-size: 10px; color: ${stockColor}; font-weight: 600;">
              ${item.stock_quantity || 0} шт
            </td>
            <td style="border: 1px solid #ddd; padding: 6px; text-align: center; font-size: 10px; font-weight: 600;">
              ${item.min_quantity || 1} шт
            </td>
            <td style="border: 1px solid #ddd; padding: 6px; text-align: center; font-size: 10px;">
              ${(() => {
                const type = item.package_type || 'unit';
                if (type === 'unit') return '—';
                if (type === 'package') return `Упак: ${item.package_quantity || 1} шт`;
                if (type === 'line') return `Линия: ${(item.package_quantity || 1) * (item.line_quantity || 1)} шт`;
                if (type === 'box') return `Короб: ${(item.package_quantity || 1) * (item.line_quantity || 1) * (item.box_quantity || 1)} шт`;
                return '—';
              })()}
            </td>
            <td style="border: 1px solid #ddd; padding: 6px; text-align: right; font-size: 10px;">
              ${
                item.discount_percent > 0
                  ? `<span style="text-decoration: line-through; color: #6b7280;">${formatCurrency(item.price, currCode)}</span><br>
                     <span style="color: #dc2626; font-weight: 600;">${formatCurrency(finalPrice, currCode)}</span>
                     <span style="color: #16a34a; font-size: 9px;"> (-${Math.round(item.discount_percent)}%)</span>`
                  : formatCurrency(item.price, currCode)
              }
            </td>
          </tr>
        `;
        })
        .join('');

      return `
        <div style="margin-bottom: 20px;">
          <h3 style="color: ${primaryColor}; margin: 15px 0 8px 0; padding-bottom: 6px; border-bottom: 2px solid ${primaryColor}; font-size: 14px;">
            ${category}
          </h3>
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 15px;">
            <thead>
              <tr>
                <th style="background-color: ${primaryColor}; color: white; padding: 8px; text-align: center; border: 1px solid #ddd; width: 40px; font-size: 10px;">№</th>
                <th style="background-color: ${primaryColor}; color: white; padding: 8px; text-align: center; border: 1px solid #ddd; width: 60px; font-size: 10px;">Фото</th>
                <th style="background-color: ${primaryColor}; color: white; padding: 8px; text-align: left; border: 1px solid #ddd; font-size: 10px;">Наименование</th>
                <th style="background-color: ${primaryColor}; color: white; padding: 8px; text-align: center; border: 1px solid #ddd; width: 80px; font-size: 10px;">Артикул</th>
                <th style="background-color: ${primaryColor}; color: white; padding: 8px; text-align: center; border: 1px solid #ddd; width: 80px; font-size: 10px;">Бренд</th>
                <th style="background-color: ${primaryColor}; color: white; padding: 8px; text-align: center; border: 1px solid #ddd; width: 70px; font-size: 10px;">Остаток</th>
                <th style="background-color: ${primaryColor}; color: white; padding: 8px; text-align: center; border: 1px solid #ddd; width: 70px; font-size: 10px;">Мин. заказ</th>
                <th style="background-color: ${primaryColor}; color: white; padding: 8px; text-align: center; border: 1px solid #ddd; width: 70px; font-size: 10px;">Упаковка</th>
                <th style="background-color: ${primaryColor}; color: white; padding: 8px; text-align: right; border: 1px solid #ddd; width: 100px; font-size: 10px;">Цена</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHTML}
            </tbody>
          </table>
        </div>
      `;
    })
    .join('');

  return `
    <!DOCTYPE html>
    <html lang="ru">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Прайс-лист - ${store.name}</title>
      <style>
        body {
          font-family: Arial, sans-serif;
          max-width: 1000px;
          margin: 15px auto;
          padding: 15px;
          color: #333;
          font-size: 11px;
        }
        .header {
          text-align: center;
          margin-bottom: 20px;
          border-bottom: 2px solid ${primaryColor};
          padding-bottom: 15px;
        }
        .company-name {
          font-size: 22px;
          font-weight: bold;
          color: ${primaryColor};
          margin-bottom: 8px;
        }
        .price-list-title {
          font-size: 18px;
          font-weight: bold;
          margin: 20px 0;
        }
        .date {
          color: #6b7280;
          font-size: 14px;
        }
        .footer {
          margin-top: 40px;
          padding-top: 20px;
          border-top: 1px solid #ddd;
          text-align: center;
          color: #6b7280;
          font-size: 14px;
        }
        @media print {
          body {
            margin: 0;
            padding: 15px;
          }
          .no-print {
            display: none;
          }
        }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="company-name">${store.name}</div>
        <div class="date" style="margin-top: 10px;">Дата: ${formattedDate}</div>
      </div>

      <div class="price-list-title">Прайс-лист</div>

      ${categoriesHTML}

      <div class="footer">
        <p><strong>Для заказа свяжитесь с нами:</strong> ${siteUrl ? `<a href="${siteUrl}">${siteUrl}</a>` : ''}</p>
        ${siteUrl ? '<p>Заказывайте тут.</p>' : ''}
      </div>
    </body>
    </html>
  `;
}

export function downloadDocument(html: string, filename: string) {
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Открывает HTML-документ в новой вкладке (без скачивания файла) */
export function openDocumentInNewTab(html: string) {
  const newWindow = window.open('', '_blank');
  if (newWindow) {
    newWindow.document.write(html);
    newWindow.document.close();
  }
}

export function printDocument(html: string) {
  const printWindow = window.open('', '_blank');
  if (printWindow) {
    printWindow.document.write(html);
    printWindow.document.close();
  }
}

/** Скачивает HTML прайс-листа как PDF без открытия окна печати */
export function downloadPriceListAsPDF(html: string, filename: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-9999px';
    iframe.style.width = '1000px';
    iframe.style.height = '100%';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument;
    if (!doc) {
      document.body.removeChild(iframe);
      reject(new Error('iframe contentDocument not available'));
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();

    const waitForImages = (): Promise<void> => {
      const imgs = doc.getElementsByTagName('img');
      if (imgs.length === 0) return Promise.resolve();
      return Promise.all(
        Array.from(imgs).map(
          (img) =>
            new Promise<void>((r) => {
              if (img.complete) r();
              else img.onload = () => r();
              img.onerror = () => r();
            })
        )
      ).then(() => {});
    };

    iframe.onload = () => {
      waitForImages()
        .then(() => {
          const body = doc.body;
          if (!body) {
            document.body.removeChild(iframe);
            reject(new Error('iframe body not available'));
            return;
          }
          return html2canvas(body, {
            scale: 2,
            useCORS: true,
            allowTaint: true,
            logging: false,
            width: body.scrollWidth,
            height: body.scrollHeight,
          });
        })
        .then((canvas) => {
          const pdf = new jsPDF('p', 'mm', 'a4');
          const pageW = pdf.internal.pageSize.getWidth();
          const pageH = pdf.internal.pageSize.getHeight();
          const margin = 10;
          const contentW = pageW - 2 * margin;
          const contentH = pageH - 2 * margin;
          const scale = contentW / canvas.width;
          const totalHeight = canvas.height * scale;
          let y = 0;
          let page = 0;
          while (y < totalHeight) {
            if (page > 0) pdf.addPage();
            const sliceH = Math.min(contentH, totalHeight - y);
            const srcY = y / scale;
            const srcH = sliceH / scale;
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = canvas.width;
            tempCanvas.height = Math.ceil(srcH);
            const ctx = tempCanvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(canvas, 0, srcY, canvas.width, srcH, 0, 0, canvas.width, srcH);
              const dataUrl = tempCanvas.toDataURL('image/png');
              pdf.addImage(dataUrl, 'PNG', margin, margin, contentW, sliceH);
            }
            y += sliceH;
            page++;
          }
          pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
          document.body.removeChild(iframe);
          resolve();
        })
        .catch((err) => {
          document.body.removeChild(iframe);
          reject(err);
        });
    };
  });
}

/** Скачивает накладную как PDF без открытия окна печати */
export function downloadInvoiceAsPDF(
  order: OrderWithItems,
  store: Store,
  customPaymentMethods?: CustomPaymentMethod[]
): Promise<void> {
  const html = generateInvoiceHTML(order, store, customPaymentMethods, { forPdf: true });
  return downloadPriceListAsPDF(html, `invoice-${order.order_number}`);
}
