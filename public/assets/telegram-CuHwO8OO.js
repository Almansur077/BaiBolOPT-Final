import{b as h}from"./index-BBYjLcQS.js";import{f as p}from"./localization-Dv39_Ihx.js";async function w({storeId:a,eventType:r,message:n,userId:o,newStatus:i}){var c,l,_;try{const f=await h.from("telegram_bots").select("*").eq("store_id",a).eq("is_store_bot",!0).eq("is_active",!0).maybeSingle().execute();if(f.error){const s=f.error.message||"";if(s.includes("401")||s.includes("Unauthorized"))return;console.error("❌ Error fetching store bot:",f.error);return}const u=f.data;if(!u)return;const m=[];if(o){const s=await h.from("profiles").select("role").eq("id",o).maybeSingle().execute();if(s.error){const e=s.error.message||"";if(e.includes("401")||e.includes("Unauthorized"))return}const d=s.data;if(!d)return;if(d.role==="customer"){const e=await h.from("customer_chat_ids").select("*").eq("store_id",a).eq("user_id",o).eq("is_active",!0).maybeSingle().execute();if(!e.error||!((c=e.error.message)!=null&&c.includes("401"))){const t=e.data;t&&m.push({chat_id:t.chat_id,settings:t.notification_settings||{}})}}else{const e=await h.from("telegram_bots").select("*").eq("user_id",o).eq("is_active",!0).maybeSingle().execute();if(!e.error||!((l=e.error.message)!=null&&l.includes("401"))){const t=e.data;t&&m.push({chat_id:t.chat_id,settings:t.notification_settings||{}})}}}else{m.push({chat_id:u.chat_id,settings:u.notification_settings||{}});const s=await h.from("telegram_bots").select("*").eq("store_id",a).eq("is_active",!0).eq("is_store_bot",!1).execute();if(!s.error||!((_=s.error.message)!=null&&_.includes("401"))){const t=s.data;t&&t.forEach(g=>{m.push({chat_id:g.chat_id,settings:g.notification_settings||{}})})}const{data:d,error:e}=await h.from("profiles").select("telegram_chat_id, telegram_notifications_enabled, full_name, role, notify_new_order, notify_order_status_change, notify_payment_received, notify_low_stock").eq("store_id",a).in("role",["owner","manager","staff","seller","picker"]).eq("telegram_notifications_enabled",!0).not("telegram_chat_id","is",null).execute();if(e){const t=e.message||"";!t.includes("401")&&!t.includes("Unauthorized")&&console.error("❌ Error fetching staff profiles:",e)}d&&d.forEach(t=>{const g={order_status_change:t.notify_order_status_change??!0,new_order:t.notify_new_order??!0,payment_received:t.notify_payment_received??!0,low_stock:t.notify_low_stock??!0};t.role==="picker"&&r==="order_status_change"&&i!=="picking"&&(g.order_status_change=!1),m.push({chat_id:t.telegram_chat_id,settings:g})})}if(m.length===0)return;const b=m.map(async s=>{if(s.settings[r]!==!1)try{const d=s.bot_token||u.bot_token,e=await fetch("/api/functions/send-telegram-notification",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({bot_token:d,chat_id:s.chat_id,message:n})});let t;try{t=await e.json()}catch(g){console.error(`❌ Failed to parse response for ${s.chat_id}:`,g),t={error:"Failed to parse response"}}e.ok||console.error(`❌ Failed to send notification to ${s.chat_id}:`,{status:e.status,statusText:e.statusText,result:t})}catch(d){console.error(`❌ Error sending notification to ${s.chat_id}:`,d)}});await Promise.allSettled(b)}catch(f){console.error("❌ Error in sendTelegramNotification:",f)}}function k(a,r,n,o,i="KZT"){const c=o.map(l=>`• ${l.name} - ${l.quantity} шт`).join(`
`);return`🛍 <b>Новый заказ ${a}</b>

👤 Клиент: ${r}
💰 Сумма: ${p(n,i)}

📦 Товары:
${c}`}function q(a,r,n,o,i,c){const _={new:"🆕 Новый",awaiting_payment:"⏳ Ожидает оплату",in_debt:"💳 В долг",in_progress:"⚙️ В работе",picking:"📦 Сборка",completed:"✅ Готово",delivered:"✅ Доставлено",cancelled:"❌ Отменён"}[r]||r;let f="";n&&(f=`
👤 Клиент: ${n}`,o&&(f+=`
📞 Телефон: ${o}`));let u=`📋 <b>Изменение статуса заказа</b>

🔢 Заказ: ${a}${f}
📊 Новый статус: ${_}`;return r==="completed"&&i==="cargo"&&c&&(u+=`

🚚 <b>Информация о грузоперевозке:</b>
${c}`),u}function S(a,r,n,o,i,c="KZT"){const l={kaspi:"Kaspi",cash:"Наличные",transfer:"Перевод"};let _="";return o&&(_=`
👤 Клиент: ${o}`,i&&(_+=`
📞 Телефон: ${i}`)),`💰 <b>Получена оплата</b>

🔢 Заказ: ${a}${_}
💳 Способ: ${l[n]||n}
💵 Сумма: ${p(r,c)}`}async function x(a,r,n,o,i){var f;const c=localStorage.getItem("session"),l=c?(f=JSON.parse(c))==null?void 0:f.access_token:"",_=await fetch("/api/functions/send-stock-notification",{method:"POST",headers:{"Content-Type":"application/json",...l?{Authorization:`Bearer ${l}`}:{}},body:JSON.stringify({event_type:a,product_name:r,sku:n,current_stock:o,min_stock:i})});if(!_.ok)throw new Error((await _.json().catch(()=>({}))).error||"Failed to send stock notification")}function T(a,r,n,o){let i=`✏️ <b>Заказ изменен</b>

🔢 Заказ: ${a}`;return n&&(i+=`
👤 Клиент: ${n}`),o&&o.length>0&&(i+=`

📝 Изменения:
${o.map(c=>`• ${c}`).join(`
`)}`),r&&(i+=`

📄 <a href="${r}">Посмотреть накладную</a>`),i}export{S as a,T as b,q as c,x as d,k as f,w as s};
