// Этот файл устарел. Используйте функции из documents.ts
// Оставлен для обратной совместимости

import { formatCurrency, CountryCode } from './localization';

interface InvoiceData {
  order: {
    order_number: string;
    created_at: string;
    customer_name: string;
    customer_phone: string;
    delivery_city?: string;
    delivery_method?: string;
    payment_method?: string;
    total_amount: number;
    subtotal_before_discount?: number;
    loyalty_discount_amount?: number;
    wholesale_discount_amount?: number;
    extra_expenses?: number;
    kaspi_commission_amount?: number;
  };
  items: Array<{
    product_name: string;
    product_sku: string;
    product_variant_name?: string;
    quantity: number;
    price: number;
    subtotal: number;
  }>;
  store: {
    name: string;
    phone?: string;
    address?: string;
    city?: string;
    country?: CountryCode;
    currency?: string;
    bin?: string;
    bank_name?: string;
    bank_account?: string;
    director_name?: string;
    accountant_name?: string;
  };
}

/**
 * @deprecated Используйте generateInvoiceHTML из documents.ts
 */
export function generateInvoiceHTML(data: InvoiceData): string {
  const { order, items, store } = data;
  const currency = store.currency || 'KZT';
  const country = store.country || 'KZ';

  const date = new Date(order.created_at);
  const formattedDate = date.toLocaleDateString('ru-RU');

  let html = `
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Накладная №${order.order_number}</title>
  <style>
    @page {
      size: A4;
      margin: 20mm;
    }

    body {
      font-family: 'Times New Roman', Times, serif;
      font-size: 12pt;
      line-height: 1.4;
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
    }

    .header h1 {
      font-size: 18pt;
      font-weight: bold;
      margin: 10px 0;
    }

    .info-section {
      margin: 15px 0;
    }

    .info-row {
      display: flex;
      justify-content: space-between;
      margin: 5px 0;
    }

    .info-label {
      font-weight: bold;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      margin: 20px 0;
    }

    table th,
    table td {
      border: 1px solid #000;
      padding: 8px;
      text-align: left;
    }

    table th {
      background-color: #f0f0f0;
      font-weight: bold;
      text-align: center;
    }

    table td.number {
      text-align: center;
      width: 40px;
    }

    table td.quantity {
      text-align: center;
      width: 80px;
    }

    table td.price,
    table td.amount {
      text-align: right;
      width: 120px;
    }

    .totals {
      margin: 20px 0;
      text-align: right;
    }

    .totals-row {
      display: flex;
      justify-content: flex-end;
      margin: 8px 0;
      font-size: 11pt;
    }

    .totals-row.final {
      font-size: 14pt;
      font-weight: bold;
      margin-top: 15px;
      padding-top: 10px;
      border-top: 2px solid #000;
    }

    .totals-label {
      width: 200px;
      text-align: right;
      padding-right: 20px;
    }

    .totals-value {
      width: 150px;
      text-align: right;
      font-weight: bold;
    }

    .signatures {
      margin-top: 40px;
    }

    .signature-line {
      display: flex;
      justify-content: space-between;
      margin: 30px 0;
    }

    .signature-field {
      width: 45%;
    }

    .signature-field .label {
      margin-bottom: 5px;
    }

    .signature-field .line {
      border-bottom: 1px solid #000;
      height: 30px;
      margin-top: 5px;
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
      <h1>ТОВАРНАЯ НАКЛАДНАЯ №${order.order_number}</h1>
      <div>от ${formattedDate}</div>
    </div>

    <div class="info-section">
      <div class="info-row">
        <span class="info-label">Поставщик:</span>
        <span>${store.name}</span>
      </div>
      ${store.address ? `
      <div class="info-row">
        <span class="info-label">Адрес:</span>
        <span>${store.address}${store.city ? ', ' + store.city : ''}</span>
      </div>` : ''}
      ${store.phone ? `
      <div class="info-row">
        <span class="info-label">Телефон:</span>
        <span>${store.phone}</span>
      </div>` : ''}
      ${store.bin ? `
      <div class="info-row">
        <span class="info-label">${country === 'KZ' ? 'БИН/ИИН' : 'ИНН'}:</span>
        <span>${store.bin}</span>
      </div>` : ''}
    </div>

    <div class="info-section">
      <div class="info-row">
        <span class="info-label">Покупатель:</span>
        <span>${order.customer_name}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Телефон:</span>
        <span>${order.customer_phone}</span>
      </div>
      ${order.delivery_city ? `
      <div class="info-row">
        <span class="info-label">Город:</span>
        <span>${order.delivery_city}</span>
      </div>` : ''}
    </div>

    <table>
      <thead>
        <tr>
          <th class="number">№</th>
          <th>Наименование товара</th>
          <th>Артикул</th>
          <th class="quantity">Кол-во</th>
          <th class="price">Цена</th>
          <th class="amount">Сумма</th>
        </tr>
      </thead>
      <tbody>
        ${items.map((item, index) => `
        <tr>
          <td class="number">${index + 1}</td>
          <td>
            ${item.product_name}
            ${item.product_variant_name ? `<br/><small>${item.product_variant_name}</small>` : ''}
          </td>
          <td>${item.product_sku}</td>
          <td class="quantity">${item.quantity}</td>
          <td class="price">${formatCurrency(item.price, currency)}</td>
          <td class="amount">${formatCurrency(item.subtotal, currency)}</td>
        </tr>
        `).join('')}
      </tbody>
    </table>

    <div class="totals">
      ${order.subtotal_before_discount && order.subtotal_before_discount !== order.total_amount ? `
      <div class="totals-row">
        <div class="totals-label">Сумма до скидки:</div>
        <div class="totals-value">${formatCurrency(order.subtotal_before_discount, currency)}</div>
      </div>
      ` : ''}

      ${order.loyalty_discount_amount ? `
      <div class="totals-row">
        <div class="totals-label">Скидка лояльности:</div>
        <div class="totals-value">-${formatCurrency(order.loyalty_discount_amount, currency)}</div>
      </div>
      ` : ''}

      ${order.wholesale_discount_amount ? `
      <div class="totals-row">
        <div class="totals-label">Оптовая скидка:</div>
        <div class="totals-value">-${formatCurrency(order.wholesale_discount_amount, currency)}</div>
      </div>
      ` : ''}

      ${order.extra_expenses ? `
      <div class="totals-row">
        <div class="totals-label">Дополнительные расходы:</div>
        <div class="totals-value">+${formatCurrency(order.extra_expenses, currency)}</div>
      </div>
      ` : ''}

      ${order.kaspi_commission_amount ? `
      <div class="totals-row">
        <div class="totals-label">Комиссия Kaspi:</div>
        <div class="totals-value">+${formatCurrency(order.kaspi_commission_amount, currency)}</div>
      </div>
      ` : ''}

      <div class="totals-row final">
        <div class="totals-label">ИТОГО:</div>
        <div class="totals-value">${formatCurrency(order.total_amount, currency)}</div>
      </div>
    </div>

    <div class="signatures">
      <div class="signature-line">
        <div class="signature-field">
          <div class="label">Отпустил:</div>
          <div class="line"></div>
          <div style="text-align: center; margin-top: 5px;">
            <small>(подпись)</small>
          </div>
        </div>
        <div class="signature-field">
          <div class="label">Получил:</div>
          <div class="line"></div>
          <div style="text-align: center; margin-top: 5px;">
            <small>(подпись)</small>
          </div>
        </div>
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

  return html;
}

/**
 * @deprecated Используйте generateTaxInvoiceHTML из documents.ts
 */
export function generateTaxInvoiceHTML(data: InvoiceData): string {
  const { order, items, store } = data;
  const currency = store.currency || 'KZT';
  const country = store.country || 'KZ';

  const date = new Date(order.created_at);
  const formattedDate = date.toLocaleDateString('ru-RU');

  const itemsSubtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
  const vatRate = country === 'KZ' ? 0.12 : 0.20;
  const vatAmount = itemsSubtotal * vatRate;
  const totalWithVAT = itemsSubtotal + vatAmount;

  let html = `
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
        ${items.map((item, index) => {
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

  return html;
}

/**
 * @deprecated Используйте printDocument из documents.ts
 */
export function printInvoice(data: InvoiceData) {
  const html = generateInvoiceHTML(data);
  const printWindow = window.open('', '_blank');
  if (printWindow) {
    printWindow.document.write(html);
    printWindow.document.close();
  }
}

/**
 * @deprecated Используйте printTaxInvoice из documents.ts
 */
export function printTaxInvoice(data: InvoiceData) {
  const html = generateTaxInvoiceHTML(data);
  const printWindow = window.open('', '_blank');
  if (printWindow) {
    printWindow.document.write(html);
    printWindow.document.close();
  }
}
