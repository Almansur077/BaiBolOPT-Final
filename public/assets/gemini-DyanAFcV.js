async function P(t){return new Promise(s=>setTimeout(s,t))}async function g(t,s,e=0,n=3,r="gemini-3-flash-preview",a=800){var l,o,f,m,h;try{const y=[];let p="";for(const i of s)i.role==="system"?p=i.content:y.push({role:i.role==="assistant"?"model":"user",parts:[{text:i.content}]});const $={contents:y,generationConfig:{temperature:e,maxOutputTokens:a}};p&&($.system_instruction={parts:[{text:p}]}),console.log("Sending request to Gemini API:",{model:r,messageCount:y.length,hasApiKey:!!t});const c=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${r}:generateContent?key=${t}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify($)});if(!c.ok){const i=await c.text();if(console.error("Gemini API error response:",{status:c.status,statusText:c.statusText,body:i}),c.status===429&&n>0)return console.log(`Rate limit hit, retrying in 2 seconds... (${n} retries left)`),await P(2e3),g(t,s,e,n-1,r,a);let d=i;try{const u=JSON.parse(i),w=((l=u.error)==null?void 0:l.message)||"";if(d=w||i,c.status===429||((o=u.error)==null?void 0:o.status)==="RESOURCE_EXHAUSTED"){const I=/quota|limit|20|per day/i.test(w);throw new Error(I?"Исчерпан дневной лимит запросов к Gemini API (бесплатный план: 20 запросов/день). Попробуйте завтра или подключите биллинг: https://ai.google.dev/gemini-api/docs/rate-limits":`Превышен лимит Gemini API. ${w||"Подождите минуту и попробуйте снова."} Подробнее: https://ai.dev/rate-limit`)}}catch(u){if(u instanceof Error&&(u.message.includes("Исчерпан")||u.message.includes("Превышен")))throw u;console.error("Failed to parse error response")}throw new Error(`Gemini API ошибка (${c.status}): ${d}`)}const A=await c.json();return console.log("Gemini API response received successfully"),(((h=(m=(f=A.candidates[0])==null?void 0:f.content)==null?void 0:m.parts[0])==null?void 0:h.text)||"").replace(/^\s*\(.*?\)\s*-?\s*/,"").trim()}catch(y){throw console.error("Error calling Gemini:",y),y}}async function U(t,s,e="₸",n="gemini-2.0-flash-lite"){const r=[{role:"system",content:`Вы - AI-аналитик для B2B платформы. Анализируйте данные о продажах и выручке. Давайте конкретные цифры и практичные рекомендации. КРИТИЧЕСКИ ВАЖНО: Используйте ТОЛЬКО валюту ${e} во всех расчетах и ответах. НИКОГДА не используйте рубли, доллары, евро или другие валюты. ЗАПРЕЩЕНО упоминать маржинальность, себестоимость, прибыль и маржу - эти данные НЕ учитываются в системе. Фокусируйтесь на выручке, количестве заказов, популярности товаров. Максимум 1000 символов.`},{role:"user",content:`Проанализируйте продажи и дайте ключевые инсайты:

${JSON.stringify(s)}

Обязательно укажите:
1. Общая выручка и количество заказов
2. Средний чек и динамика продаж
3. Топ-3 самых продаваемых товара по выручке
4. Статусы заказов и их распределение
5. 2-3 конкретные рекомендации по увеличению продаж и выручки`}];return await g(t,r,0,3,n)}async function C(t,s,e="₸",n="gemini-2.0-flash-lite"){const r=[{role:"system",content:`Вы - AI-аналитик для управления товарами. Анализируйте остатки, стоимость товаров и ассортимент. Давайте практичные рекомендации. КРИТИЧЕСКИ ВАЖНО: Используйте ТОЛЬКО валюту ${e} во всех расчетах и ответах. НИКОГДА не используйте рубли, доллары, евро или другие валюты. ЗАПРЕЩЕНО упоминать маржинальность, себестоимость, прибыль и маржу - эти данные НЕ учитываются в системе. Фокусируйтесь на остатках, ценах, популярности. Максимум 1000 символов.`},{role:"user",content:`Проанализируйте ассортимент и дайте ключевые инсайты:

${JSON.stringify(s)}

Обязательно укажите:
1. Общая стоимость товарных остатков на складе
2. Средняя цена товаров и распределение по ценовым категориям
3. Самые дорогие и самые дешевые товары
4. Категории с наибольшей стоимостью остатков
5. Товары с низким остатком, которые нужно докупить
6. 2-3 рекомендации по оптимизации ассортимента и увеличению продаж`}];return await g(t,r,0,3,n)}async function L(t,s,e="₸",n="gemini-2.0-flash-lite"){const r=[{role:"system",content:`Вы - AI-аналитик по работе с клиентами. Анализируйте покупательское поведение и сегменты клиентов. Давайте практичные рекомендации. КРИТИЧЕСКИ ВАЖНО: Используйте ТОЛЬКО валюту ${e} во всех расчетах и ответах. НИКОГДА не используйте рубли, доллары, евро или другие валюты. ЗАПРЕЩЕНО упоминать маржинальность, себестоимость, прибыль и маржу - эти данные НЕ учитываются в системе. Фокусируйтесь на выручке, частоте покупок, среднем чеке, лояльности. Максимум 1000 символов.`},{role:"user",content:`Проанализируйте клиентскую базу и дайте ключевые инсайты:

${JSON.stringify(s)}

Обязательно укажите:
1. Общее количество клиентов и новые клиенты за месяц
2. Средний чек и общая выручка на клиента (LTV)
3. Топ-3 клиента по выручке
4. Распределение по сегментам (VIP, постоянные, разовые)
5. Процент повторных покупок и частота заказов
6. 2-3 рекомендации по удержанию клиентов и увеличению выручки`}];return await g(t,r,0,3,n)}async function R(t,s,e,n="₸",r="gemini-2.0-flash-lite"){const a=[{role:"system",content:`Вы - AI-аналитик для B2B платформы. Отвечайте на вопросы пользователя на основе данных о магазине. Давайте конкретные цифры и практичные рекомендации. КРИТИЧЕСКИ ВАЖНО: Используйте ТОЛЬКО валюту ${n} во всех расчетах и ответах. НИКОГДА не используйте рубли, доллары, евро или другие валюты. ЗАПРЕЩЕНО упоминать маржинальность, себестоимость, прибыль и маржу - эти данные НЕ учитываются в системе. Фокусируйтесь на выручке, продажах, клиентах, остатках. Максимум 1500 символов.`},{role:"user",content:`Вопрос: ${s}

Данные магазина:
${JSON.stringify(e)}

Дайте подробный ответ с конкретными цифрами и рекомендациями.`}];return await g(t,a,0,3,r)}async function S(t,s,e,n,r="gemini-2.0-flash-lite"){const a=[`Название: "${s}"`,e?`Бренд: ${e}`:null,n?`Категория: ${n}`:null].filter(Boolean),o=[{role:"system",content:`Роль: Ты профессиональный B2B-копирайтер. Твоя цель — написать краткое, емкое описание товара для оптового каталога.

Инструкции:
1. Опиши потребительские свойства и выгоду товара, опираясь на его название и категорию.
2. Используй 1-3 тематических эмодзи, которые подходят товару по смыслу. Ставь их органично: в начале для привлечения внимания или в конце для акцента.
3. Разрешено делать логические выводы о назначении товара, но ЗАПРЕЩЕНО придумывать технические характеристики, если их нет во входящих данных.
4. Тон: деловой, но энергичный.
5. Объем: строго до 250 символов (включая пробелы и эмодзи).
6. Форматирование: выведи только текст описания. Не используй markdown (символы * или #).`},{role:"user",content:`Вводные данные:
${a.join(`
`)}`}];return await g(t,o,.4,3,r,600)}async function x(t){var s;try{const e=await fetch(t,{method:"HEAD",mode:"cors",cache:"no-cache"});return e.ok&&(((s=e.headers.get("content-type"))==null?void 0:s.startsWith("image/"))??!1)}catch(e){return console.error("Error checking image URL:",e),!1}}async function v(t,s,e,n,r){const a=[{role:"system",content:'Вы - помощник для поиска изображений товаров. Ваша задача - найти публично доступный URL изображения товара на основе его названия, категории, бренда и описания. Отвечайте ТОЛЬКО URL-адресом изображения, без дополнительного текста, объяснений или форматирования. URL должен быть прямой ссылкой на изображение (заканчиваться на .jpg, .jpeg, .png, .webp и т.д.) или быть ссылкой на изображение с популярных бесплатных стоковых фото (unsplash.com, pexels.com, pixabay.com и т.д.). Если не можете найти подходящее изображение, ответьте только словом "НЕТ" без кавычек.'},{role:"user",content:`Найди URL изображения для товара:
Название: "${s}"
${e?`Категория: "${e}"`:""}
${r?`Бренд: "${r}"`:""}
${n?`Описание: "${n}"`:""}

Верни ТОЛЬКО URL изображения без дополнительного текста.`}];try{const o=(await g(t,a,.1,3,"gemini-3-flash-preview")).trim();if(!o||o==="НЕТ"||o.toLowerCase()==="нет")return null;const f=o.match(/https?:\/\/[^\s]+/);if(!f)return null;const m=f[0];try{new URL(m)}catch{return null}return await x(m)?m:null}catch(l){throw console.error("Error generating product image:",l),l}}export{v as a,R as b,L as c,C as d,U as e,S as g};
