import { Database } from './database.types';

type Product = Database['public']['Tables']['products']['Row'];

export function getPackagingInfo(product: Product) {
  const packageType = product.package_type || 'unit';
  const packageQty = product.package_quantity || 1;
  const lineQty = product.line_quantity || 1;
  const boxQty = product.box_quantity || 1;

  let unitLabel = '';
  let unitsPerItem = 1;
  let infoText = '';

  switch (packageType) {
    case 'package':
      unitLabel = 'упаковками';
      unitsPerItem = packageQty;
      infoText = `1 упаковка = ${packageQty} шт`;
      break;
    case 'line':
      unitLabel = 'линиями';
      unitsPerItem = packageQty;
      infoText = `1 линия = ${packageQty} шт`;
      break;
    case 'box':
      unitLabel = 'коробками';
      unitsPerItem = packageQty;
      infoText = `1 коробка = ${packageQty} шт`;
      break;
    case 'unit':
    default:
      unitLabel = 'шт';
      unitsPerItem = 1;
      infoText = '';
      break;
  }

  return {
    packageType,
    unitLabel,
    unitsPerItem,
    infoText,
    packageQty,
    lineQty,
    boxQty,
  };
}

export function formatQuantityWithUnits(quantity: number, product: Product): string {
  const info = getPackagingInfo(product);

  if (info.packageType === 'unit') {
    return `${quantity} шт`;
  }

  const totalUnits = quantity * info.unitsPerItem;
  return `${quantity} ${info.unitLabel} (${totalUnits} шт)`;
}

export function getMinQuantityText(product: Product): string {
  const info = getPackagingInfo(product);
  const minQtyInUnits = product.min_quantity || 1;

  if (info.packageType === 'unit') {
    return `${minQtyInUnits} шт`;
  }

  const minItems = Math.ceil(minQtyInUnits / info.unitsPerItem);
  const totalUnits = minItems * info.unitsPerItem;

  // Функция для правильного склонения
  const getPackageWord = (count: number) => {
    const lastDigit = count % 10;
    const lastTwoDigits = count % 100;
    if (lastTwoDigits >= 11 && lastTwoDigits <= 14) return 'упаковок';
    if (lastDigit === 1) return 'упаковка';
    if (lastDigit >= 2 && lastDigit <= 4) return 'упаковки';
    return 'упаковок';
  };

  const getLineWord = (count: number) => {
    const lastDigit = count % 10;
    const lastTwoDigits = count % 100;
    if (lastTwoDigits >= 11 && lastTwoDigits <= 14) return 'линий';
    if (lastDigit === 1) return 'линия';
    if (lastDigit >= 2 && lastDigit <= 4) return 'линии';
    return 'линий';
  };

  const getBoxWord = (count: number) => {
    const lastDigit = count % 10;
    const lastTwoDigits = count % 100;
    if (lastTwoDigits >= 11 && lastTwoDigits <= 14) return 'коробок';
    if (lastDigit === 1) return 'коробка';
    if (lastDigit >= 2 && lastDigit <= 4) return 'коробки';
    return 'коробок';
  };

  let word = '';
  if (info.packageType === 'package') {
    word = getPackageWord(minItems);
  } else if (info.packageType === 'line') {
    word = getLineWord(minItems);
  } else if (info.packageType === 'box') {
    word = getBoxWord(minItems);
  }

  return `${minItems} ${word} (${totalUnits} шт)`;
}
