import{u as g,w as S}from"./excel-vendor-CZI9LcU-.js";import{f as d,b as T,g as L}from"./localization-Dv39_Ihx.js";import{d as z}from"./constants-CxDzNlEM.js";function R(n,e){const r=new Date().toLocaleDateString("ru-RU"),t=n.items.map((o,l)=>`
      <tr>
        <td style="border: 1px solid #ddd; padding: 12px; text-align: center;">
          <input type="checkbox" style="width: 24px; height: 24px; cursor: pointer;" />
        </td>
        <td style="border: 1px solid #ddd; padding: 12px; text-align: center;">${l+1}</td>
        <td style="border: 1px solid #ddd; padding: 12px;">
          <strong>${o.product_name}</strong><br/>
          <span style="color: #666; font-size: 13px;">Артикул: ${o.product_sku}</span>
        </td>
        <td style="border: 1px solid #ddd; padding: 12px; text-align: center; font-size: 20px; font-weight: bold;">
          ${o.quantity}
        </td>
        <td style="border: 1px solid #ddd; padding: 12px; background-color: #f9fafb;">
          <div style="min-height: 60px;"></div>
        </td>
      </tr>
    `).join("");return`
    <!DOCTYPE html>
    <html lang="ru">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Чек-лист сборщика - Заказ ${n.order_number}</title>
      <style>
        @media print {
          body { margin: 0; padding: 15px; }
          .no-print { display: none; }
        }
        body {
          font-family: Arial, sans-serif;
          max-width: 1000px;
          margin: 20px auto;
          padding: 20px;
          color: #333;
        }
        .header {
          border-bottom: 3px solid #2563eb;
          padding-bottom: 20px;
          margin-bottom: 30px;
        }
        .company-name {
          font-size: 24px;
          font-weight: bold;
          color: #2563eb;
          margin-bottom: 10px;
        }
        .order-info {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 15px;
          margin: 20px 0;
          padding: 20px;
          background-color: #f9fafb;
          border-radius: 8px;
        }
        .info-item {
          display: flex;
          flex-direction: column;
        }
        .info-label {
          font-size: 12px;
          color: #6b7280;
          font-weight: 600;
          margin-bottom: 4px;
        }
        .info-value {
          font-size: 16px;
          color: #111827;
          font-weight: 500;
        }
        h2 {
          font-size: 20px;
          font-weight: bold;
          margin: 30px 0 15px 0;
          color: #111827;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin: 20px 0;
        }
        th {
          background-color: #2563eb;
          color: white;
          padding: 12px;
          text-align: left;
          border: 1px solid #ddd;
          font-weight: 600;
        }
        .signature-section {
          margin-top: 50px;
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 40px;
        }
        .signature-box {
          padding: 20px;
          border: 2px solid #e5e7eb;
          border-radius: 8px;
        }
        .signature-label {
          font-weight: 600;
          color: #6b7280;
          margin-bottom: 15px;
        }
        .signature-line {
          border-bottom: 2px solid #111827;
          padding-top: 40px;
          margin-bottom: 8px;
        }
        .signature-caption {
          font-size: 12px;
          color: #6b7280;
          text-align: center;
        }
      </style>
    </head>
    <body>
      <div class="header">
        <div class="company-name">${e.name}</div>
        <div style="color: #6b7280;">Чек-лист сборщика</div>
      </div>

      <div style="text-align: center; margin-bottom: 30px;">
        <h1 style="font-size: 28px; color: #111827; margin: 0;">Заказ №${n.order_number}</h1>
        <div style="color: #6b7280; margin-top: 8px;">Дата формирования: ${r}</div>
      </div>

      <div class="order-info">
        <div class="info-item">
          <span class="info-label">КЛИЕНТ</span>
          <span class="info-value">${n.customer_name}</span>
        </div>
        <div class="info-item">
          <span class="info-label">ТЕЛЕФОН</span>
          <span class="info-value">${n.customer_phone}</span>
        </div>
        ${n.delivery_address?`
        <div class="info-item" style="grid-column: span 2;">
          <span class="info-label">АДРЕС ДОСТАВКИ</span>
          <span class="info-value">${n.delivery_address}</span>
        </div>
        `:""}
        ${n.notes?`
        <div class="info-item" style="grid-column: span 2;">
          <span class="info-label">ПРИМЕЧАНИЯ</span>
          <span class="info-value">${n.notes}</span>
        </div>
        `:""}
      </div>

      <h2>Список товаров для сборки</h2>

      <table>
        <thead>
          <tr>
            <th style="text-align: center; width: 60px;">✓</th>
            <th style="text-align: center; width: 60px;">№</th>
            <th>Наименование товара</th>
            <th style="text-align: center; width: 100px;">Количество</th>
            <th style="width: 200px;">Комментарий</th>
          </tr>
        </thead>
        <tbody>
          ${t}
        </tbody>
      </table>

      <div style="margin-top: 30px; padding: 15px; background-color: #fef3c7; border-left: 4px solid #f59e0b; border-radius: 4px;">
        <strong style="color: #92400e;">Важно:</strong>
        <ul style="margin: 10px 0; padding-left: 20px; color: #78350f;">
          <li>Отметьте галочкой собранные позиции</li>
          <li>Укажите комментарии при замене или отсутствии товара</li>
          <li>Проверьте упаковку перед отправкой</li>
        </ul>
      </div>

      <div class="signature-section">
        <div class="signature-box">
          <div class="signature-label">Сборщик</div>
          <div class="signature-line"></div>
          <div class="signature-caption">ФИО и подпись</div>
          <div style="margin-top: 15px; color: #6b7280; font-size: 12px;">
            Дата: _______________
          </div>
        </div>
        <div class="signature-box">
          <div class="signature-label">Проверил</div>
          <div class="signature-line"></div>
          <div class="signature-caption">ФИО и подпись</div>
          <div style="margin-top: 15px; color: #6b7280; font-size: 12px;">
            Дата: _______________
          </div>
        </div>
      </div>

      <button
        onclick="window.print()"
        class="no-print"
        style="position: fixed; bottom: 20px; right: 20px; background-color: #2563eb; color: white; padding: 12px 24px; border: none; border-radius: 8px; font-size: 16px; cursor: pointer; box-shadow: 0 4px 6px rgba(0,0,0,0.1); font-weight: 600;"
      >
        Печать
      </button>
    </body>
    </html>
  `}function h(n,e){if(Array.isArray(n)){if(n.length===0)return;const a=g.json_to_sheet(n),r=g.book_new();g.book_append_sheet(r,a,"Data");const t=Object.keys(n[0]).map(o=>{const l=Math.max(o.length,...n.map(s=>String(s[o]||"").length));return{wch:Math.min(l+2,50)}});a["!cols"]=t,S(r,`${e}.xlsx`)}else if(n.Sheets){const a=g.book_new();Object.entries(n.Sheets).forEach(([r,t])=>{if(t.length===0)return;const o=g.json_to_sheet(t),l=Object.keys(t[0]).map(s=>{const b=Math.max(s.length,...t.map(m=>String(m[s]||"").length));return{wch:Math.min(b+2,50)}});o["!cols"]=l,g.book_append_sheet(a,o,r)}),S(a,`${e}.xlsx`)}}function E(n){const e=n.map(a=>({"Номер заказа":a.order_number,Клиент:a.customer_name,Телефон:a.customer_phone,Статус:a.status,Сумма:Math.round(a.total_amount),Оплачено:Math.round(a.paid_amount),Долг:Math.round(a.debt_amount),Дата:new Date(a.created_at).toLocaleString("ru-RU")}));h(e,`orders-${new Date().toISOString().split("T")[0]}`)}function U(n){const{order:e,items:a,payments:r=[],history:t=[],store:o,customPaymentMethods:l=[]}=n,s=o.currency||"KZT",b=[{Поле:"Номер заказа",Значение:e.order_number},{Поле:"Дата создания",Значение:new Date(e.created_at).toLocaleString("ru-RU")},{Поле:"Статус",Значение:T(e.status)},{Поле:"Клиент",Значение:e.customer_name},{Поле:"Телефон",Значение:e.customer_phone},{Поле:"Город",Значение:e.delivery_city||e.customer_city||""},{Поле:"Адрес доставки",Значение:e.delivery_address||""},{Поле:"Способ доставки",Значение:e.delivery_method?z[e.delivery_method]||e.delivery_method:""},{Поле:"Информация о доставке",Значение:e.delivery_info||""},{Поле:"Способ оплаты",Значение:L(e.payment_method||"",l)},{Поле:"Комментарий по оплате",Значение:e.payment_comment||""},{Поле:"Сумма заказа",Значение:d(e.total_amount,s)},{Поле:"Оплачено",Значение:d(e.paid_amount,s)},{Поле:"Долг",Значение:d(e.debt_amount,s)},{Поле:"Примечания",Значение:e.notes||""}],m=a.map((i,p)=>({"№":p+1,Артикул:i.product_sku,Наименование:i.product_name,Вариант:i.variant_name||"","Цена (ед.)":d(i.price,s),Количество:i.quantity,Сумма:d(i.subtotal,s),"Комментарий сборщика":i.picker_comment||"",Собран:i.is_picked?"Да":"Нет"})),x=r.map(i=>({Дата:new Date(i.created_at).toLocaleString("ru-RU"),Сумма:d(i.amount,s),"Способ оплаты":L(i.payment_method,l,i.custom_payment_method_id),Комментарий:i.notes||""})),_=t.map(i=>{var p;return{Дата:new Date(i.created_at).toLocaleString("ru-RU"),Статус:T(i.status),Комментарий:i.comment||"",Изменил:((p=i.changed_by_profile)==null?void 0:p.full_name)||""}});h({Sheets:{Заказ:b,Товары:m,Оплаты:x,"История статусов":_}},`order-${e.order_number}-${new Date().toISOString().split("T")[0]}`)}function j(n,e="KZT"){const a=[];let r=1;n.forEach(t=>{var p,f,y,v,w,k;const o=(f=(p=t.category)==null?void 0:p.parent)!=null&&f.name?t.category.parent.name:((y=t.category)==null?void 0:y.name)||"",l=(w=(v=t.category)==null?void 0:v.parent)!=null&&w.name?t.category.name:"",s=((k=t.brand)==null?void 0:k.name)||"",b=t.has_variants&&t.variants&&t.variants.length>0,m=r,x=t.price*(1-(t.discount_percent||0)/100),_=()=>{const c=t.package_type||"unit";return c==="unit"?"Поштучно":c==="package"?`Упак: ${t.package_quantity||1} шт`:c==="line"?`Линия: ${(t.package_quantity||1)*(t.line_quantity||1)} шт`:c==="box"?`Короб: ${(t.package_quantity||1)*(t.line_quantity||1)*(t.box_quantity||1)} шт`:""},u=()=>t.badge==="hit"?"ХИТ":t.badge==="new"?"НОВИНКА":t.badge==="sale"?"АКЦИЯ":"",i=()=>t.social_media_type==="instagram"?"Instagram":t.social_media_type==="youtube"?"YouTube":"";a.push({"№":m,Артикул:t.sku,Наименование:t.name,Описание:t.description||"",Категория:o,Подкатегория:l,Бренд:s,Цена:d(t.price,e),"Скидка %":t.discount_percent||"","Финал. цена":d(x,e),Остаток:t.stock_quantity,"Мин. заказ":t.min_quantity||1,Упаковка:_(),Бейдж:u(),"Instagram URL":t.instagram_url||"","Тип соцсети":i(),Активен:t.is_active?"Да":"Нет"}),r++,b&&t.variants.forEach((c,M)=>{const $=t.price+c.price_adjustment,q=$*(1-(t.discount_percent||0)/100);a.push({"№":`${m}.${M+1}`,Артикул:c.sku,Наименование:`${t.name} - ${c.name}`,Описание:"",Категория:o,Подкатегория:l,Бренд:s,Цена:d($,e),"Скидка %":t.discount_percent||"","Финал. цена":d(q,e),Остаток:c.stock_quantity,"Мин. заказ":"",Упаковка:"",Бейдж:"","Instagram URL":"","Тип соцсети":"",Активен:""})})}),h(a,`products-${new Date().toISOString().split("T")[0]}`)}export{E as a,U as b,h as c,j as e,R as g};
