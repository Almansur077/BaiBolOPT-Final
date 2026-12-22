import { useEffect, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import { Database } from '../lib/database.types';

type Store = Database['public']['Tables']['stores']['Row'];

interface QRBannerPrintProps {
  store: Store;
}

export default function QRBannerPrint({ store }: QRBannerPrintProps) {
  const qrContainerRef = useRef<HTMLDivElement>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const catalogUrl = `${window.location.origin}/catalog/${store.id}`;

  useEffect(() => {
    if (qrContainerRef.current) {
      qrContainerRef.current.innerHTML = '';

      const QRCode = (window as any).QRCode;
      if (!QRCode) {
        console.error('QRCode library not loaded');
        return;
      }

      try {
        const qr = new QRCode(qrContainerRef.current, {
          text: catalogUrl,
          width: 800,
          height: 800,
          colorDark: '#000000',
          colorLight: '#ffffff',
          correctLevel: QRCode.CorrectLevel.H
        });

        setTimeout(() => {
          const canvas = qrContainerRef.current?.querySelector('canvas');
          if (canvas) {
            setQrDataUrl(canvas.toDataURL('image/png'));
          }
        }, 100);
      } catch (error) {
        console.error('Error generating QR code:', error);
      }
    }
  }, [catalogUrl]);

  const handlePrint = () => {
    if (!qrDataUrl) {
      alert('QR код еще не сгенерирован. Подождите немного.');
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const logoUrl = store.logo_url || '';
    const primaryColor = store.primary_color || '#3B82F6';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>QR Баннер - ${store.name}</title>
          <style>
            @page {
              size: A3;
              margin: 0;
            }
            * {
              margin: 0;
              padding: 0;
              box-sizing: border-box;
            }
            body {
              font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
              display: flex;
              justify-content: center;
              align-items: center;
              min-height: 100vh;
              background: white;
            }
            .banner {
              width: 297mm;
              height: 420mm;
              display: flex;
              flex-direction: column;
              justify-content: center;
              align-items: center;
              text-align: center;
              padding: 15mm;
              background: white;
              position: relative;
              border: 8px solid ${primaryColor};
              box-shadow: inset 0 0 0 4px white, inset 0 0 0 12px ${primaryColor}40;
            }
            .logo-container {
              margin-bottom: 10mm;
            }
            .logo-image {
              max-width: 200px;
              max-height: 120px;
              object-fit: contain;
              margin-bottom: 12px;
            }
            .store-name {
              font-size: 56px;
              font-weight: bold;
              color: #1a1a1a;
              margin-bottom: 4mm;
              line-height: 1.2;
            }
            .subtitle {
              font-size: 32px;
              color: #666;
              margin-bottom: 12mm;
              font-weight: 500;
            }
            .qr-container {
              background: white;
              padding: 25px;
              border-radius: 20px;
              box-shadow: 0 8px 30px rgba(0,0,0,0.15);
              margin-bottom: 10mm;
              border: 6px solid ${primaryColor};
            }
            .qr-container img {
              display: block;
              width: 800px;
              height: 800px;
            }
            .instruction {
              font-size: 28px;
              color: #333;
              margin-bottom: 6mm;
              font-weight: 600;
            }
            .url {
              font-size: 22px;
              font-weight: 600;
              color: ${primaryColor};
              padding: 12px 24px;
              border-radius: 8px;
              margin-bottom: 8mm;
              letter-spacing: 0.5px;
              background: ${primaryColor}15;
            }
            .contact-info {
              display: flex;
              flex-direction: column;
              gap: 8px;
              font-size: 20px;
              color: #444;
            }
            .contact-item {
              display: flex;
              align-items: center;
              justify-content: center;
              gap: 8px;
            }
            .social-icons {
              display: flex;
              gap: 15px;
              justify-content: center;
              margin-top: 6mm;
            }
            .social-icon {
              width: 45px;
              height: 45px;
              border-radius: 50%;
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 22px;
            }
            .whatsapp { background: #25D366; color: white; }
            .instagram { background: linear-gradient(45deg, #f09433 0%,#e6683c 25%,#dc2743 50%,#cc2366 75%,#bc1888 100%); color: white; }
            .telegram { background: #0088cc; color: white; }
            .tiktok { background: #000000; color: white; }
            @media print {
              body { margin: 0; padding: 0; }
              .banner { page-break-after: always; }
            }
          </style>
        </head>
        <body>
          <div class="banner">
            <div class="logo-container">
              ${logoUrl ? `<img src="${logoUrl}" alt="Logo" class="logo-image" />` : ''}
              <div class="store-name">${store.name}</div>
            </div>
            <div class="subtitle">Скандап, сайттан тапсырыс бер</div>
            <div class="qr-container">
              <img src="${qrDataUrl}" alt="QR Code" />
            </div>
            <div class="instruction">Сканируй и заказывай на сайте</div>
            <div class="url">${window.location.hostname.replace('https://', '').replace('http://', '')}</div>
            <div class="contact-info">
              ${store.phone ? `<div class="contact-item">📞 ${store.phone}</div>` : ''}
              ${store.address ? `<div class="contact-item">📍 ${store.address}</div>` : ''}
            </div>
            ${(store.whatsapp || store.instagram || store.telegram || store.tiktok) ? `
              <div class="social-icons">
                ${store.whatsapp ? '<div class="social-icon whatsapp">W</div>' : ''}
                ${store.instagram ? '<div class="social-icon instagram">I</div>' : ''}
                ${store.telegram ? '<div class="social-icon telegram">T</div>' : ''}
                ${store.tiktok ? '<div class="social-icon tiktok">TT</div>' : ''}
              </div>
            ` : ''}
          </div>
          <script>
            window.onload = function() {
              setTimeout(function() {
                window.print();
              }, 500);
            };
          </script>
        </body>
      </html>
    `);

    printWindow.document.close();
  };

  return (
    <div className="bg-white rounded-xl p-6 border border-gray-200">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center">
            <Printer className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-gray-900">QR баннер для магазина</h3>
            <p className="text-sm text-gray-600">
              Печать баннера для привлечения клиентов
            </p>
          </div>
        </div>
        <button
          onClick={handlePrint}
          className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium flex items-center gap-2 shadow-sm"
        >
          <Printer className="w-5 h-5" />
          Печать
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-gray-50 rounded-lg p-6 border border-gray-200">
          <div className="text-center">
            <div className="inline-block bg-white p-3 rounded-lg mb-3 border-2 border-blue-200 shadow-sm">
              <div ref={qrContainerRef} className="mx-auto" style={{ width: '200px', height: '200px' }} />
            </div>
            <div className="text-sm text-gray-600 space-y-1">
              <div className="font-semibold text-gray-900 text-base">{store.name}</div>
              <div className="text-xs font-mono bg-white px-3 py-1.5 rounded border border-gray-200 inline-block">
                {window.location.hostname.replace('https://', '').replace('http://', '')}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
            <h4 className="font-semibold text-blue-900 mb-2 text-sm">Что будет на баннере:</h4>
            <ul className="space-y-1.5 text-sm text-blue-700">
              <li className="flex items-start gap-2">
                <span className="text-blue-500 mt-0.5">✓</span>
                <span>Логотип и название магазина</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-blue-500 mt-0.5">✓</span>
                <span>QR-код для быстрого доступа к каталогу</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-blue-500 mt-0.5">✓</span>
                <span>Контактные данные и адрес</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-blue-500 mt-0.5">✓</span>
                <span>Иконки социальных сетей</span>
              </li>
            </ul>
          </div>

          <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
            <h4 className="font-semibold text-gray-900 mb-2 text-sm">Рекомендации:</h4>
            <ul className="space-y-1.5 text-sm text-gray-600">
              <li>• Формат: A3 (297 × 420 мм)</li>
              <li>• Печать на плотной бумаге</li>
              <li>• Разместите на видном месте</li>
              <li>• Можно заламинировать для долговечности</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
