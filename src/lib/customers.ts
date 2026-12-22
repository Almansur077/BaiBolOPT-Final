import { apiClient } from './api-client';

export async function findOrCreateCustomer(
  email: string,
  name: string,
  phone: string,
  storeId: string
): Promise<string | null> {
  try {
    // Check if customer exists by email or phone
    const { data: existingProfile } = await apiClient
      .from('profiles')
      .select('id')
      .eq('store_id', storeId)
      .or(`email.eq.${email},phone.eq.${phone}`)
      .maybeSingle()
      .execute();

    if (existingProfile) {
      return existingProfile.id;
    }

    // Create new customer account via API
    const tempPassword = Math.random().toString(36).slice(-8);

    const response = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/auth/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password: tempPassword,
        full_name: name,
        phone,
        role: 'customer',
        store_id: storeId,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      console.error('Error creating customer:', error);
      return null;
    }

    const authData = await response.json();

    // Profile is created automatically by the API, just update customer_status
    const { error: updateError } = await apiClient
      .from('profiles')
      .update({
        customer_status: 'STANDARD',
        total_purchases: 0,
      })
      .eq('id', authData.user.id)
      .execute();

    if (updateError) {
      console.error('Error updating profile:', updateError);
    }

    return authData.user.id;
  } catch (error) {
    console.error('Error in findOrCreateCustomer:', error);
    return null;
  }
}

// DEPRECATED: This function is no longer needed as total_purchases is now automatically
// updated by the database trigger 'update_customer_total_purchases' when orders
// are marked as completed or delivered.
// The trigger uses SUM(paid_amount) - SUM(refund_amount) for accurate calculations.
export async function updateCustomerPurchases(
  customerId: string,
  orderAmount: number
): Promise<void> {
  try {
    const { data: profile } = await apiClient
      .from('profiles')
      .select('total_purchases, bonus_points, customer_status, store_id')
      .eq('id', customerId)
      .single()
      .execute();

    if (!profile) return;

    const newTotalPurchases = (profile.total_purchases || 0) + orderAmount;
    const bonusPoints = Math.floor(orderAmount * 0.01);

    // Get store thresholds for tier upgrades
    const { data: store } = await apiClient
      .from('stores')
      .select('silver_threshold, gold_threshold')
      .eq('id', profile.store_id)
      .single()
      .execute();

    // Determine new customer status based on total purchases
    let newStatus: 'STANDARD' | 'SILVER' | 'GOLD' = 'STANDARD';
    if (store) {
      if (newTotalPurchases >= (store.gold_threshold || 1000000)) {
        newStatus = 'GOLD';
      } else if (newTotalPurchases >= (store.silver_threshold || 500000)) {
        newStatus = 'SILVER';
      }
    }

    await apiClient
      .from('profiles')
      .update({
        total_purchases: newTotalPurchases,
        bonus_points: (profile.bonus_points || 0) + bonusPoints,
        customer_status: newStatus,
      })
      .eq('id', customerId)
      .execute();
  } catch (error) {
    console.error('Error updating customer purchases:', error);
  }
}

export async function getCustomerDiscount(
  customerId: string | null,
  storeId: string
): Promise<number> {
  if (!customerId) return 0;

  try {
    const { data: profile } = await apiClient
      .from('profiles')
      .select('customer_status')
      .eq('id', customerId)
      .single()
      .execute();

    if (!profile) return 0;

    const { data: store } = await apiClient
      .from('stores')
      .select('standard_discount, silver_discount, gold_discount')
      .eq('id', storeId)
      .single()
      .execute();

    if (!store) return 0;

    switch (profile.customer_status) {
      case 'GOLD':
        return store.gold_discount || 10;
      case 'SILVER':
        return store.silver_discount || 5;
      case 'STANDARD':
      default:
        return store.standard_discount || 0;
    }
  } catch (error) {
    console.error('Error getting customer discount:', error);
    return 0;
  }
}
