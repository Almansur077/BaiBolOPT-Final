const ones = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
const tens = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
const teens = ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
const hundreds = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];

function numberToWordsRu(n: number): string {
  if (n === 0) return 'ноль';
  if (n < 0) return 'минус ' + numberToWordsRu(-n);

  const parts: string[] = [];

  const billions = Math.floor(n / 1000000000);
  if (billions > 0) {
    parts.push(convertHundreds(billions) + ' ' + pluralize(billions, 'миллиард', 'миллиарда', 'миллиардов'));
    n %= 1000000000;
  }

  const millions = Math.floor(n / 1000000);
  if (millions > 0) {
    parts.push(convertHundreds(millions) + ' ' + pluralize(millions, 'миллион', 'миллиона', 'миллионов'));
    n %= 1000000;
  }

  const thousands = Math.floor(n / 1000);
  if (thousands > 0) {
    parts.push(convertHundreds(thousands, true) + ' ' + pluralize(thousands, 'тысяча', 'тысячи', 'тысяч'));
    n %= 1000;
  }

  if (n > 0) {
    parts.push(convertHundreds(n));
  }

  return parts.join(' ').trim();
}

function convertHundreds(n: number, feminine = false): string {
  const parts: string[] = [];

  const h = Math.floor(n / 100);
  if (h > 0) {
    parts.push(hundreds[h]);
  }

  n %= 100;

  if (n >= 10 && n < 20) {
    parts.push(teens[n - 10]);
  } else {
    const t = Math.floor(n / 10);
    if (t > 0) {
      parts.push(tens[t]);
    }

    const o = n % 10;
    if (o > 0) {
      if (feminine && o === 1) {
        parts.push('одна');
      } else if (feminine && o === 2) {
        parts.push('две');
      } else {
        parts.push(ones[o]);
      }
    }
  }

  return parts.join(' ').trim();
}

function pluralize(n: number, one: string, few: string, many: string): string {
  n = Math.abs(n) % 100;
  const n1 = n % 10;

  if (n > 10 && n < 20) return many;
  if (n1 > 1 && n1 < 5) return few;
  if (n1 === 1) return one;
  return many;
}

export function countToWords(count: number): string {
  if (count === 0) return 'Ноль';

  const word = numberToWordsRu(count);
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function amountToWords(amount: number, currency: 'KZT' | 'RUB' | 'USD' = 'KZT'): string {
  // Проверяем, что amount является валидным числом
  if (typeof amount !== 'number' || isNaN(amount) || !isFinite(amount)) {
    console.error('amountToWords: Invalid amount value:', amount);
    return 'Ноль тенге 00 тиын';
  }

  // Убеждаемся, что amount неотрицательный
  const validAmount = Math.max(0, amount);
  
  const integerPart = Math.floor(validAmount);
  const fractionalPart = Math.round((validAmount - integerPart) * 100);

  let result = '';

  if (integerPart === 0) {
    result = 'Ноль';
  } else {
    const word = numberToWordsRu(integerPart);
    result = word.charAt(0).toUpperCase() + word.slice(1);
  }

  if (currency === 'KZT') {
    result += ' ' + pluralize(integerPart, 'тенге', 'тенге', 'тенге');
    result += ' ' + fractionalPart.toString().padStart(2, '0');
    result += ' ' + pluralize(fractionalPart, 'тиын', 'тиын', 'тиын');
  } else if (currency === 'RUB') {
    result += ' ' + pluralize(integerPart, 'рубль', 'рубля', 'рублей');
    result += ' ' + fractionalPart.toString().padStart(2, '0');
    result += ' ' + pluralize(fractionalPart, 'копейка', 'копейки', 'копеек');
  } else if (currency === 'USD') {
    result += ' ' + pluralize(integerPart, 'доллар', 'доллара', 'долларов');
    result += ' ' + fractionalPart.toString().padStart(2, '0');
    result += ' ' + pluralize(fractionalPart, 'цент', 'цента', 'центов');
  }

  return result;
}
