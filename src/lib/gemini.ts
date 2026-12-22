interface GeminiMessage {
  role: 'user' | 'model';
  parts: { text: string }[];
}

interface GeminiRequest {
  contents: GeminiMessage[];
  generationConfig?: {
    temperature?: number;
    maxOutputTokens?: number;
  };
  /** API ожидает snake_case: system_instruction */
  system_instruction?: {
    parts: { text: string }[];
  };
}

interface GeminiResponse {
  candidates: {
    content: {
      parts: {
        text: string;
      }[];
    };
  }[];
}

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function callGemini(
  apiKey: string,
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
  temperature: number = 0,
  retries: number = 3,
  model: string = 'gemini-3-flash-preview',
  maxOutputTokens: number = 800
): Promise<string> {
  try {
    const geminiMessages: GeminiMessage[] = [];
    let systemInstruction = '';

    for (const msg of messages) {
      if (msg.role === 'system') {
        systemInstruction = msg.content;
      } else {
        geminiMessages.push({
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.content }],
        });
      }
    }

    const requestBody: GeminiRequest = {
      contents: geminiMessages,
      generationConfig: {
        temperature,
        maxOutputTokens,
      },
    };
    if (systemInstruction) {
      requestBody.system_instruction = {
        parts: [{ text: systemInstruction }],
      };
    }

    console.log('Sending request to Gemini API:', {
      model: model,
      messageCount: geminiMessages.length,
      hasApiKey: !!apiKey,
    });

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Gemini API error response:', {
        status: response.status,
        statusText: response.statusText,
        body: errorText,
      });

      if (response.status === 429 && retries > 0) {
        console.log(`Rate limit hit, retrying in 2 seconds... (${retries} retries left)`);
        await sleep(2000);
        return callGemini(apiKey, messages, temperature, retries - 1, model, maxOutputTokens);
      }

      let errorMessage = errorText;
      try {
        const errorJson = JSON.parse(errorText);
        const apiMessage = errorJson.error?.message || '';
        errorMessage = apiMessage || errorText;
        if (response.status === 429 || errorJson.error?.status === 'RESOURCE_EXHAUSTED') {
          const isDailyQuota = /quota|limit|20|per day/i.test(apiMessage);
          throw new Error(
            isDailyQuota
              ? 'Исчерпан дневной лимит запросов к Gemini API (бесплатный план: 20 запросов/день). Попробуйте завтра или подключите биллинг: https://ai.google.dev/gemini-api/docs/rate-limits'
              : `Превышен лимит Gemini API. ${apiMessage || 'Подождите минуту и попробуйте снова.'} Подробнее: https://ai.dev/rate-limit`
          );
        }
      } catch (e) {
        if (e instanceof Error && (e.message.includes('Исчерпан') || e.message.includes('Превышен'))) throw e;
        console.error('Failed to parse error response');
      }

      throw new Error(`Gemini API ошибка (${response.status}): ${errorMessage}`);
    }

    const data: GeminiResponse = await response.json();
    console.log('Gemini API response received successfully');
    const resultText = data.candidates[0]?.content?.parts[0]?.text || '';
    return resultText.replace(/^\s*\(.*?\)\s*-?\s*/, '').trim();
  } catch (error) {
    console.error('Error calling Gemini:', error);
    throw error;
  }
}

export async function analyzeOrders(
  apiKey: string,
  analytics: any,
  currency: string = '₸',
  model: string = 'gemini-2.0-flash-lite'
): Promise<string> {
  const messages = [
    {
      role: 'system' as const,
      content:
        `Вы - AI-аналитик для B2B платформы. Анализируйте данные о продажах и выручке. Давайте конкретные цифры и практичные рекомендации. КРИТИЧЕСКИ ВАЖНО: Используйте ТОЛЬКО валюту ${currency} во всех расчетах и ответах. НИКОГДА не используйте рубли, евро или другие валюты. ЗАПРЕЩЕНО упоминать маржинальность, себестоимость, прибыль и маржу - если не указана себестоимость товара. Фокусируйтесь на выручке, количестве заказов, популярности товаров. Максимум 1000 символов.`,
    },
    {
      role: 'user' as const,
      content: `Проанализируйте продажи и дайте ключевые инсайты:

${JSON.stringify(analytics)}`,
    },
  ];

  return await callGemini(apiKey, messages, 0, 3, model);
}

