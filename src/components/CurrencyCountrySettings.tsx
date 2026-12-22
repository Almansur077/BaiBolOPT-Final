import { useState } from 'react';
import { DollarSign, AlertTriangle } from 'lucide-react';
import { CURRENCIES, CurrencyCode } from '../lib/localization';
import ConfirmModal from './ConfirmModal';

interface CurrencyCountrySettingsProps {
  currency: CurrencyCode;
  showKaspiPayment: boolean;
  onCurrencyChange: (currency: CurrencyCode) => void;
  onKaspiToggle: (show: boolean) => void;
}

export default function CurrencyCountrySettings({
  currency,
  showKaspiPayment,
  onCurrencyChange,
  onKaspiToggle,
}: CurrencyCountrySettingsProps) {
  const [pendingCurrency, setPendingCurrency] = useState<CurrencyCode | null>(null);
  const [showCurrencyModal, setShowCurrencyModal] = useState(false);

  const handleCurrencySelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newCurrency = e.target.value as CurrencyCode;
    if (newCurrency !== currency) {
      setPendingCurrency(newCurrency);
      setShowCurrencyModal(true);
    }
  };

  const confirmCurrencyChange = () => {
    if (pendingCurrency) {
      onCurrencyChange(pendingCurrency);
      setPendingCurrency(null);
    }
    setShowCurrencyModal(false);
  };

  const cancelCurrencyChange = () => {
    setPendingCurrency(null);
    setShowCurrencyModal(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          <DollarSign className="inline w-4 h-4 mr-1" />
          Валюта
        </label>
        <select
          value={currency}
          onChange={handleCurrencySelectChange}
          className="w-full max-w-md px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        >
          <option value="KZT">KZT - Казахстанский тенге (₸)</option>
          <option value="USD">USD - Доллар США ($)</option>
        </select>
      </div>

      <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={showKaspiPayment}
            onChange={(e) => onKaspiToggle(e.target.checked)}
            className="mt-1 w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
          />
          <div className="flex-1">
            <span className="text-sm font-medium text-gray-900">
              Показывать Kaspi в способах оплаты
            </span>
            <p className="text-xs text-gray-600 mt-1">
              Kaspi Gold доступен для магазинов в Казахстане
            </p>
          </div>
        </label>
      </div>

      <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900">
            <p className="font-medium mb-1">Важная информация:</p>
            <ul className="list-disc list-inside space-y-1">
              <li>При смене валюты появится запрос подтверждения</li>
              <li>Цены товаров НЕ будут пересчитаны автоматически</li>
              <li>Изменится только отображение символа валюты</li>
            </ul>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={showCurrencyModal}
        onClose={cancelCurrencyChange}
        onConfirm={confirmCurrencyChange}
        title="Подтверждение смены валюты"
        message={
          pendingCurrency ? (
            <div className="space-y-3">
              <p>
                Вы уверены, что хотите изменить валюту с{' '}
                <strong>
                  {CURRENCIES[currency].code} ({CURRENCIES[currency].symbol})
                </strong>{' '}
                на{' '}
                <strong>
                  {CURRENCIES[pendingCurrency].code} ({CURRENCIES[pendingCurrency].symbol})
                </strong>
                ?
              </p>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded">
                <p className="font-medium text-amber-900 mb-2">⚠️ ВАЖНО:</p>
                <ul className="text-sm text-amber-800 space-y-1">
                  <li>• Валюта изменится во всей системе</li>
                  <li>• Цены товаров НЕ будут пересчитаны по курсу!</li>
                  <li>• Все суммы останутся прежними, изменится только символ валюты</li>
                </ul>
              </div>
            </div>
          ) : (
            ''
          )
        }
        confirmText="Да, изменить валюту"
        cancelText="Отмена"
        type="warning"
      />

    </div>
  );
}
