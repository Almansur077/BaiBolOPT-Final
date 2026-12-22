import { useStore } from '../contexts/StoreContext';
import { formatCurrency, getCurrencySymbol, CurrencyCode } from '../lib/localization';

export function useCurrency() {
  // Хуки должны вызываться на верхнем уровне без условий
  const storeContext = useStore();
  const store = storeContext?.store || null;
  
  const currency = (store?.currency as CurrencyCode) || 'KZT';
  const symbol = getCurrencySymbol(currency);

  const format = (amount: number): string => {
    return formatCurrency(amount, currency);
  };

  return {
    currency,
    symbol,
    format,
  };
}
