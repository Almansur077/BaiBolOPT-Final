import { apiClient } from './api-client';
import { Database } from './database.types';
import { formatCurrency, CurrencyCode } from './localization';

type ChannelSettings = Database['public']['Tables']['telegram_channel_settings']['Row'];
type Publication = Database['public']['Tables']['product_publications']['Row'];
type Product = Database['public']['Tables']['products']['Row'];
type ProductVariant = Database['public']['Tables']['product_variants']['Row'];

export interface PublishOptions {
  show_packaging?: boolean;
  show_variants?: boolean;
}

export interface PublishResult {
  success: boolean;
  message_id?: string;
  publication_id?: string;
  channel_url?: string;
  error?: string;
  code?: string;
}

export interface PublicationWithDetails extends Publication {
  product?: Product;
  published_by_profile?: { full_name: string };
}

export async function getChannelSettings(storeId: string): Promise<ChannelSettings | null> {
  const { data, error } = await apiClient
    .from('telegram_channel_settings')
    .select('*')
    .eq('store_id', storeId)
    .eq('is_active', true)
    .maybeSingle()
    .execute();

  if (error) {
    console.error('Error fetching channel settings:', error);
    return null;
  }

  return data;
}

export async function saveChannelSettings(
  storeId: string,
  botToken: string,
  channelId: string,
  channelUsername: string | null,
  templateSettings: Record<string, boolean>
): Promise<{ success: boolean; error?: string }> {
  try {
    const existingSettings = await getChannelSettings(storeId);

    if (existingSettings) {
      const { error } = await apiClient
        .from('telegram_channel_settings')
        .update({
          bot_token: botToken,
          channel_id: channelId,
          channel_username: channelUsername,
          template_settings: templateSettings,
          is_active: true,
        })
        .eq('id', existingSettings.id)
        .execute();

      if (error) throw error;
    } else {
      const { error } = await apiClient
        .from('telegram_channel_settings')
        .insert({
          store_id: storeId,
          bot_token: botToken,
          channel_id: channelId,
          channel_username: channelUsername,
          template_settings: templateSettings,
          is_active: true,
        })
        .execute();

      if (error) throw error;
    }

    return { success: true };
  } catch (error) {
    console.error('Error saving channel settings:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to save settings',
    };
  }
}

export async function testChannelConnection(
  botToken: string,
  channelId: string
): Promise<{ success: boolean; error?: string; channelInfo?: any }> {
  try {
    const testUrl = `https://api.telegram.org/bot${botToken}/sendChatAction`;

    const response = await fetch(testUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: channelId,
        action: 'typing'
      }),
    });

    const data = await response.json();

    if (!response.ok || !data.ok) {
      let errorMessage = data.description || 'Failed to connect to channel';

      if (errorMessage.includes('chat not found')) {
        errorMessage = 'Канал не найден. Проверьте Channel ID и убедитесь, что бот добавлен в канал.';
      } else if (errorMessage.includes('bot is not a member')) {
        errorMessage = 'Бот не является участником канала. Добавьте бота в канал как администратора.';
      } else if (errorMessage.includes('Unauthorized')) {
        errorMessage = 'Неверный Bot Token. Проверьте токен бота.';
      }

      return {
        success: false,
        error: errorMessage,
      };
    }

    const chatResponse = await fetch(
      `https://api.telegram.org/bot${botToken}/getChat`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: channelId }),
      }
    );

    const chatData = await chatResponse.json();

    return {
      success: true,
      channelInfo: chatData.ok ? chatData.result : null
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Ошибка подключения к Telegram',
    };
  }
}

export async function publishProductToChannel(
  storeId: string,
  productId: string,
  options?: PublishOptions
): Promise<PublishResult> {
  try {
    const sessionData = localStorage.getItem('session');
    if (!sessionData) {
      return { success: false, error: 'Not authenticated' };
    }

    const session = JSON.parse(sessionData);

    const response = await fetch(
      `${import.meta.env.VITE_API_URL || ''}/api/functions/publish-product-to-telegram`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          store_id: storeId,
          product_id: productId,
          options,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      return {
        success: false,
        error: result.error || 'Failed to publish product',
        code: result.code,
      };
    }

    return result;
  } catch (error) {
    console.error('Error publishing product:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
    };
  }
}

export async function getPublicationHistory(
  storeId: string,
  limit: number = 50
): Promise<PublicationWithDetails[]> {
  try {
    // Fetch publications
    const { data: publications, error: pubError } = await apiClient
      .from('product_publications')
      .select('*')
      .eq('store_id', storeId)
      .order('created_at', { ascending: false })
      .limit(limit)
      .execute();

    if (pubError || !publications) {
      console.error('Error fetching publications:', pubError);
      return [];
    }

    if (publications.length === 0) {
      return [];
    }

    // Get unique product IDs
    const productIds = [...new Set(publications.map(p => p.product_id))];

    // Fetch products
    const { data: products, error: prodError } = await apiClient
      .from('products')
      .select('*')
      .in('id', productIds)
      .execute();

    if (prodError) {
      console.error('Error fetching products:', prodError);
    }

    // Get unique user IDs
    const userIds = [...new Set(publications.map(p => p.published_by).filter(Boolean))];

    // Fetch profiles
    const { data: profiles, error: profileError } = await apiClient
      .from('profiles')
      .select('*')
      .in('id', userIds)
      .execute();

    if (profileError) {
      console.error('Error fetching profiles:', profileError);
    }

    // Create lookup maps
    const productMap = new Map(products?.map(p => [p.id, p]) || []);
    const profileMap = new Map(profiles?.map(p => [p.id, p]) || []);

    // Combine data
    return publications.map(pub => ({
      ...pub,
      product: productMap.get(pub.product_id),
      published_by_profile: pub.published_by ? profileMap.get(pub.published_by) : undefined
    })) as PublicationWithDetails[];
  } catch (error) {
    console.error('Error fetching publication history:', error);
    return [];
  }
}

