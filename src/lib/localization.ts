export type CurrencyCode = 'KZT' | 'RUB' | 'USD' | 'EUR' | 'KGS' | 'UZS' | 'BYN' | 'TJS';
export type CountryCode = 'KZ' | 'RU' | 'UZ' | 'KG' | 'BY' | 'TJ' | 'AZ' | 'AM' | 'TM' | 'MD';

export interface Currency {
  code: CurrencyCode;
  symbol: string;
  name: string;
  country?: CountryCode;
}

export interface Country {
  code: CountryCode;
  name: string;
  flag: string;
  currency: CurrencyCode;
  cities: string[];
}

export const CURRENCIES: Record<CurrencyCode, Currency> = {
  KZT: { code: 'KZT', symbol: '₸', name: 'Тенге', country: 'KZ' },
  RUB: { code: 'RUB', symbol: '₽', name: 'Российский рубль', country: 'RU' },
  USD: { code: 'USD', symbol: '$', name: 'Доллар США' },
  EUR: { code: 'EUR', symbol: '€', name: 'Евро' },
  KGS: { code: 'KGS', symbol: 'с', name: 'Киргизский сом', country: 'KG' },
  UZS: { code: 'UZS', symbol: 'сўм', name: 'Узбекский сум', country: 'UZ' },
  BYN: { code: 'BYN', symbol: 'Br', name: 'Белорусский рубль', country: 'BY' },
  TJS: { code: 'TJS', symbol: 'смн', name: 'Таджикский сомони', country: 'TJ' },
};

export const COUNTRIES: Record<CountryCode, Country> = {
  KZ: {
    code: 'KZ',
    name: 'Казахстан',
    flag: '🇰🇿',
    currency: 'KZT',
    cities: [
      'Алматы',
      'Астана',
      'Шымкент',
      'Караганда',
      'Актобе',
      'Тараз',
      'Павлодар',
      'Усть-Каменогорск',
      'Семей',
      'Атырау',
      'Костанай',
      'Кызылорда',
      'Уральск',
      'Петропавловск',
      'Актау',
      'Темиртау',
      'Туркестан',
      'Кокшетау',
      'Талдыкорган',
      'Экибастуз',
    ],
  },
  RU: {
    code: 'RU',
    name: 'Россия',
    flag: '🇷🇺',
    currency: 'RUB',
    cities: [
      'Москва',
      'Санкт-Петербург',
      'Новосибирск',
      'Екатеринбург',
      'Казань',
      'Нижний Новгород',
      'Челябинск',
      'Самара',
      'Омск',
      'Ростов-на-Дону',
      'Уфа',
      'Красноярск',
      'Воронеж',
      'Пермь',
      'Волгоград',
      'Краснодар',
      'Саратов',
      'Тюмень',
      'Тольятти',
      'Ижевск',
    ],
  },
  UZ: {
    code: 'UZ',
    name: 'Узбекистан',
    flag: '🇺🇿',
    currency: 'UZS',
    cities: [
      'Ташкент',
      'Самарканд',
      'Бухара',
      'Андижан',
      'Наманган',
      'Фергана',
      'Ургенч',
      'Карши',
      'Нукус',
      'Термез',
      'Коканд',
      'Маргилан',
      'Джизак',
      'Навои',
      'Гулистан',
    ],
  },
  KG: {
    code: 'KG',
    name: 'Кыргызстан',
    flag: '🇰🇬',
    currency: 'KGS',
    cities: [
      'Бишкек',
      'Ош',
      'Джалал-Абад',
      'Каракол',
      'Токмок',
      'Балыкчы',
      'Кара-Балта',
      'Талас',
      'Нарын',
      'Баткен',
      'Кызыл-Кия',
      'Кант',
    ],
  },
  BY: {
    code: 'BY',
    name: 'Беларусь',
    flag: '🇧🇾',
    currency: 'BYN',
    cities: [
      'Минск',
      'Гомель',
      'Могилёв',
      'Витебск',
      'Гродно',
      'Брест',
      'Бобруйск',
      'Барановичи',
      'Борисов',
      'Пинск',
      'Орша',
      'Мозырь',
      'Солигорск',
      'Новополоцк',
      'Лида',
    ],
  },
  TJ: {
    code: 'TJ',
    name: 'Таджикистан',
    flag: '🇹🇯',
    currency: 'TJS',
    cities: [
      'Душанбе',
      'Худжанд',
      'Куляб',
      'Курган-Тюбе',
      'Истаравшан',
      'Турсунзаде',
      'Исфара',
      'Канибадам',
      'Пенджикент',
      'Хорог',
    ],
  },
  AZ: {
    code: 'AZ',
    name: 'Азербайджан',
    flag: '🇦🇿',
    currency: 'USD',
    cities: [
      'Баку',
      'Гянджа',
      'Сумгаит',
      'Мингечаур',
      'Нахичевань',
      'Ширван',
      'Ленкорань',
      'Шеки',
      'Евлах',
      'Хачмаз',
    ],
  },
  AM: {
    code: 'AM',
    name: 'Армения',
    flag: '🇦🇲',
    currency: 'USD',
    cities: [
      'Ереван',
      'Гюмри',
      'Ванадзор',
      'Вагаршапат',
      'Абовян',
      'Капан',
      'Раздан',
      'Армавир',
      'Гавар',
      'Аштарак',
    ],
  },
  TM: {
    code: 'TM',
    name: 'Туркменистан',
    flag: '🇹🇲',
    currency: 'USD',
    cities: [
      'Ашхабад',
      'Туркменабат',
      'Дашогуз',
      'Мары',
      'Балканабат',
      'Туркменбаши',
      'Теджен',
      'Байрамали',
    ],
  },
  MD: {
    code: 'MD',
    name: 'Молдова',
    flag: '🇲🇩',
    currency: 'EUR',
    cities: [
      'Кишинёв',
      'Тирасполь',
      'Бельцы',
      'Бендеры',
      'Рыбница',
      'Кагул',
      'Унгены',
      'Сороки',
      'Оргеев',
      'Дубоссары',
    ],
  },
};

