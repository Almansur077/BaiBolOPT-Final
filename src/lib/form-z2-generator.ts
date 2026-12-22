import ExcelJS from 'exceljs';
import { countToWords, amountToWords } from './number-to-words';

interface OrderItem {
  product_name: string;
  product_sku: string;
  quantity: number;
  price: number;
  subtotal: number;
}

interface FormZ2Data {
  sellerName: string;
  sellerBin: string;
  orderNumber: string;
  orderDate: Date;
  items: OrderItem[];
  extraExpenses?: number;
  extraExpensesName?: string;
  deliveryMethod?: string;
  vatEnabled: boolean;
  vatRate: number;
  wholesaleDiscountDetails?: Array<{
    product_name: string;
    discount_percent: number;
    quantity: number;
  }>;
}

function getUnitOfMeasurement(item: OrderItem): string {
  return 'шт';
}

function calculateVAT(amount: number, vatRate: number): number {
  return amount * (vatRate / 100);
}

function calculateTotalWithVAT(amount: number, vatRate: number): number {
  return amount + calculateVAT(amount, vatRate);
}

export async function generateFormZ2(data: FormZ2Data): Promise<Blob> {
  const response = await fetch('/templates/form-z2-template.xlsx');
  
  if (!response.ok) {
    throw new Error(`Не удалось загрузить шаблон формы З-2: ${response.status} ${response.statusText}. Убедитесь, что файл шаблона находится в папке public/templates/`);
  }

  const arrayBuffer = await response.arrayBuffer();

  // Проверяем, что файл не пустой
  if (arrayBuffer.byteLength === 0) {
    throw new Error('Загруженный файл шаблона пуст. Возможно, файл поврежден.');
  }

  const workbook = new ExcelJS.Workbook();
  
  try {
    await workbook.xlsx.load(arrayBuffer);
  } catch (error) {
    throw new Error(`Ошибка при загрузке шаблона Excel: ${error instanceof Error ? error.message : 'Неизвестная ошибка'}. Убедитесь, что файл шаблона является валидным Excel файлом.`);
  }

  const worksheet = workbook.getWorksheet(1);
  if (!worksheet) {
    throw new Error('Worksheet not found');
  }

  worksheet.getCell('G10').value = data.sellerName;
  worksheet.getCell('T10').value = data.sellerBin;

  const formattedDate = data.orderDate.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  worksheet.getCell('T13').value = formattedDate;

  // Set order number in "Номер документа"
  worksheet.getCell('P13').value = data.orderNumber;

  worksheet.getCell('B18').value = data.sellerName;
  worksheet.getCell('H18').value = '';

  let currentRow = 23;
  let totalAmount = 0;
  let totalVAT = 0;

  const templateRow = worksheet.getRow(23);
  const columns = ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V'];

  // Calculate total rows needed (only items, no extra expenses)
  const totalDataRows = data.items.length;

  // Define merge ranges for each row based on template row 23
  const mergeRanges = [
    { start: 'C', end: 'G' },  // Наименование
    { start: 'H', end: 'J' },  // Номенклатурный номер
    { start: 'L', end: 'M' },  // Подлежит отпуску
    { start: 'N', end: 'O' },  // Отпущено
    { start: 'P', end: 'R' },  // Цена за единицу
    { start: 'S', end: 'T' },  // Сумма с НДС
    { start: 'U', end: 'V' }   // Сумма НДС
  ];

  // Calculate the total row position (after all items)
  const totalRowPosition = currentRow + totalDataRows;

  // Unmerge ALL cells in the range from row 23 to totalRow (including total row itself)
  // This ensures we start with a clean slate
  for (let rowNum = currentRow; rowNum <= totalRowPosition; rowNum++) {
    mergeRanges.forEach((range) => {
      try {
        worksheet.unMergeCells(`${range.start}${rowNum}:${range.end}${rowNum}`);
      } catch (e) {
        // If not merged, ignore
      }
    });
  }

  // Insert all rows at once (except first one which uses template row)
  if (totalDataRows > 1) {
    for (let i = 0; i < totalDataRows - 1; i++) {
      worksheet.insertRow(24, [], 'n'); // Use 'n' to NOT copy styles/merges
    }

    // Copy styles to inserted rows
    for (let i = 0; i < totalDataRows - 1; i++) {
      const rowNumber = 24 + i;
      const row = worksheet.getRow(rowNumber);

      columns.forEach((col) => {
        const templateCell = templateRow.getCell(col);
        const newCell = row.getCell(col);

        if (templateCell.style) {
          newCell.style = { ...templateCell.style };
        }
      });

      row.commit();
    }
  }

  let totalQuantity = 0;
  let rowIndex = 0;

  // Add all product items
  data.items.forEach((item, index) => {
    const unit = getUnitOfMeasurement(item);
    
    // Убеждаемся, что subtotal является числом
    const subtotal = typeof item.subtotal === 'number' && !isNaN(item.subtotal) ? item.subtotal : 0;
    const price = typeof item.price === 'number' && !isNaN(item.price) ? item.price : 0;
    const quantity = typeof item.quantity === 'number' && !isNaN(item.quantity) ? item.quantity : 0;
    
    const itemTotal = data.vatEnabled
      ? calculateTotalWithVAT(subtotal, data.vatRate)
      : subtotal;
    const itemVAT = data.vatEnabled
      ? calculateVAT(subtotal, data.vatRate)
      : 0;

    // Проверяем, что значения валидны перед сложением
    if (isNaN(itemTotal) || !isFinite(itemTotal)) {
      console.warn(`Invalid itemTotal for item ${index}:`, item);
    }
    if (isNaN(itemVAT) || !isFinite(itemVAT)) {
      console.warn(`Invalid itemVAT for item ${index}:`, item);
    }

    totalAmount += isNaN(itemTotal) || !isFinite(itemTotal) ? 0 : itemTotal;
    totalVAT += isNaN(itemVAT) || !isFinite(itemVAT) ? 0 : itemVAT;
    totalQuantity += isNaN(quantity) || !isFinite(quantity) ? 0 : quantity;

    const rowNumber = currentRow + rowIndex;
    const row = worksheet.getRow(rowNumber);

    // Copy styles from template (only for first row since others were already copied)
    if (rowNumber === 23) {
      columns.forEach((col) => {
        const templateCell = templateRow.getCell(col);
        const newCell = row.getCell(col);

        if (templateCell.style) {
          newCell.style = { ...templateCell.style };
        }
      });
    }

    // Merge cells for this row
    mergeRanges.forEach((range) => {
      worksheet.mergeCells(`${range.start}${rowNumber}:${range.end}${rowNumber}`);
    });

    // Set values
    row.getCell('B').value = index + 1;
    row.getCell('C').value = item.product_name;
    row.getCell('C').alignment = { vertical: 'middle', horizontal: 'center' };

    row.getCell('H').value = item.product_sku;
    row.getCell('H').alignment = { vertical: 'middle', horizontal: 'center' };

    row.getCell('K').value = unit;
    row.getCell('K').alignment = { vertical: 'middle', horizontal: 'center' };

    row.getCell('L').value = quantity;
    row.getCell('L').alignment = { vertical: 'middle', horizontal: 'center' };

    row.getCell('N').value = quantity;
    row.getCell('N').alignment = { vertical: 'middle', horizontal: 'center' };

    row.getCell('P').value = price;
    row.getCell('P').alignment = { vertical: 'middle', horizontal: 'center' };

    row.getCell('S').value = itemTotal;
    row.getCell('S').alignment = { vertical: 'middle', horizontal: 'center' };

    row.getCell('U').value = itemVAT;
    row.getCell('U').alignment = { vertical: 'middle', horizontal: 'center' };

    row.commit();
    rowIndex++;
  });

  const totalRow = currentRow + rowIndex;

  const totalRowObj = worksheet.getRow(totalRow);

  // Copy styles from template
  columns.forEach((col) => {
    const templateCell = templateRow.getCell(col);
    const newCell = totalRowObj.getCell(col);

    if (templateCell.style) {
      newCell.style = { ...templateCell.style };
    }
  });

  // Merge cells for total row
  worksheet.mergeCells(`L${totalRow}:M${totalRow}`);
  worksheet.mergeCells(`N${totalRow}:O${totalRow}`);
  worksheet.mergeCells(`P${totalRow}:R${totalRow}`);
  worksheet.mergeCells(`S${totalRow}:T${totalRow}`);
  worksheet.mergeCells(`U${totalRow}:V${totalRow}`);

  totalRowObj.getCell('K').value = 'Итого';

  totalRowObj.getCell('L').value = totalQuantity;
  totalRowObj.getCell('L').alignment = { vertical: 'middle', horizontal: 'center' };

  totalRowObj.getCell('N').value = totalQuantity;
  totalRowObj.getCell('N').alignment = { vertical: 'middle', horizontal: 'center' };

  totalRowObj.getCell('P').value = '';
  totalRowObj.getCell('P').alignment = { vertical: 'middle', horizontal: 'center' };

  totalRowObj.getCell('S').value = totalAmount;
  totalRowObj.getCell('S').alignment = { vertical: 'middle', horizontal: 'center' };

  totalRowObj.getCell('U').value = totalVAT;
  totalRowObj.getCell('U').alignment = { vertical: 'middle', horizontal: 'center' };

  totalRowObj.commit();

  const summaryRow = totalRow + 2;
  const quantityCell = worksheet.getCell(`G${summaryRow}`);
  quantityCell.value = countToWords(totalQuantity);
  quantityCell.alignment = { vertical: 'middle', horizontal: 'left' };

  const amountCell = worksheet.getCell(`M${summaryRow}`);
  // Убеждаемся, что totalAmount является валидным числом
  const finalAmount = (typeof totalAmount === 'number' && !isNaN(totalAmount) && isFinite(totalAmount)) 
    ? totalAmount 
    : 0;
  amountCell.value = amountToWords(finalAmount, 'KZT');
  amountCell.alignment = { vertical: 'middle', horizontal: 'left' };

  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function downloadFormZ2(blob: Blob, orderNumber: string, orderDate: Date) {
  const formattedDate = orderDate.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  const filename = `Накладная З-2 по заказу №${orderNumber} дата ${formattedDate}.xlsx`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