export async function getProductPublications(productId: string): Promise<Publication[]> {
  const { data, error } = await apiClient
    .from('product_publications')
    .select('*')
    .eq('product_id', productId)
    .order('created_at', { ascending: false })
    .execute();

  if (error) {
    console.error('Error fetching product publications:', error);
    return [];
  }

  return data || [];
}

export async function getUpdatedProductsSincePublication(
  storeId: string
): Promise<Product[]> {
  const { data: publications, error: pubError } = await apiClient
    .from('product_publications')
    .select('*')
    .eq('store_id', storeId)
    .execute();

  if (pubError || !publications) {
    console.error('Error fetching publications:', pubError);
    return [];
  }

  const productUpdates = new Map<string, string>();
  publications.forEach((pub) => {
    const existing = productUpdates.get(pub.product_id);
    if (!existing || pub.product_updated_at > existing) {
      productUpdates.set(pub.product_id, pub.product_updated_at);
    }
  });

  const { data: products, error: prodError } = await apiClient
    .from('products')
    .select('*')
    .eq('store_id', storeId)
    .eq('is_active', true)
    .execute();

  if (prodError || !products) {
    console.error('Error fetching products:', prodError);
    return [];
  }

  return products.filter((product) => {
    const lastPublished = productUpdates.get(product.id);
    return lastPublished && product.updated_at > lastPublished;
  });
}

export function formatProductMessage(
  product: Product,
  variants: ProductVariant[],
  options: {
    showPackaging?: boolean;
    showVariants?: boolean;
    showMinQuantity?: boolean;
    showStock?: boolean;
    showDescription?: boolean;
    includeLink?: boolean;
    currencyCode?: CurrencyCode;
    brandName?: string | null;
  }
): string {
  const curr = options.currencyCode || 'KZT';
  const baseUrl = 'https://baibol-opt.kz';
  const productLink = `${baseUrl}/?product=${product.id}`;

  let message = `📦 ${product.name}\n\n`;
  if (options.brandName) {
    message += `🏷 Бренд: ${options.brandName}\n\n`;
  }

  const isSoldInPackages = product.is_sold_in_packages;
  const packagingType = product.package_type;
  const boxQty = product.box_quantity ?? 0;
  const lineQty = product.line_quantity ?? 0;

  if (isSoldInPackages && packagingType === 'box' && boxQty > 0) {
    message += `Цена: ${formatCurrency(Number(product.price), curr)}\n`;

    if (options.showStock && product.stock_quantity !== null) {
      const boxes = Math.floor(product.stock_quantity / boxQty);
      const remainingItems = product.stock_quantity % boxQty;
      message += `📊 Доступно: ${product.stock_quantity} шт`;
      if (boxes > 0) {
        message += ` (${boxes} коробок`;
        if (remainingItems > 0) {
          message += ` + ${remainingItems} шт`;
        }
        message += `)`;
      }
      message += `\n`;
    }

    message += `📦 Минимальный заказ: ${boxQty} шт\n`;
  } else if (isSoldInPackages && packagingType === 'line' && lineQty > 0) {
    message += `Цена: ${formatCurrency(Number(product.price), curr)}\n`;

    if (options.showStock && product.stock_quantity !== null) {
      const lines = Math.floor(product.stock_quantity / lineQty);
      const remainingItems = product.stock_quantity % lineQty;
      message += `📊 Доступно: ${product.stock_quantity} шт`;
      if (lines > 0) {
        message += ` (${lines} линий`;
        if (remainingItems > 0) {
          message += ` + ${remainingItems} шт`;
        }
        message += `)`;
      }
      message += `\n`;
    }

    message += `📦 Минимальный заказ: ${lineQty} шт\n`;
  } else {
    message += `Цена: ${formatCurrency(Number(product.price), curr)}\n`;

    if (options.showStock && product.stock_quantity !== null) {
      message += `📊 Доступно: ${product.stock_quantity} шт\n`;
    }

    if (options.showMinQuantity && product.min_quantity) {
      message += `📊 Минимальный заказ: ${product.min_quantity} шт\n`;
    }

    // Показывать упаковку только если товар реально продаётся упаковками
    if (options.showPackaging && isSoldInPackages && (boxQty > 0 || lineQty > 0)) {
      message += `\n📦 Упаковка:\n`;
      if (boxQty > 0) {
        message += `• Коробка: ${boxQty} шт\n`;
      }
      if (lineQty > 0) {
        message += `• Линия: ${lineQty} шт\n`;
      }
    }
  }

  if (options.showDescription !== false && product.description && product.description.trim()) {
    let desc = product.description.trim();
    const maxDescLen = 600;
    if (desc.length > maxDescLen) {
      desc = desc.slice(0, maxDescLen) + '…';
    }
    message += `\n📝 Описание:\n${desc}\n`;
  }

  if (options.showVariants && variants && variants.length > 0) {
    message += `\n🎨 Варианты:\n`;
    for (const variant of variants) {
      const variantPrice = Number(product.price) + Number(variant.price_adjustment || 0);
      const adjustment = variant.price_adjustment
        ? ` (${variant.price_adjustment > 0 ? '+' : ''}${formatCurrency(Number(variant.price_adjustment), curr)})`
        : '';
      message += `• ${variant.name} - ${formatCurrency(variantPrice, curr)}${adjustment}\n`;
    }
  }

  if (options.includeLink) {
    message += `\n🔗 Заказать на сайте: ${productLink}`;
  }

  return message;
}
