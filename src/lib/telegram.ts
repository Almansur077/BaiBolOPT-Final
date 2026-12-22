import { apiClient } from './api-client';
import { formatCurrency } from './localization';
import type { CurrencyCode } from './localization';

interface NotificationParams {
  storeId: string;
  eventType: string;
  message: string;
  userId?: string;
  newStatus?: string;
}

export async function sendTelegramNotification({
  storeId,
  eventType,
  message,
  userId,
  newStatus,
}: NotificationParams) {
  try {

    const result = await apiClient
      .from('telegram_bots')
      .select('*')
      .eq('store_id', storeId)
      .eq('is_store_bot', true)
      .eq('is_active', true)
      .maybeSingle()
      .execute();

    // Если ошибка 401 (Unauthorized), просто пропускаем отправку уведомления
    // Это нормально для публичных страниц, где пользователь не авторизован
    if (result.error) {
      const errorMessage = result.error.message || '';
      if (errorMessage.includes('401') || errorMessage.includes('Unauthorized')) {
        // Тихо пропускаем - не выводим в консоль, так как это ожидаемое поведение
        return;
      }
      console.error('❌ Error fetching store bot:', result.error);
      return;
    }

    const storeBot = result.data;

    if (!storeBot) {
      return;
    }

    // bot_token intentionally not logged for security

    const recipients: Array<{ chat_id: string; settings: Record<string, boolean>; bot_token?: string }> = [];

    if (userId) {
      const profileResult = await apiClient
        .from('profiles')
        .select('role')
        .eq('id', userId)
        .maybeSingle()
        .execute();

      // Если ошибка 401, пропускаем отправку уведомления
      if (profileResult.error) {
        const errorMessage = profileResult.error.message || '';
        if (errorMessage.includes('401') || errorMessage.includes('Unauthorized')) {
          return;
        }
      }

      const profile = profileResult.data;
      if (!profile) {
        return;
      }

      if (profile.role === 'customer') {
        const customerChatResult = await apiClient
          .from('customer_chat_ids')
          .select('*')
          .eq('store_id', storeId)
          .eq('user_id', userId)
          .eq('is_active', true)
          .maybeSingle()
          .execute();

        // Игнорируем ошибки 401 для customer_chat_ids
        if (!customerChatResult.error || !customerChatResult.error.message?.includes('401')) {
          const customerChat = customerChatResult.data;
          if (customerChat) {
            recipients.push({
              chat_id: customerChat.chat_id,
              settings: customerChat.notification_settings || {},
            });
          } else {
          }
        }
      } else {
        const staffBotResult = await apiClient
          .from('telegram_bots')
          .select('*')
          .eq('user_id', userId)
          .eq('is_active', true)
          .maybeSingle()
          .execute();

        // Игнорируем ошибки 401 для staffBot
        if (!staffBotResult.error || !staffBotResult.error.message?.includes('401')) {
          const staffBot = staffBotResult.data;
          if (staffBot) {
            recipients.push({
              chat_id: staffBot.chat_id,
              settings: staffBot.notification_settings || {},
            });
          }
        }
      }
    } else {
      recipients.push({
        chat_id: storeBot.chat_id,
        settings: storeBot.notification_settings || {},
      });

      const staffBotsResult = await apiClient
        .from('telegram_bots')
        .select('*')
        .eq('store_id', storeId)
        .eq('is_active', true)
        .eq('is_store_bot', false)
        .execute();

      // Игнорируем ошибки 401 для staffBots
      if (!staffBotsResult.error || !staffBotsResult.error.message?.includes('401')) {
        const staffBots = staffBotsResult.data;
        if (staffBots) {
          staffBots.forEach((bot) => {
            recipients.push({
              chat_id: bot.chat_id,
              settings: bot.notification_settings || {},
            });
          });
        }
      }

      const { data: staffProfiles, error: staffProfilesError } = await apiClient
        .from('profiles')
        .select('telegram_chat_id, telegram_notifications_enabled, full_name, role, notify_new_order, notify_order_status_change, notify_payment_received, notify_low_stock')
        .eq('store_id', storeId)
        .in('role', ['owner', 'manager', 'staff', 'seller', 'picker'])
        .eq('telegram_notifications_enabled', true)
        .not('telegram_chat_id', 'is', null)
        .execute();

      // Игнорируем ошибки 401 для staffProfiles
      if (staffProfilesError) {
        const errorMessage = staffProfilesError.message || '';
        if (!errorMessage.includes('401') && !errorMessage.includes('Unauthorized')) {
          console.error('❌ Error fetching staff profiles:', staffProfilesError);
        }
      }

      if (staffProfiles) {
        staffProfiles.forEach((profile) => {

          const settings: Record<string, boolean> = {
            order_status_change: profile.notify_order_status_change ?? true,
            new_order: profile.notify_new_order ?? true,
            payment_received: profile.notify_payment_received ?? true,
            low_stock: profile.notify_low_stock ?? true,
          };

          if (profile.role === 'picker' && eventType === 'order_status_change' && newStatus !== 'picking') {
            settings.order_status_change = false;
          }

          recipients.push({
            chat_id: profile.telegram_chat_id!,
            settings,
          });
        });
      }
    }

    if (recipients.length === 0) {
      return;
    }

    const notificationPromises = recipients.map(async (recipient) => {
      // Отправляем, если тип уведомления не выключен явно (undefined или true = отправлять)
      if (recipient.settings[eventType] === false) {
        return;
      }

      try {
        const botToken = recipient.bot_token || storeBot.bot_token;

        const response = await fetch(
          `${import.meta.env.VITE_API_URL || ''}/api/functions/send-telegram-notification`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              bot_token: botToken,
              chat_id: recipient.chat_id,
              message,
            }),
          }
        );

        let result;
        try {
          result = await response.json();
        } catch (e) {
          console.error(`❌ Failed to parse response for ${recipient.chat_id}:`, e);
          result = { error: 'Failed to parse response' };
        }

        if (!response.ok) {
          console.error(`❌ Failed to send notification to ${recipient.chat_id}:`, {
            status: response.status,
            statusText: response.statusText,
            result
          });
        } else {
        }
      } catch (error) {
        console.error(`❌ Error sending notification to ${recipient.chat_id}:`, error);
      }
    });

    await Promise.allSettled(notificationPromises);
  } catch (error) {
    console.error('❌ Error in sendTelegramNotification:', error);
  }
}

