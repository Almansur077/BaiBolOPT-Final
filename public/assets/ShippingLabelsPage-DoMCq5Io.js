import{u as q,b as h,j as t}from"./index-DMHXfa0Z.js";import{r}from"./react-vendor-B-RHpPTV.js";import{L as v}from"./Layout-Bl9_Ivf4.js";import{u as Q}from"./useCurrency-DocyE1hJ.js";import{s as j}from"./constants-CxDzNlEM.js";import{a6 as D,g as A,P as F}from"./icons-vendor-D11OEwKd.js";import"./localization-Dv39_Ihx.js";function G(){const{store:a}=q(),N=Q(),[l,w]=r.useState([]),[g,k]=r.useState([]),[_,b]=r.useState(!0),[c,S]=r.useState("picking"),[m,z]=r.useState(""),[p,C]=r.useState(""),[x,$]=r.useState(""),[n,u]=r.useState(new Set);r.useEffect(()=>{const e=setTimeout(()=>{C(m)},500);return()=>clearTimeout(e)},[m]),r.useEffect(()=>{a!=null&&a.id&&P()},[a==null?void 0:a.id]),r.useEffect(()=>{a!=null&&a.id&&f()},[a==null?void 0:a.id,c,p,x]);async function P(){if(a!=null&&a.id)try{const e=await h.from("profiles").select("*").eq("store_id",a.id).in("role",["seller","manager","picker"]).order("full_name",{ascending:!0});e.data&&k(e.data)}catch(e){console.error("Error loading pickers:",e)}}async function f(){if(a!=null&&a.id){b(!0);try{let e=h.from("orders").select("*").eq("store_id",a.id).in("status",["picking","completed"]).order("created_at",{ascending:!1});if(c&&(e=e.eq("status",c)),p){const i=p.trim();e=e.or(`order_number.ilike.*${i}*,customer_name.ilike.*${i}*,customer_phone.ilike.*${i}*`)}x&&(e=e.eq("picker_id",x));const s=await e;s.data&&w(s.data)}catch(e){console.error("Error loading orders:",e)}finally{b(!1)}}}async function E(e,s){try{await h.from("orders").update({picker_id:s}).eq("id",e),f()}catch(i){console.error("Error assigning picker:",i)}}function L(e){const s=new Set(n);s.has(e)?s.delete(e):s.add(e),u(s)}function y(){n.size===l.length?u(new Set):u(new Set(l.map(e=>e.id)))}function T(){const e=l.filter(d=>n.has(d.id));if(e.length===0){alert("Выберите заказы для печати");return}const s=window.open("","_blank");if(!s)return;const i=e.map(d=>O(d)).join('<div style="page-break-after: always;"></div>');s.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <title>Бланки доставки</title>
          <style>
            @page {
              size: A4;
              margin: 0;
            }
            * {
              margin: 0;
              padding: 0;
              box-sizing: border-box;
            }
            body {
              font-family: Arial, sans-serif;
              background: white;
            }
            .label-container {
              width: 210mm;
              height: 297mm;
              padding: 20mm;
              position: relative;
            }
            .label-title {
              font-size: 36px;
              font-weight: bold;
              color: #2563eb;
              text-align: center;
              margin-bottom: 10mm;
              text-transform: uppercase;
            }
            .label-subtitle {
              font-size: 28px;
              color: #1e40af;
              text-align: center;
              margin-bottom: 15mm;
            }
            .label-instruction {
              font-size: 20px;
              color: #374151;
              text-align: center;
              margin-bottom: 20mm;
            }
            .label-section {
              border: 2px solid #000;
              margin-bottom: 15mm;
              padding: 10mm;
            }
            .label-icon {
              width: 50px;
              height: 50px;
              margin-bottom: 10px;
            }
            .label-table {
              width: 100%;
              border-collapse: collapse;
            }
            .label-table td {
              padding: 8px;
              border: 1px solid #000;
              font-size: 16px;
            }
            .label-table td:first-child {
              font-weight: bold;
              width: 30%;
              background: #f3f4f6;
            }
            .label-header {
              font-weight: bold;
              font-size: 18px;
              margin-bottom: 8px;
              display: flex;
              align-items: center;
              gap: 10px;
            }
            @media print {
              body {
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
              }
            }
          </style>
        </head>
        <body>
          ${i}
        </body>
      </html>
    `),s.document.close(),setTimeout(()=>{s.print()},250)}function O(e){const s=a;return`
      <div class="label-container">
        <div class="label-section">
          <div class="label-header">
            <svg class="label-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
              <circle cx="12" cy="10" r="3"></circle>
            </svg>
            Отправитель
          </div>
          <table class="label-table">
            <tr>
              <td>Имя:</td>
              <td>${s.name}</td>
            </tr>
            <tr>
              <td>Тел:</td>
              <td>${s.phone||e.customer_phone||""}</td>
            </tr>
            <tr>
              <td>Адрес:</td>
              <td>${s.address||s.city||""}</td>
            </tr>
          </table>
        </div>

        <div class="label-section">
          <div class="label-header">
            <svg class="label-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
            Получатель
          </div>
          <table class="label-table">
            <tr>
              <td>Имя:</td>
              <td>${e.customer_name}</td>
            </tr>
            <tr>
              <td>Тел:</td>
              <td>${e.customer_phone||""}</td>
            </tr>
            <tr>
              <td>Город:</td>
              <td>${e.delivery_city||""}</td>
            </tr>
          </table>
        </div>

        <div style="margin-top: 15mm; padding: 10mm; background: #f9fafb; border: 2px dashed #9ca3af; border-radius: 8px;">
          <div>
            <div style="font-size: 14px; color: #6b7280; margin-bottom: 4px;">Номер заказа</div>
            <div style="font-size: 24px; font-weight: bold; color: #111827;">#${e.order_number}</div>
          </div>
          ${e.picker?`
            <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #d1d5db;">
              <div style="font-size: 14px; color: #6b7280;">Сборщик: <span style="font-weight: bold; color: #111827;">${e.picker.full_name}</span></div>
            </div>
          `:""}
        </div>
      </div>
    `}return _?t.jsx(v,{children:t.jsx("div",{className:"flex items-center justify-center h-64",children:t.jsx("div",{className:"animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"})})}):t.jsx(v,{children:t.jsxs("div",{className:"space-y-6",children:[t.jsxs("div",{className:"flex flex-col sm:flex-row sm:items-center justify-between gap-4",children:[t.jsxs("div",{children:[t.jsx("h1",{className:"text-2xl sm:text-3xl font-bold text-gray-900",children:"Бланки доставки"}),t.jsx("p",{className:"text-sm sm:text-base text-gray-600 mt-1",children:"Печать бланков для отправки посылок"})]}),t.jsxs("button",{onClick:T,disabled:n.size===0,className:"px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition flex items-center gap-2 justify-center disabled:opacity-50 disabled:cursor-not-allowed",children:[t.jsx(D,{className:"w-5 h-5"}),"Печать выбранных (",n.size,")"]})]}),t.jsxs("div",{className:"grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4",children:[t.jsxs("div",{className:"relative",children:[t.jsx(A,{className:"w-5 h-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"}),t.jsx("input",{type:"text",placeholder:"Поиск по номеру, клиенту...",value:m,onChange:e=>z(e.target.value),className:"w-full pl-10 pr-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"})]}),t.jsxs("select",{value:c,onChange:e=>S(e.target.value),className:"px-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none",children:[t.jsx("option",{value:"",children:"Все статусы"}),t.jsx("option",{value:"picking",children:"Сборка"}),t.jsx("option",{value:"completed",children:"Завершено"})]}),t.jsxs("select",{value:x,onChange:e=>$(e.target.value),className:"px-4 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none",children:[t.jsx("option",{value:"",children:"Все сборщики"}),g.map(e=>t.jsxs("option",{value:e.id,children:[e.full_name," (",e.role,")"]},e.id))]}),t.jsx("button",{onClick:y,className:"px-4 py-2 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition",children:n.size===l.length?"Снять выбор":"Выбрать все"})]}),t.jsx("div",{className:"bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden",children:l.length===0?t.jsxs("div",{className:"text-center py-12",children:[t.jsx(F,{className:"w-16 h-16 text-gray-300 mx-auto mb-4"}),t.jsx("h3",{className:"text-lg font-medium text-gray-900 mb-2",children:"Нет заказов"}),t.jsx("p",{className:"text-gray-600",children:'Заказы в статусе "Сборка" или "Отправлено" появятся здесь'})]}):t.jsx("div",{className:"overflow-x-auto",children:t.jsxs("table",{className:"w-full",children:[t.jsx("thead",{className:"bg-gray-50 border-b border-gray-200",children:t.jsxs("tr",{children:[t.jsx("th",{className:"px-4 py-3 text-left",children:t.jsx("input",{type:"checkbox",checked:n.size===l.length&&l.length>0,onChange:y,className:"rounded border-gray-300 text-blue-600 focus:ring-primary-500"})}),t.jsx("th",{className:"px-4 py-3 text-left text-xs font-semibold text-gray-700",children:"Заказ"}),t.jsx("th",{className:"px-4 py-3 text-left text-xs font-semibold text-gray-700",children:"Клиент"}),t.jsx("th",{className:"px-4 py-3 text-left text-xs font-semibold text-gray-700",children:"Адрес доставки"}),t.jsx("th",{className:"px-4 py-3 text-left text-xs font-semibold text-gray-700",children:"Сборщик"}),t.jsx("th",{className:"px-4 py-3 text-left text-xs font-semibold text-gray-700",children:"Статус"}),t.jsx("th",{className:"px-4 py-3 text-right text-xs font-semibold text-gray-700",children:"Сумма"})]})}),t.jsx("tbody",{className:"divide-y divide-gray-200",children:l.map(e=>{var s,i,d;return t.jsxs("tr",{className:"hover:bg-gray-50",children:[t.jsx("td",{className:"px-4 py-3",children:t.jsx("input",{type:"checkbox",checked:n.has(e.id),onChange:()=>L(e.id),className:"rounded border-gray-300 text-blue-600 focus:ring-primary-500"})}),t.jsxs("td",{className:"px-4 py-3",children:[t.jsxs("div",{className:"text-sm font-medium text-gray-900",children:["#",e.order_number]}),t.jsx("div",{className:"text-xs text-gray-500",children:new Date(e.created_at).toLocaleDateString("ru-RU")})]}),t.jsxs("td",{className:"px-4 py-3",children:[t.jsx("div",{className:"text-sm text-gray-900",children:e.customer_name}),t.jsx("div",{className:"text-xs text-gray-500",children:e.customer_phone})]}),t.jsx("td",{className:"px-4 py-3",children:t.jsx("div",{className:"text-sm text-gray-600 max-w-xs truncate",children:e.delivery_address||"-"})}),t.jsx("td",{className:"px-4 py-3",children:e.picker_id?t.jsx("div",{className:"text-sm text-gray-900",children:(s=e.picker)==null?void 0:s.full_name}):t.jsxs("select",{value:"",onChange:o=>E(e.id,o.target.value),className:"text-xs px-2 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-primary-500 outline-none",children:[t.jsx("option",{value:"",children:"Назначить"}),g.map(o=>t.jsx("option",{value:o.id,children:o.full_name},o.id))]})}),t.jsx("td",{className:"px-4 py-3",children:t.jsx("span",{className:`px-2 py-1 text-xs font-medium rounded-full ${(i=j[e.status])==null?void 0:i.color}`,children:(d=j[e.status])==null?void 0:d.label})}),t.jsx("td",{className:"px-4 py-3 text-right",children:t.jsx("div",{className:"text-sm font-medium text-gray-900",children:N.format(e.total_amount)})})]},e.id)})})]})})})]})})}export{G as default};
