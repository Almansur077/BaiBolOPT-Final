import{u as d,w as y}from"./excel-vendor-CZI9LcU-.js";import{f as c}from"./localization-Dv39_Ihx.js";function L(e,a){const o=new Date().toLocaleDateString("ru-RU"),t=e.items.map((i,r)=>`
      <tr>
        <td style="border: 1px solid #ddd; padding: 12px; text-align: center;">
          <input type="checkbox" style="width: 24px; height: 24px; cursor: pointer;" />
        </td>
        <td style="border: 1px solid #ddd; padding: 12px; text-align: center;">${r+1}</td>
        <td style="border: 1px solid #ddd; padding: 12px;">
          <strong>${i.product_name}</strong><br/>
          <span style="color: #666; font-size: 13px;">Артикул: ${i.product_sku}</span>
        </td>
        <td style="border: 1px solid #ddd; padding: 12px; text-align: center; font-size: 20px; font-weight: bold;">
          ${i.quantity}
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
      <title>Чек-лист сборщика - Заказ ${e.order_number}</title>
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
        <div class="company-name">${a.name}</div>
        <div style="color: #6b7280;">Чек-лист сборщика</div>
      </div>

      <div style="text-align: center; margin-bottom: 30px;">
        <h1 style="font-size: 28px; color: #111827; margin: 0;">Заказ №${e.order_number}</h1>
        <div style="color: #6b7280; margin-top: 8px;">Дата формирования: ${o}</div>
      </div>

      <div class="order-info">
        <div class="info-item">
          <span class="info-label">КЛИЕНТ</span>
          <span class="info-value">${e.customer_name}</span>
        </div>
        <div class="info-item">
          <span class="info-label">ТЕЛЕФОН</span>
          <span class="info-value">${e.customer_phone}</span>
        </div>
        ${e.delivery_address?`
        <div class="info-item" style="grid-column: span 2;">
          <span class="info-label">АДРЕС ДОСТАВКИ</span>
          <span class="info-value">${e.delivery_address}</span>
        </div>
        `:""}
        ${e.notes?`
        <div class="info-item" style="grid-column: span 2;">
          <span class="info-label">ПРИМЕЧАНИЯ</span>
          <span class="info-value">${e.notes}</span>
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
  `}function v(e,a){if(Array.isArray(e)){if(e.length===0)return;const n=d.json_to_sheet(e),o=d.book_new();d.book_append_sheet(o,n,"Data");const t=Object.keys(e[0]).map(i=>{const r=Math.max(i.length,...e.map(l=>String(l[i]||"").length));return{wch:Math.min(r+2,50)}});n["!cols"]=t,y(o,`${a}.xlsx`)}else if(e.Sheets){const n=d.book_new();Object.entries(e.Sheets).forEach(([o,t])=>{if(t.length===0)return;const i=d.json_to_sheet(t),r=Object.keys(t[0]).map(l=>{const g=Math.max(l.length,...t.map(p=>String(p[l]||"").length));return{wch:Math.min(g+2,50)}});i["!cols"]=r,d.book_append_sheet(n,i,o)}),y(n,`${a}.xlsx`)}}function j(e){const a=e.map(n=>({"Номер заказа":n.order_number,Клиент:n.customer_name,Телефон:n.customer_phone,Статус:n.status,Сумма:Math.round(n.total_amount),Оплачено:Math.round(n.paid_amount),Долг:Math.round(n.debt_amount),Дата:new Date(n.created_at).toLocaleString("ru-RU")}));v(a,`orders-${new Date().toISOString().split("T")[0]}`)}function E(e,a="KZT"){const n=[];let o=1;e.forEach(t=>{var m,x,b,h,f,u;const i=(x=(m=t.category)==null?void 0:m.parent)!=null&&x.name?t.category.parent.name:((b=t.category)==null?void 0:b.name)||"",r=(f=(h=t.category)==null?void 0:h.parent)!=null&&f.name?t.category.name:"",l=((u=t.brand)==null?void 0:u.name)||"",g=t.has_variants&&t.variants&&t.variants.length>0,p=o,w=t.price*(1-(t.discount_percent||0)/100),k=()=>{const s=t.package_type||"unit";return s==="unit"?"Поштучно":s==="package"?`Упак: ${t.package_quantity||1} шт`:s==="line"?`Линия: ${(t.package_quantity||1)*(t.line_quantity||1)} шт`:s==="box"?`Короб: ${(t.package_quantity||1)*(t.line_quantity||1)*(t.box_quantity||1)} шт`:""},$=()=>t.badge==="hit"?"ХИТ":t.badge==="new"?"НОВИНКА":t.badge==="sale"?"АКЦИЯ":"",S=()=>t.social_media_type==="instagram"?"Instagram":t.social_media_type==="youtube"?"YouTube":"";n.push({"№":p,Артикул:t.sku,Наименование:t.name,Описание:t.description||"",Категория:i,Подкатегория:r,Бренд:l,Цена:c(t.price,a),"Скидка %":t.discount_percent||"","Финал. цена":c(w,a),Остаток:t.stock_quantity,"Мин. заказ":t.min_quantity||1,Упаковка:k(),Бейдж:$(),"Instagram URL":t.instagram_url||"","Тип соцсети":S(),Активен:t.is_active?"Да":"Нет"}),o++,g&&t.variants.forEach((s,T)=>{const _=t.price+s.price_adjustment,z=_*(1-(t.discount_percent||0)/100);n.push({"№":`${p}.${T+1}`,Артикул:s.sku,Наименование:`${t.name} - ${s.name}`,Описание:"",Категория:i,Подкатегория:r,Бренд:l,Цена:c(_,a),"Скидка %":t.discount_percent||"","Финал. цена":c(z,a),Остаток:s.stock_quantity,"Мин. заказ":"",Упаковка:"",Бейдж:"","Instagram URL":"","Тип соцсети":"",Активен:""})})}),v(n,`products-${new Date().toISOString().split("T")[0]}`)}export{j as a,v as b,E as e,L as g};
