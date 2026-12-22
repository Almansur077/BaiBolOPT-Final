export const statusConfig = {
  new: { label: 'Новый', color: 'bg-blue-100 text-blue-700', next: ['in_progress', 'cancelled'] },
  in_progress: { label: 'В работе', color: 'bg-indigo-100 text-indigo-700', next: ['picking', 'cancelled'] },
  picking: { label: 'Сборка', color: 'bg-purple-100 text-purple-700', next: ['completed', 'cancelled'] },
  completed: { label: 'Завершен', color: 'bg-green-100 text-green-700', next: ['returned'] },
  cancelled: { label: 'Отменен', color: 'bg-gray-100 text-gray-700', next: [] },
  returned: { label: 'Возврат товара', color: 'bg-red-100 text-red-700', next: [] },
};

export const deliveryMethodLabels = {
  pickup: 'Самовывоз',
  cargo: 'Грузоперевозка',
};

export const paymentMethodLabels: Record<string, string> = {
  kaspi: 'Kaspi',
  cash: 'Наличные',
};

export function getPaymentMethods(showKaspi: boolean = true): Array<{ value: string; label: string }> {
  const methods = [
    { value: 'cash', label: 'Наличные' },
  ];

  if (showKaspi) {
    methods.unshift({ value: 'kaspi', label: 'Kaspi' });
  }

  return methods;
}

export type CustomerStatus = 'STANDARD' | 'SILVER' | 'GOLD';

export interface LoyaltyTier {
  status: CustomerStatus;
  label: string;
  discount: number;
  threshold: number;
  color: string;
  icon: string;
}

export const CUSTOMER_STATUS_LABELS: Record<CustomerStatus, string> = {
  STANDARD: 'Стандарт',
  SILVER: 'Серебро',
  GOLD: 'Золото',
};