export async function analyzeProducts(
  apiKey: string,
  analytics: any,
  currency: string = '₸',
  model: string = 'gemini-2.0-flash-lite'
): Promise<string> {
  const messages = [
    {
      role: 'system' as const,
      content:
        `Вы - AI-аналитик для управления товарами. Анализируйте остатки, стоимость товаров и ассортимент. Давайте практичные рекомендации. КРИТИЧЕСКИ ВАЖНО: Используйте ТОЛЬКО валюту ${currency} во всех расчетах и ответах. НИКОГДА не используйте рубли, доллары, евро или другие валюты. ЗАПРЕЩЕНО упоминать маржинальность, себестоимость, прибыль и маржу - эти данные НЕ учитываются в системе. Фокусируйтесь на остатках, ценах, популярности. Максимум 1000 символов.`,
    },
    {
      role: 'user' as const,
      content: `Проанализируйте ассортимент и дайте ключевые инсайты:

${JSON.stringify(analytics)}`,
    },
  ];

  return await callGemini(apiKey, messages, 0, 3, model);
}

export async function analyzeCustomers(
  apiKey: string,
  analytics: any,
  currency: string = '₸',
  model: string = 'gemini-2.0-flash-lite'
): Promise<string> {
  const messages = [
    {
      role: 'system' as const,
      content:
        `Вы - AI-аналитик по работе с клиентами. Анализируйте покупательское поведение и сегменты клиентов. Давайте практичные рекомендации. КРИТИЧЕСКИ ВАЖНО: Используйте ТОЛЬКО валюту ${currency} во всех расчетах и ответах. НИКОГДА не используйте рубли, доллары, евро или другие валюты. ЗАПРЕЩЕНО упоминать маржинальность, себестоимость, прибыль и маржу - эти данные НЕ учитываются в системе. Фокусируйтесь на выручке, частоте покупок, среднем чеке, лояльности. Максимум 1000 символов.`,
    },
    {
      role: 'user' as const,
      content: `Проанализируйте клиентскую базу и дайте ключевые инсайты:

${JSON.stringify(analytics)}`,
    },
  ];

  return await callGemini(apiKey, messages, 0, 3, model);
}

export async function analyzeCustomQuery(
  apiKey: string,
  query: string,
  analytics: any,
  currency: string = '₸',
  model: string = 'gemini-2.0-flash-lite'
): Promise<string> {
  const messages = [
    {
      role: 'system' as const,
      content:
        `Вы - AI-аналитик для B2B платформы. Отвечайте на вопросы пользователя на основе данных о магазине. Давайте конкретные цифры и практичные рекомендации. КРИТИЧЕСКИ ВАЖНО: Используйте ТОЛЬКО валюту ${currency} во всех расчетах и ответах. НИКОГДА не используйте рубли, доллары, евро или другие валюты. ЗАПРЕЩЕНО упоминать маржинальность, себестоимость, прибыль и маржу - эти данные НЕ учитываются в системе. Фокусируйтесь на выручке, продажах, клиентах, остатках. Максимум 1500 символов.`,
    },
    {
      role: 'user' as const,
      content: `Вопрос: ${query}

Данные магазина:
${JSON.stringify(analytics)}

Дайте подробный ответ с конкретными цифрами и рекомендациями.`,
    },
  ];

  return await callGemini(apiKey, messages, 0, 3, model);
}

