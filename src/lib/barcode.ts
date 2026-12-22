import { formatCurrency } from './localization';
import type { CurrencyCode } from './localization';

export async function generateBarcode(value: string): Promise<string> {
  const JsBarcode = (await import('jsbarcode')).default;
  const canvas = document.createElement('canvas');
  JsBarcode(canvas, value, {
    format: 'CODE128',
    width: 2,
    height: 50,
    displayValue: true,
    fontSize: 14,
    margin: 10,
  });
  return canvas.toDataURL('image/png');
}

export function generateBarcodeForProduct(sku: string): string {
  if (!sku) {
    const timestamp = Date.now().toString();
    return `PRD${timestamp.slice(-10)}`;
  }
  return sku.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

export async function generateBarcodeLabelHTML(
  productName: string,
  sku: string,
  barcode: string,
  price?: number,
  currencyCode: CurrencyCode = 'KZT'
): Promise<string> {
  const barcodeImage = await generateBarcode(barcode);

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8">
        <title>Этикетка - ${productName}</title>
        <style>
          @page {
            size: 50mm 30mm;
            margin: 0;
          }

          body {
            margin: 0;
            padding: 2mm;
            font-family: Arial, sans-serif;
            width: 50mm;
            height: 30mm;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
          }

          .product-name {
            font-size: 8pt;
            font-weight: bold;
            text-align: center;
            margin-bottom: 1mm;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            max-width: 46mm;
          }

          .barcode-container {
            margin: 1mm 0;
          }

          .barcode-image {
            max-width: 46mm;
            height: auto;
          }

          .price {
            font-size: 10pt;
            font-weight: bold;
            margin-top: 1mm;
          }

          .sku {
            font-size: 7pt;
            color: #666;
          }
        </style>
      </head>
      <body>
        <div class="product-name">${productName}</div>
        <div class="barcode-container">
          <img src="${barcodeImage}" alt="Barcode" class="barcode-image">
        </div>
        ${price ? `<div class="price">${formatCurrency(price, currencyCode)}</div>` : ''}
        <div class="sku">Арт: ${sku}</div>
      </body>
    </html>
  `;
}

export async function printBarcodeLabel(
  productName: string,
  sku: string,
  barcode: string,
  price?: number,
  currencyCode: CurrencyCode = 'KZT'
): Promise<void> {
  const html = await generateBarcodeLabelHTML(productName, sku, barcode, price, currencyCode);
  const printWindow = window.open('', '_blank');

  if (printWindow) {
    printWindow.document.write(html);
    printWindow.document.close();

    printWindow.onload = () => {
      printWindow.focus();
      setTimeout(() => {
        printWindow.print();
      }, 250);
    };
  }
}