export function formatCurrency(amount: number, currencyCode: CurrencyCode = 'KZT'): string {
  // Обработка NaN, null, undefined и некорректных значений
  if (amount == null || isNaN(amount) || !isFinite(amount)) {
    amount = 0;
  }
  
  const currency = CURRENCIES[currencyCode];
  const roundedAmount = Math.round(amount);
  if (!currency) return `${roundedAmount.toLocaleString('ru')} ₸`;

  return `${roundedAmount.toLocaleString('ru')} ${currency.symbol}`;
}

export function getCurrencySymbol(currencyCode: CurrencyCode = 'KZT'): string {
  return CURRENCIES[currencyCode]?.symbol || '₸';
}

export function getCitiesForCountry(countryCode: CountryCode): string[] {
  return COUNTRIES[countryCode]?.cities || [];
}

export function getCountryName(countryCode: CountryCode): string {
  return COUNTRIES[countryCode]?.name || '';
}

export function getCurrencyName(currencyCode: CurrencyCode): string {
  return CURRENCIES[currencyCode]?.name || '';
}

export type OrderStatus = 'new' | 'in_progress' | 'picking' | 'completed' | 'cancelled' | 'returned';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'Новый',
  in_progress: 'В обработке',
  picking: 'Сборка',
  completed: 'Завершен',
  cancelled: 'Отменен',
  returned: 'Возврат',
};

export function getOrderStatusLabel(status: string): string {
  return ORDER_STATUS_LABELS[status as OrderStatus] || status;
}

export type PaymentMethod = 'cash' | 'card' | 'bank_transfer' | 'credit' | string;

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Наличные',
  card: 'Карта',
  bank_transfer: 'Банковский перевод',
  credit: 'В кредит',
};

export function getPaymentMethodLabel(
  method: string,
  customPaymentMethods?: Array<{ id: string; name: string }>,
  customPaymentMethodId?: string | number | null
): string {
  if (customPaymentMethods) {
    // method can be 'custom' + customPaymentMethodId, or legacy 'custom_123' format
    const lookupId = (method === 'custom' && customPaymentMethodId != null)
      ? String(customPaymentMethodId)
      : method;
    const customMethod = customPaymentMethods.find(m => String(m.id) === String(lookupId));
    if (customMethod) {
      return customMethod.name;
    }
    // Legacy: method may be 'custom_1' — extract id
    if (method.startsWith('custom_')) {
      const legacyId = method.replace('custom_', '');
      const legacyMethod = customPaymentMethods.find(m => String(m.id) === String(legacyId));
      if (legacyMethod) return legacyMethod.name;
    }
  }
  return PAYMENT_METHOD_LABELS[method] || method;
}