export async function generateProductDescription(
  apiKey: string,
  productName: string,
  brandName?: string,
  categoryName?: string,
  model: string = 'gemini-2.0-flash-lite'
): Promise<string> {
  const inputLines = [`Название: "${productName}"`, brandName ? `Бренд: ${brandName}` : null, categoryName ? `Категория: ${categoryName}` : null].filter(Boolean);
  const systemContent = `Роль: Ты профессиональный B2B-копирайтер. Твоя цель — написать краткое, емкое описание товара для оптового каталога.

Инструкции:
1. Опиши потребительские свойства и выгоду товара, опираясь на его название и категорию.
2. Используй 1-3 тематических эмодзи, которые подходят товару по смыслу. Ставь их органично: в начале для привлечения внимания или в конце для акцента.
3. Разрешено делать логические выводы о назначении товара, но ЗАПРЕЩЕНО придумывать технические характеристики, если их нет во входящих данных.
4. Тон: деловой, но энергичный.
5. Объем: строго до 250 символов (включая пробелы и эмодзи).
6. Форматирование: выведи только текст описания. Не используй markdown (символы * или #).`;

  const messages = [
    { role: 'system' as const, content: systemContent },
    { role: 'user' as const, content: `Вводные данные:\n${inputLines.join('\n')}` },
  ];

  return await callGemini(apiKey, messages, 0.4, 3, model, 600);
}

/**
 * Проверяет доступность URL изображения
 * @param url URL изображения для проверки
 * @returns true если изображение доступно, false в противном случае
 */
export async function checkImageUrl(url: string): Promise<boolean> {
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      mode: 'cors',
      cache: 'no-cache',
    });
    return response.ok && (response.headers.get('content-type')?.startsWith('image/') ?? false);
  } catch (error) {
    console.error('Error checking image URL:', error);
    return false;
  }
}

/**
 * Генерирует URL изображения товара через AI на основе названия, категории, описания и бренда
 * @param apiKey API ключ Gemini
 * @param productName Название товара
 * @param categoryName Название категории (опционально)
 * @param description Описание товара (опционально)
 * @param brandName Название бренда (опционально)
 * @returns URL изображения или null если не удалось найти
 */
export async function generateProductImage(
  apiKey: string,
  productName: string,
  categoryName?: string,
  description?: string,
  brandName?: string
): Promise<string | null> {
  const messages = [
    {
      role: 'system' as const,
      content:
        'Вы - помощник для поиска изображений товаров. Ваша задача - найти публично доступный URL изображения товара на основе его названия, категории, бренда и описания. Отвечайте ТОЛЬКО URL-адресом изображения, без дополнительного текста, объяснений или форматирования. URL должен быть прямой ссылкой на изображение (заканчиваться на .jpg, .jpeg, .png, .webp и т.д.) или быть ссылкой на изображение с популярных бесплатных стоковых фото (unsplash.com, pexels.com, pixabay.com и т.д.). Если не можете найти подходящее изображение, ответьте только словом "НЕТ" без кавычек.',
    },
    {
      role: 'user' as const,
      content: `Найди URL изображения для товара:
Название: "${productName}"
${categoryName ? `Категория: "${categoryName}"` : ''}
${brandName ? `Бренд: "${brandName}"` : ''}
${description ? `Описание: "${description}"` : ''}

Верни ТОЛЬКО URL изображения без дополнительного текста.`,
    },
  ];

  try {
    const response = await callGemini(apiKey, messages, 0.1, 3, 'gemini-3-flash-preview');
    const url = response.trim();

    // Проверяем, что ответ не пустой и не "НЕТ"
    if (!url || url === 'НЕТ' || url.toLowerCase() === 'нет') {
      return null;
    }

    // Извлекаем URL из ответа, если он содержит дополнительный текст
    const urlMatch = url.match(/https?:\/\/[^\s]+/);
    if (!urlMatch) {
      return null;
    }

    const imageUrl = urlMatch[0];

    // Проверяем, что это валидный URL
    try {
      new URL(imageUrl);
    } catch {
      return null;
    }

    // Проверяем доступность изображения
    const isAvailable = await checkImageUrl(imageUrl);
    if (!isAvailable) {
      return null;
    }

    return imageUrl;
  } catch (error) {
    console.error('Error generating product image:', error);
    throw error;
  }
}


