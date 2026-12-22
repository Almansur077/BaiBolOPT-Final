import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { CustomerStatus, LoyaltyTier, CUSTOMER_STATUS_LABELS } from '../lib/constants';

export function useLoyalty() {
  const { profile } = useAuth();
  const { store } = useStore();

  const getCustomerStatus = (): CustomerStatus => {
    if (!profile || profile.role !== 'customer') {
      return 'STANDARD';
    }
    return (profile.customer_status as CustomerStatus) || 'STANDARD';
  };

  const getDiscount = (): number => {
    if (!profile || !store || profile.role !== 'customer') {
      return 0;
    }
    if (!store.loyalty_program_enabled) {
      return 0;
    }

    const status = getCustomerStatus();

    switch (status) {
      case 'GOLD':
        return store.gold_discount || 10;
      case 'SILVER':
        return store.silver_discount || 5;
      case 'STANDARD':
      default:
        return store.standard_discount || 0;
    }
  };

  const getLoyaltyTiers = (): LoyaltyTier[] => {
    if (!store) {
      return [
        {
          status: 'STANDARD',
          label: CUSTOMER_STATUS_LABELS.STANDARD,
          discount: 0,
          threshold: 0,
          color: 'text-gray-600',
          icon: '⭐',
        },
        {
          status: 'SILVER',
          label: CUSTOMER_STATUS_LABELS.SILVER,
          discount: 5,
          threshold: 500000,
          color: 'text-gray-400',
          icon: '⭐⭐',
        },
        {
          status: 'GOLD',
          label: CUSTOMER_STATUS_LABELS.GOLD,
          discount: 10,
          threshold: 1000000,
          color: 'text-yellow-500',
          icon: '⭐⭐⭐',
        },
      ];
    }

    return [
      {
        status: 'STANDARD',
        label: CUSTOMER_STATUS_LABELS.STANDARD,
        discount: store.standard_discount || 0,
        threshold: 0,
        color: 'text-gray-600',
        icon: '⭐',
      },
      {
        status: 'SILVER',
        label: CUSTOMER_STATUS_LABELS.SILVER,
        discount: store.silver_discount || 5,
        threshold: store.silver_threshold || 500000,
        color: 'text-gray-400',
        icon: '⭐⭐',
      },
      {
        status: 'GOLD',
        label: CUSTOMER_STATUS_LABELS.GOLD,
        discount: store.gold_discount || 10,
        threshold: store.gold_threshold || 1000000,
        color: 'text-yellow-500',
        icon: '⭐⭐⭐',
      },
    ];
  };

  const getCurrentTier = (): LoyaltyTier | null => {
    if (!store?.loyalty_program_enabled) {
      return null;
    }
    const status = getCustomerStatus();
    const tiers = getLoyaltyTiers();
    return tiers.find((tier) => tier.status === status) || null;
  };

  const getNextTier = (): LoyaltyTier | null => {
    const status = getCustomerStatus();
    const tiers = getLoyaltyTiers();

    if (status === 'GOLD') return null;
    if (status === 'SILVER') return tiers.find((t) => t.status === 'GOLD') || null;
    return tiers.find((t) => t.status === 'SILVER') || null;
  };

  const getProgressToNextTier = (): number => {
    if (!profile || profile.role !== 'customer') return 0;

    const nextTier = getNextTier();
    if (!nextTier) return 100;

    const currentPurchases = profile.total_purchases || 0;
    const nextThreshold = nextTier.threshold;

    if (currentPurchases >= nextThreshold) return 100;

    return Math.floor((currentPurchases / nextThreshold) * 100);
  };

  const formatPrice = (price: number): string => {
    return new Intl.NumberFormat('ru-KZ', {
      style: 'currency',
      currency: 'KZT',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Math.round(price));
  };

  const calculateDiscountedPrice = (originalPrice: number): number => {
    const discount = getDiscount();
    return originalPrice * (1 - discount / 100);
  };

  return {
    getCustomerStatus,
    getDiscount,
    getLoyaltyTiers,
    getCurrentTier,
    getNextTier,
    getProgressToNextTier,
    formatPrice,
    calculateDiscountedPrice,
  };
}
