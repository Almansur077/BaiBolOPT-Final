import{E as O}from"./excel-vendor-DpBvULHp.js";import{f as d,b as $,g as S}from"./localization-Dv39_Ihx.js";import{d as U}from"./constants-CxDzNlEM.js";function M(n,t){const o=new Date().toLocaleDateString("ru-RU"),e=n.items.map((s,r)=>`
      <tr>
        <td style="border: 1px solid #ddd; padding: 12px; text-align: center;">
          <input type="checkbox" style="width: 24px; height: 24px; cursor: pointer;" />
        </td>
        <td style="border: 1px solid #ddd; padding: 12px; text-align: center;">${r+1}</td>
        <td style="border: 1px solid #ddd; padding: 12px;">
          <strong>${s.product_name}</strong><br/>
          <span style="color: #666; font-size: 13px;">Артикул: ${s.product_sku}</span>
        </td>
        <td style="border: 1px solid #ddd; padding: 12px; text-align: center; font-size: 20px; font-weight: bold;">
          ${s.quantity}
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
        <div class="company-name">${t.name}</div>
        <div style="color: #6b7280;">Чек-лист сборщика</div>
      </div>

      <div style="text-align: center; margin-bottom: 30px;">
        <h1 style="font-size: 28px; color: #111827; margin: 0;">Заказ №${n.order_number}</h1>
        <div style="color: #6b7280; margin-top: 8px;">Дата формирования: ${o}</div>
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
          ${e}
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
  `}function L(n,t){const a=URL.createObjectURL(n),o=document.createElement("a");o.href=a,o.download=`${t}.xlsx`,document.body.appendChild(o),o.click(),document.body.removeChild(o),URL.revokeObjectURL(a)}function R(n,t){const a=Math.max(t.length,...n.map(o=>String(o[t]??"").length));return Math.min(a+2,50)}async function x(n,t){const a=new O.Workbook;if(Array.isArray(n)){if(n.length===0)return;const o=a.addWorksheet("Data",{properties:{defaultColWidth:15}}),e=Object.keys(n[0]);o.columns=e.map(r=>({header:r,key:r,width:R(n,r)})),o.addRows(n);const s=await a.xlsx.writeBuffer();L(new Blob([s]),t)}else if(n.Sheets){for(const[e,s]of Object.entries(n.Sheets)){if(s.length===0)continue;const r=e.slice(0,31),l=a.addWorksheet(r,{properties:{defaultColWidth:15}}),g=Object.keys(s[0]);l.columns=g.map(p=>({header:p,key:p,width:R(s,p)})),l.addRows(s)}const o=await a.xlsx.writeBuffer();L(new Blob([o]),t)}}async function P(n){const t=n.map(a=>({"Номер заказа":a.order_number,Клиент:a.customer_name,Телефон:a.customer_phone,Статус:a.status,Сумма:Math.round(a.total_amount),Оплачено:Math.round(a.paid_amount),Долг:Math.round(a.debt_amount),Дата:new Date(a.created_at).toLocaleString("ru-RU")}));await x(t,`orders-${new Date().toISOString().split("T")[0]}`)}async function j(n){const{order:t,items:a,payments:o=[],history:e=[],store:s,customPaymentMethods:r=[]}=n,l=s.currency||"KZT",g=[{Поле:"Номер заказа",Значение:t.order_number},{Поле:"Дата создания",Значение:new Date(t.created_at).toLocaleString("ru-RU")},{Поле:"Статус",Значение:$(t.status)},{Поле:"Клиент",Значение:t.customer_name},{Поле:"Телефон",Значение:t.customer_phone},{Поле:"Город",Значение:t.delivery_city||t.customer_city||""},{Поле:"Адрес доставки",Значение:t.delivery_address||""},{Поле:"Способ доставки",Значение:t.delivery_method?U[t.delivery_method]||t.delivery_method:""},{Поле:"Информация о доставке",Значение:t.delivery_info||""},{Поле:"Способ оплаты",Значение:S(t.payment_method||"",r)},{Поле:"Комментарий по оплате",Значение:t.payment_comment||""},{Поле:"Сумма заказа",Значение:d(t.total_amount,l)},{Поле:"Оплачено",Значение:d(t.paid_amount,l)},{Поле:"Долг",Значение:d(t.debt_amount,l)},{Поле:"Примечания",Значение:t.notes||""}],p=a.map((i,m)=>({"№":m+1,Артикул:i.product_sku,Наименование:i.product_name,Вариант:i.variant_name||"","Цена (ед.)":d(i.price,l),Количество:i.quantity,Сумма:d(i.subtotal,l),"Комментарий сборщика":i.picker_comment||"",Собран:i.is_picked?"Да":"Нет"})),b=o.map(i=>({Дата:new Date(i.created_at).toLocaleString("ru-RU"),Сумма:d(i.amount,l),"Способ оплаты":S(i.payment_method,r,i.custom_payment_method_id),Комментарий:i.notes||""})),u=e.map(i=>{var m;return{Дата:new Date(i.created_at).toLocaleString("ru-RU"),Статус:$(i.status),Комментарий:i.comment||"",Изменил:((m=i.changed_by_profile)==null?void 0:m.full_name)||""}});await x({Sheets:{Заказ:g,Товары:p,Оплаты:b,"История статусов":u}},`order-${t.order_number}-${new Date().toISOString().split("T")[0]}`)}async function I(n,t="KZT"){const a=[];let o=1;n.forEach(e=>{var m,f,_,y,v,w;const s=(f=(m=e.category)==null?void 0:m.parent)!=null&&f.name?e.category.parent.name:((_=e.category)==null?void 0:_.name)||"",r=(v=(y=e.category)==null?void 0:y.parent)!=null&&v.name?e.category.name:"",l=((w=e.brand)==null?void 0:w.name)||"",g=e.has_variants&&e.variants&&e.variants.length>0,p=o,b=e.price*(1-(e.discount_percent||0)/100),u=()=>{const c=e.package_type||"unit";return c==="unit"?"Поштучно":c==="package"?`Упак: ${e.package_quantity||1} шт`:c==="line"?`Линия: ${(e.package_quantity||1)*(e.line_quantity||1)} шт`:c==="box"?`Короб: ${(e.package_quantity||1)*(e.line_quantity||1)*(e.box_quantity||1)} шт`:""},h=()=>e.badge==="hit"?"ХИТ":e.badge==="new"?"НОВИНКА":e.badge==="sale"?"АКЦИЯ":"",i=()=>e.social_media_type==="instagram"?"Instagram":e.social_media_type==="youtube"?"YouTube":"";a.push({"№":p,Артикул:e.sku,Наименование:e.name,Описание:e.description||"",Категория:s,Подкатегория:r,Бренд:l,Цена:d(e.price,t),"Скидка %":e.discount_percent||"","Финал. цена":d(b,t),Остаток:e.stock_quantity,"Мин. заказ":e.min_quantity||1,Упаковка:u(),Бейдж:h(),"Instagram URL":e.instagram_url||"","Тип соцсети":i(),Активен:e.is_active?"Да":"Нет"}),o++,g&&e.variants.forEach((c,T)=>{const k=e.price+c.price_adjustment,D=k*(1-(e.discount_percent||0)/100);a.push({"№":`${p}.${T+1}`,Артикул:c.sku,Наименование:`${e.name} - ${c.name}`,Описание:"",Категория:s,Подкатегория:r,Бренд:l,Цена:d(k,t),"Скидка %":e.discount_percent||"","Финал. цена":d(D,t),Остаток:c.stock_quantity,"Мин. заказ":"",Упаковка:"",Бейдж:"","Instagram URL":"","Тип соцсети":"",Активен:""})})}),await x(a,`products-${new Date().toISOString().split("T")[0]}`)}export{P as a,j as b,x as c,I as e,M as g};