export function formatOrderNotification(
  orderNumber: string,
  customerName: string,
  totalAmount: number,
  items: Array<{ name: string; quantity: number }>,
  currencyCode: CurrencyCode = 'KZT'
) {
  const itemsList = items.map(item => `• ${item.name} - ${item.quantity} шт`).join('\n');

  return `🛍 <b>Новый заказ ${orderNumber}</b>

👤 Клиент: ${customerName}
💰 Сумма: ${formatCurrency(totalAmount, currencyCode)}

📦 Товары:
${itemsList}`;
}

export function formatOrderStatusNotification(
  orderNumber: string,
  status: string,
  customerName?: string,
  customerPhone?: string,
  deliveryMethod?: string,
  deliveryInfo?: string
) {
  const statusLabels: Record<string, string> = {
    new: '🆕 Новый',
    awaiting_payment: '⏳ Ожидает оплату',
    in_debt: '💳 В долг',
    in_progress: '⚙️ В работе',
    picking: '📦 Сборка',
    completed: '✅ Готово',
    delivered: '✅ Доставлено',
    cancelled: '❌ Отменён',
  };

  const statusLabel = statusLabels[status] || status;
  let customerInfo = '';
  if (customerName) {
    customerInfo = `\n👤 Клиент: ${customerName}`;
    if (customerPhone) {
      customerInfo += `\n📞 Телефон: ${customerPhone}`;
    }
  }

  let message = `📋 <b>Изменение статуса заказа</b>\n\n🔢 Заказ: ${orderNumber}${customerInfo}\n📊 Новый статус: ${statusLabel}`;

  if (status === 'completed' && deliveryMethod === 'cargo' && deliveryInfo) {
    message += `\n\n🚚 <b>Информация о грузоперевозке:</b>\n${deliveryInfo}`;
  }

  return message;
}

export function formatPaymentNotification(
  orderNumber: string,
  amount: number,
  paymentType: string,
  customerName?: string,
  customerPhone?: string,
  currencyCode: CurrencyCode = 'KZT'
) {
  const paymentLabels: Record<string, string> = {
    kaspi: 'Kaspi',
    cash: 'Наличные',
    transfer: 'Перевод',
  };

  let customerInfo = '';
  if (customerName) {
    customerInfo = `\n👤 Клиент: ${customerName}`;
    if (customerPhone) {
      customerInfo += `\n📞 Телефон: ${customerPhone}`;
    }
  }

  return `💰 <b>Получена оплата</b>\n\n🔢 Заказ: ${orderNumber}${customerInfo}\n💳 Способ: ${paymentLabels[paymentType] || paymentType}\n💵 Сумма: ${formatCurrency(amount, currencyCode)}`;
}

export function formatLowStockNotification(productName: string, sku: string, currentStock: number, minStock: number) {
  return `⚠️ <b>Низкий остаток товара</b>

📦 Товар: ${productName}
🔖 Артикул: ${sku}
📊 Остаток: ${currentStock} шт (мин: ${minStock} шт)`;
}

export function formatOutOfStockNotification(productName: string, sku: string) {
  return `🚫 <b>Товар закончился</b>

📦 Товар: ${productName}
🔖 Артикул: ${sku}
📊 Остаток: 0 шт`;
}

/** Отправка уведомления о низком остатке / товар закончился через бэкенд (работает для seller). */
export async function sendStockNotification(
  eventType: 'low_stock' | 'out_of_stock',
  productName: string,
  sku: string,
  currentStock: number,
  minStock: number
) {
  const session = localStorage.getItem('session');
  const token = session ? (JSON.parse(session) as { access_token?: string })?.access_token : '';
  const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/functions/send-stock-notification`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ event_type: eventType, product_name: productName, sku, current_stock: currentStock, min_stock: minStock }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Failed to send stock notification');
}

export function formatOrderUpdatedNotification(
  orderNumber: string,
  invoiceUrl?: string,
  customerName?: string,
  changes?: string[]
) {
  let message = `✏️ <b>Заказ изменен</b>\n\n🔢 Заказ: ${orderNumber}`;
  
  if (customerName) {
    message += `\n👤 Клиент: ${customerName}`;
  }
  
  if (changes && changes.length > 0) {
    message += `\n\n📝 Изменения:\n${changes.map(change => `• ${change}`).join('\n')}`;
  }
  
  if (invoiceUrl) {
    message += `\n\n📄 <a href="${invoiceUrl}">Посмотреть накладную</a>`;
  }
  
  return message;
}
