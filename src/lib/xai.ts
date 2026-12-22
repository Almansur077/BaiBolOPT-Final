interface XAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface XAIRequest {
  messages: XAIMessage[];
  model: string;
  stream: boolean;
  temperature: number;
}

interface XAIResponse {
  choices: {
    message: {
      role: string;
      content: string;
    };
  }[];
}

export async function callXAI(
  apiKey: string,
  messages: XAIMessage[],
  temperature: number = 0
): Promise<string> {
  try {
    const requestBody = {
      messages,
      model: 'grok-beta',
      stream: false,
      temperature,
    };

    console.log('Sending request to xAI API:', {
      url: 'https://api.x.ai/v1/chat/completions',
      model: requestBody.model,
      messageCount: messages.length,
      hasApiKey: !!apiKey,
      apiKeyPrefix: apiKey ? apiKey.substring(0, 8) + '...' : 'none'
    });

    const response = await fetch('https://api.x.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('xAI API error response:', {
        status: response.status,
        statusText: response.statusText,
        body: errorText
      });

      // Try to parse error as JSON
      let errorMessage = errorText;
      try {
        const errorJson = JSON.parse(errorText);
        errorMessage = errorJson.error || errorJson.message || errorText;

        // Special handling for credit/permission errors
        if (typeof errorMessage === 'string' &&
            (errorMessage.toLowerCase().includes('credits') ||
             errorMessage.toLowerCase().includes('permission'))) {
          throw new Error('У вашей команды xAI закончились кредиты. Пополните баланс на console.x.ai');
        }
      } catch (e) {
        if (e instanceof Error && (e.message.includes('кредиты') || e.message.includes('credits'))) {
          throw e;
        }
        // Keep original text if not JSON
      }

      throw new Error(`xAI API ошибка (${response.status}): ${errorMessage}`);
    }

    const data: XAIResponse = await response.json();
    console.log('xAI API response received successfully');
    return data.choices[0]?.message?.content || '';
  } catch (error) {
    console.error('Error calling xAI:', error);
    throw error;
  }
}

export async function analyzeOrders(
  apiKey: string,
  ordersData: any[]
): Promise<string> {
  const messages: XAIMessage[] = [
    {
      role: 'system',
      content:
        'Вы - AI-аналитик для B2B платформы. Анализируйте данные о заказах и предоставляйте практические рекомендации на русском языке. Будьте конкретны и структурируйте ответ.',
    },
    {
      role: 'user',
      content: `Проанализируйте следующие данные о заказах и дайте рекомендации:\n\n${JSON.stringify(
        ordersData,
        null,
        2
      )}\n\nПредоставьте:\n1. Краткую сводку по продажам\n2. Анализ наиболее популярных товаров\n3. Рекомендации по оптимизации\n4. Прогноз на следующий период`,
    },
  ];

  return await callXAI(apiKey, messages);
}

export async function analyzeProducts(
  apiKey: string,
  productsData: any[]
): Promise<string> {
  const messages: XAIMessage[] = [
    {
      role: 'system',
      content:
        'Вы - AI-аналитик для управления товарным ассортиментом. Анализируйте данные о товарах и остатках, давайте практические рекомендации на русском языке.',
    },
    {
      role: 'user',
      content: `Проанализируйте товарный ассортимент:\n\n${JSON.stringify(
        productsData,
        null,
        2
      )}\n\nПредоставьте:\n1. Анализ остатков на складе\n2. Товары, требующие докупки\n3. Товары с низкой оборачиваемостью\n4. Рекомендации по ценообразованию`,
    },
  ];

  return await callXAI(apiKey, messages);
}

export async function analyzeCustomers(
  apiKey: string,
  ordersData: any[]
): Promise<string> {
  const messages: XAIMessage[] = [
    {
      role: 'system',
      content:
        'Вы - AI-аналитик для работы с клиентской базой. Анализируйте покупательское поведение и давайте рекомендации на русском языке.',
    },
    {
      role: 'user',
      content: `Проанализируйте данные о клиентах на основе их заказов:\n\n${JSON.stringify(
        ordersData,
        null,
        2
      )}\n\nПредоставьте:\n1. Сегментацию клиентов\n2. Выявление лояльных клиентов\n3. Клиенты с риском оттока\n4. Рекомендации по работе с клиентами`,
    },
  ];

  return await callXAI(apiKey, messages);
}