/**
 * Генерирует продающую картинку для карточки товара через Gemini API с поддержкой генерации изображений
 * Использует модель gemini-2.5-flash-image специально для генерации изображений
 * @param apiKey API ключ Gemini
 * @param currentImageUrl URL текущего основного изображения товара
 * @param productName Название товара
 * @param categoryName Название категории (опционально)
 * @param description Описание товара (опционально)
 * @param retries Количество повторных попыток при ошибках
 * @returns Data URL сгенерированного изображения или null если не удалось сгенерировать
 */
async function generateImageWithNanoBanana(
  apiKey: string,
  currentImageUrl: string,
  productName: string,
  categoryName?: string,
  description?: string,
  retries: number = 3
): Promise<string | null> {
  try {
    // Используем Gemini API с моделью gemini-2.5-flash-image для генерации изображений
    // Согласно документации: https://ai.google.dev/gemini-api/docs/image-generation
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${apiKey}`;
    
    // Загружаем изображение по URL и конвертируем в base64 для отправки в запросе
    let imageBase64: string | null = null;
    let imageMimeType: string = 'image/jpeg';
    
    try {
      const imageResponse = await fetch(currentImageUrl);
      if (imageResponse.ok) {
        const blob = await imageResponse.blob();
        imageMimeType = blob.type || 'image/jpeg';
        
        // Конвертируем blob в base64
        imageBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const base64 = reader.result as string;
            // Убираем префикс data:image/...;base64,
            const base64Data = base64.split(',')[1];
            resolve(base64Data);
          };
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      }
    } catch (error) {
      console.warn('Не удалось загрузить изображение для отправки в API:', error);
    }
    
    // Формируем промпт
    let promptText = `Generate a professional, selling product image for an e-commerce marketplace card. `;
    promptText += `Create an improved, professional product photo based on the provided image. `;
    promptText += `Product name: "${productName}". `;
    if (categoryName) {
      promptText += `Category: "${categoryName}". `;
    }
    if (description) {
      promptText += `Description: "${description}". `;
    }
    promptText += `The image should be high quality, professional studio lighting, white or neutral background, product shown attractively as in marketplace catalogs.`;
    
    // Формируем parts для запроса
    const parts: any[] = [];
    
    // Если удалось загрузить изображение, добавляем его в parts
    if (imageBase64) {
      parts.push({
        inlineData: {
          mimeType: imageMimeType,
          data: imageBase64,
        },
      });
    }
    
    // Добавляем текстовый промпт
    parts.push({
      text: promptText,
    });
    
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: parts,
        }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 8192,
          // Для gemini-2.5-flash-image не нужно указывать responseModalities
          // Модель автоматически генерирует изображения
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Gemini API error (image generation):', errorText);
      
      if (response.status === 401 || response.status === 403) {
        throw new Error('Неверный API ключ Gemini. Проверьте настройки.');
      }
      
      // Обработка ошибки 429 (превышена квота) с повторными попытками
      if (response.status === 429 && retries > 0) {
        let retryDelay = 3000; // По умолчанию 3 секунды
        
        try {
          const errorData = JSON.parse(errorText);
          // Пытаемся извлечь retryDelay из ответа API
          if (errorData.error?.details) {
            for (const detail of errorData.error.details) {
              if (detail['@type'] === 'type.googleapis.com/google.rpc.RetryInfo' && detail.retryDelay) {
                // retryDelay может быть в формате "2s" или в секундах
                const delayStr = detail.retryDelay.toString();
                if (delayStr.endsWith('s')) {
                  retryDelay = parseFloat(delayStr) * 1000;
                } else {
                  retryDelay = parseFloat(delayStr) * 1000;
                }
                break;
              }
            }
          }
        } catch (e) {
          // Если не удалось распарсить, используем значение по умолчанию
        }
        
        // Добавляем небольшую задержку сверх рекомендованной
        retryDelay = Math.max(retryDelay, 3000);
        
        console.log(`Превышена квота API, повторная попытка через ${retryDelay / 1000} секунд... (осталось попыток: ${retries})`);
        await sleep(retryDelay);
        return generateImageWithNanoBanana(apiKey, currentImageUrl, productName, categoryName, description, retries - 1);
      }
      
      if (response.status === 429) {
        throw new Error('Превышена квота Gemini API. Пожалуйста, подождите и попробуйте позже. Для бесплатного плана есть ограничения на количество запросов.');
      }
      
      // Обработка ошибки 503 (модель перегружена) с повторными попытками
      if (response.status === 503 && retries > 0) {
        console.log(`Модель перегружена, повторная попытка через 3 секунды... (осталось попыток: ${retries})`);
        await sleep(3000);
        return generateImageWithNanoBanana(apiKey, currentImageUrl, productName, categoryName, description, retries - 1);
      }
      
      if (response.status === 503) {
        throw new Error('Модель Gemini перегружена. Пожалуйста, попробуйте позже.');
      }
      
      return null;
    }

    const data = await response.json();
    
    // Проверяем finishReason - если NO_IMAGE, значит модель не смогла сгенерировать изображение
    if (data.candidates && data.candidates[0]) {
      const candidate = data.candidates[0];
      
      if (candidate.finishReason === 'NO_IMAGE') {
        console.error('Gemini API: модель не смогла сгенерировать изображение (NO_IMAGE)');
        throw new Error('Модель не смогла сгенерировать изображение. Попробуйте изменить описание товара или использовать другое основное изображение.');
      }
      
      // Проверяем, есть ли content и parts
      if (candidate.content && candidate.content.parts && Array.isArray(candidate.content.parts)) {
        const parts = candidate.content.parts;
        
        for (const part of parts) {
          // Если изображение в base64
          if (part.inlineData && part.inlineData.data) {
            return `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`;
          }
          // Если изображение по URL
          if (part.url) {
            const imageResponse = await fetch(part.url);
            if (imageResponse.ok) {
              const blob = await imageResponse.blob();
              return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => resolve(reader.result as string);
                reader.onerror = reject;
                reader.readAsDataURL(blob);
              });
            }
          }
        }
      }
    }

    console.error('Gemini API: изображение не найдено в ответе', data);
    return null;
  } catch (error) {
    console.error('Error generating image with Gemini:', error);
    throw error;
  }
}

/**
 * Генерирует продающую картинку для карточки товара через AI на основе основного изображения, названия, категории и описания
 * @param apiKey API ключ Gemini
 * @param currentImageUrl URL текущего основного изображения товара
 * @param productName Название товара
 * @param categoryName Название категории (опционально)
 * @param description Описание товара (опционально)
 * @returns URL продающего изображения или null если не удалось сгенерировать
 */
export async function generateSellingProductImage(
  apiKey: string,
  currentImageUrl: string,
  productName: string,
  categoryName?: string,
  description?: string
): Promise<string | null> {
  try {
    // Генерируем изображение через Gemini API с response_modalities=["IMAGE"]
    // В промпте отправляем URL основного изображения
    const imageDataUrl = await generateImageWithNanoBanana(
      apiKey,
      currentImageUrl,
      productName,
      categoryName,
      description
    );
    
    if (!imageDataUrl) {
      return null;
    }

    // Загружаем сгенерированное изображение на сервер и получаем URL
    // Конвертируем data URL в blob
    const response = await fetch(imageDataUrl);
    const blob = await response.blob();
    const file = new File([blob], `product-${Date.now()}.png`, { type: 'image/png' });
    
    // Используем функцию загрузки из upload.ts
    const { uploadImage } = await import('./upload');
    const uploadedUrl = await uploadImage(file);
    
    return uploadedUrl;
  } catch (error) {
    console.error('Error generating selling product image:', error);
    throw error;
  }
}
