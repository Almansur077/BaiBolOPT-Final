import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, DollarSign, Package, Building2, CreditCard, ChevronDown, ChevronUp } from 'lucide-react';
import { apiClient } from '../lib/api-client';
import { useStore } from '../contexts/StoreContext';
import { useAuth } from '../contexts/AuthContext';
import { useCurrency } from '../hooks/useCurrency';

interface CustomPaymentMethod {
  id: string;
  name: string;
  coefficient: number;
  is_active: boolean;
  sort_order: number;
}

interface ExtraExpense {
  id?: string;
  name: string;
  amount: number;
  description?: string;
}

const SESSION_EXPIRED_MSG = 'Сессия истекла';

export default function FinancialSettings() {
  const { store, updateStore } = useStore();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const currency = useCurrency();
  const [paymentMethods, setPaymentMethods] = useState<CustomPaymentMethod[]>([]);
  const [kaspiCommission, setKaspiCommission] = useState(0.95);
  const [loading, setLoading] = useState(false);
  const [companyLegalName, setCompanyLegalName] = useState('');
  const [companyBin, setCompanyBin] = useState('');
  const [vatEnabled, setVatEnabled] = useState(false);
  const [vatRate, setVatRate] = useState(16);
  const [extraExpensesEnabled, setExtraExpensesEnabled] = useState(false);
  const [extraExpenses, setExtraExpenses] = useState<ExtraExpense[]>([]);
  const [expandedSections, setExpandedSections] = useState({
    company: true,
    kaspi: true,
    extraExpenses: true,
    paymentMethods: true,
  });

  // Дебаунс для сохранения в API (избегаем гонки запросов при быстром вводе названия)
  const paymentMethodSaveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pendingPaymentMethodUpdates = useRef<Record<string, Partial<CustomPaymentMethod>>>({});
  const DEBOUNCE_MS = 500;

  useEffect(() => {
    return () => {
      Object.values(paymentMethodSaveTimers.current).forEach(clearTimeout);
      paymentMethodSaveTimers.current = {};
      pendingPaymentMethodUpdates.current = {};
    };
  }, []);

  useEffect(() => {
    if (store?.id) {
      loadFinancialData();
      const kaspiCommission = typeof store.kaspi_commission === 'number' 
        ? store.kaspi_commission 
        : parseFloat(String(store.kaspi_commission || 0.95)) || 0.95;
      setKaspiCommission(kaspiCommission);
      setCompanyLegalName(store.company_legal_name || '');
      setCompanyBin(store.bin || '');
      setVatEnabled(store.vat_enabled || false);
      setVatRate(Math.round(Number(store.vat_rate) || 16));
      setExtraExpensesEnabled(store.show_extra_expenses || false);
      
      // Загружаем дополнительные расходы из store
      if (store.extra_expenses_name && store.default_extra_expenses) {
        setExtraExpenses([{
          name: store.extra_expenses_name,
          amount: Number(store.default_extra_expenses) || 0,
          description: store.extra_expenses_description || '',
        }]);
      } else {
        setExtraExpenses([{ name: '', amount: 0, description: '' }]);
      }
    }
  }, [store?.id]);

  async function loadFinancialData() {
    if (!store?.id) return;

    const { data: methodsData } = await apiClient
      .from('custom_payment_methods')
      .select('*')
      .eq('store_id', store.id)
      .order('sort_order', { ascending: true })
      .execute();

    if (methodsData) setPaymentMethods(methodsData);
  }

  async function addPaymentMethod() {
    if (!store?.id) return;

    const newMethod = {
      store_id: store.id,
      name: 'Новый способ оплаты',
      coefficient: 1,
      is_active: true,
      sort_order: paymentMethods.length,
    };

    try {
      const insertResult = await apiClient
        .from('custom_payment_methods')
        .insert(newMethod)
        .execute();

      if (!insertResult.error) {
        const newData = Array.isArray(insertResult.data) ? insertResult.data[0] : insertResult.data;
        if (newData) {
          setPaymentMethods([...paymentMethods, newData]);
        }
      } else {
        console.error('Error adding payment method:', insertResult.error);
        alert('Ошибка при добавлении способа оплаты');
      }
    } catch (error: any) {
      console.error('Error adding payment method:', error);
      alert(`Ошибка при добавлении способа оплаты: ${error.message || 'Неизвестная ошибка'}`);
    }
  }

  function updatePaymentMethod(id: string, updates: Partial<CustomPaymentMethod>) {
    setPaymentMethods((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...updates } : m))
    );

    // Объединяем с отложенными обновлениями и дебаунсим запрос к API
    pendingPaymentMethodUpdates.current[id] = {
      ...pendingPaymentMethodUpdates.current[id],
      ...updates,
    };
    if (paymentMethodSaveTimers.current[id]) {
      clearTimeout(paymentMethodSaveTimers.current[id]);
    }
    paymentMethodSaveTimers.current[id] = setTimeout(async () => {
      const toSend = pendingPaymentMethodUpdates.current[id];
      delete pendingPaymentMethodUpdates.current[id];
      delete paymentMethodSaveTimers.current[id];
      if (!toSend || Object.keys(toSend).length === 0) return;
      try {
        await apiClient
          .from('custom_payment_methods')
          .update(toSend)
          .eq('id', id)
          .execute();
      } catch (error: any) {
        console.error('Error updating payment method:', error);
        alert(`Ошибка при обновлении способа оплаты: ${error.message || 'Неизвестная ошибка'}`);
      }
    }, DEBOUNCE_MS);
  }

  async function deletePaymentMethod(id: string) {
    if (!confirm('Вы уверены, что хотите удалить этот способ оплаты?')) return;

    try {
      await apiClient
        .from('custom_payment_methods')
        .delete()
        .eq('id', id)
        .execute();

      setPaymentMethods(paymentMethods.filter(m => m.id !== id));
    } catch (error: any) {
      console.error('Error deleting payment method:', error);
      alert(`Ошибка при удалении способа оплаты: ${error.message || 'Неизвестная ошибка'}`);
    }
  }

  async function saveKaspiCommission() {
    setLoading(true);
    try {
      await updateStore({ kaspi_commission: kaspiCommission });
      alert('Комиссия Kaspi обновлена');
    } catch (error) {
      console.error('Error saving commission:', error);
      alert('Ошибка при сохранении комиссии');
    } finally {
      setLoading(false);
    }
  }

  async function saveCompanyDetails() {
    setLoading(true);
    try {
      await apiClient
        .from('stores')
        .update({
          company_legal_name: companyLegalName,
          bin: companyBin,
          vat_enabled: vatEnabled,
          vat_rate: vatRate,
        })
        .eq('id', store?.id)
        .execute();

      await updateStore({
        company_legal_name: companyLegalName,
        bin: companyBin,
        vat_enabled: vatEnabled,
        vat_rate: vatRate,
      });

      alert('Реквизиты компании обновлены');
    } catch (error) {
      console.error('Error saving company details:', error);
      alert('Ошибка при сохранении реквизитов');
    } finally {
      setLoading(false);
    }
  }

  const handleVatToggle = (checked: boolean) => {
    setVatEnabled(checked);
    if (checked && vatRate === 0) {
      setVatRate(16);
    }
  };

  const addExtraExpense = () => {
    setExtraExpenses([...extraExpenses, { name: '', amount: 0, description: '' }]);
  };

  const updateExtraExpense = (index: number, updates: Partial<ExtraExpense>) => {
    const updated = [...extraExpenses];
    updated[index] = { ...updated[index], ...updates };
    setExtraExpenses(updated);
  };

  const removeExtraExpense = (index: number) => {
    if (extraExpenses.length === 1) {
      alert('Должен остаться хотя бы один расход');
      return;
    }
    setExtraExpenses(extraExpenses.filter((_, i) => i !== index));
  };

  const handleSaveError = (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes(SESSION_EXPIRED_MSG)) {
      signOut();
      navigate('/login');
      return;
    }
    console.error('Error saving extra expenses:', error);
    alert('Ошибка при сохранении дополнительных расходов');
  };

  const saveExtraExpenses = async () => {
    // Если опция выключена — сохраняем только флаг
    if (!extraExpensesEnabled) {
      setLoading(true);
      try {
        await updateStore({ show_extra_expenses: false });
        alert('Настройка сохранена: дополнительные расходы отключены');
      } catch (error) {
        handleSaveError(error);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (extraExpenses.length === 0) {
      alert('Добавьте хотя бы один дополнительный расход');
      return;
    }

    const firstExpense = extraExpenses[0];
    if (!firstExpense.name || firstExpense.amount === 0) {
      alert('Заполните название и сумму первого расхода');
      return;
    }

    setLoading(true);
    try {
      await updateStore({
        extra_expenses_name: firstExpense.name,
        default_extra_expenses: firstExpense.amount,
        extra_expenses_description: firstExpense.description || '',
        show_extra_expenses: extraExpensesEnabled,
      });
      alert('Дополнительные расходы сохранены');
    } catch (error) {
      handleSaveError(error);
    } finally {
      setLoading(false);
    }
  };

  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections({
      ...expandedSections,
      [section]: !expandedSections[section],
    });
  };

  return (
    <div className="space-y-4">
      {/* Реквизиты компании для документов */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('company')}
          className="w-full flex items-center justify-between p-6 hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <Building2 className="w-6 h-6 text-blue-600" />
            <h2 className="text-xl font-bold text-gray-900">Реквизиты компании для документов</h2>
          </div>
          {expandedSections.company ? (
            <ChevronUp className="w-5 h-5 text-gray-500" />
          ) : (
            <ChevronDown className="w-5 h-5 text-gray-500" />
          )}
        </button>
        
        {expandedSections.company && (
          <div className="px-6 pb-6">
            <p className="text-sm text-gray-600 mb-4">
              Эти данные используются при генерации налоговой накладной по форме З-2
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Полное юридическое название компании <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={companyLegalName}
                  onChange={(e) => setCompanyLegalName(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                  placeholder="ТОО Название компании"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Обязательное поле для генерации формы З-2
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  ИИН/БИН компании <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={companyBin}
                  onChange={(e) => setCompanyBin(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                  placeholder="123456789012"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Обязательное поле для генерации формы З-2
                </p>
              </div>

              <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                <input
                  type="checkbox"
                  checked={vatEnabled}
                  onChange={(e) => handleVatToggle(e.target.checked)}
                  className="w-5 h-5 text-blue-600 border-gray-300 rounded focus:ring-2 focus:ring-primary-500"
                />
                <span className="text-sm font-medium text-gray-700">
                  Включить учет с НДС
                </span>
              </div>

              {vatEnabled && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Ставка НДС (%)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="100"
                    value={vatRate === 0 ? '' : vatRate}
                    onChange={(e) => setVatRate(parseInt(e.target.value) || 0)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                    placeholder="16"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    По умолчанию 16% для Казахстана
                  </p>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={saveCompanyDetails}
                  disabled={loading}
                  className="px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition disabled:opacity-50"
                >
                  {loading ? 'Сохранение...' : 'Сохранить реквизиты'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Комиссия Kaspi */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('kaspi')}
          className="w-full flex items-center justify-between p-6 hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <DollarSign className="w-6 h-6 text-blue-600" />
            <h2 className="text-xl font-bold text-gray-900">Комиссия Kaspi</h2>
          </div>
          {expandedSections.kaspi ? (
            <ChevronUp className="w-5 h-5 text-gray-500" />
          ) : (
            <ChevronDown className="w-5 h-5 text-gray-500" />
          )}
        </button>
        
        {expandedSections.kaspi && (
          <div className="px-6 pb-6">
            <p className="text-sm text-gray-600 mb-4">
              Процент комиссии, который добавляется к сумме заказа при оплате через Kaspi. Например, 0.95 означает добавление 0.95% к сумме заказа (на 1000{currency.symbol} это +9.5{currency.symbol}).
            </p>
            <div className="flex gap-4 items-end">
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Процент комиссии (%)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={kaspiCommission === 0 ? '' : kaspiCommission}
                  onChange={(e) => setKaspiCommission(parseFloat(e.target.value) || 0)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                  placeholder="0.95"
                />
                <p className="text-xs text-gray-500 mt-1">
                  На заказ 1000{currency.symbol} комиссия: +{currency.format(Math.round(1000 * kaspiCommission / 100))}
                </p>
              </div>
              <button
                type="button"
                onClick={saveKaspiCommission}
                disabled={loading}
                className="px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition disabled:opacity-50 h-[42px]"
              >
                {loading ? 'Сохранение...' : 'Сохранить'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Доп расходы для грузоперевозки */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('extraExpenses')}
          className="w-full flex items-center justify-between p-6 hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <Package className="w-6 h-6 text-blue-600" />
            <h2 className="text-xl font-bold text-gray-900">Дополнительные расходы при грузоперевозке</h2>
          </div>
          {expandedSections.extraExpenses ? (
            <ChevronUp className="w-5 h-5 text-gray-500" />
          ) : (
            <ChevronDown className="w-5 h-5 text-gray-500" />
          )}
        </button>
        
        {expandedSections.extraExpenses && (
          <div className="px-6 pb-6">
            <p className="text-sm text-gray-600 mb-4">
              Эти расходы показываются покупателю ТОЛЬКО при выборе способа доставки "Грузоперевозка". Покупатель может выбрать, включать ли их в заказ.
            </p>
            
            <div className="flex items-center gap-3 p-3 bg-blue-50 rounded-lg border border-blue-200 mb-4">
              <input
                type="checkbox"
                checked={extraExpensesEnabled}
                onChange={(e) => setExtraExpensesEnabled(e.target.checked)}
                className="w-5 h-5 text-blue-600 border-gray-300 rounded focus:ring-2 focus:ring-primary-500"
              />
              <span className="text-sm font-medium text-gray-700">
                Включить дополнительные расходы при грузоперевозке
              </span>
            </div>

            {extraExpensesEnabled && (
              <div className="space-y-4">
                {extraExpenses.map((expense, index) => (
                  <div key={index} className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-medium text-gray-700">Расход #{index + 1}</h3>
                      {extraExpenses.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeExtraExpense(index)}
                          className="text-red-600 hover:text-red-700 text-sm"
                        >
                          Удалить
                        </button>
                      )}
                    </div>
                    <div className="space-y-3">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Название расходов <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={expense.name}
                          onChange={(e) => updateExtraExpense(index, { name: e.target.value })}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                          placeholder="Например: Грузчик, Упаковка"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Сумма ({currency.symbol})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={expense.amount === 0 ? '' : expense.amount}
                          onChange={(e) => updateExtraExpense(index, { amount: parseFloat(e.target.value) || 0 })}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                          placeholder="500"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Описание (опционально)
                        </label>
                        <textarea
                          value={expense.description || ''}
                          onChange={(e) => updateExtraExpense(index, { description: e.target.value })}
                          rows={2}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                          placeholder="Подсказка для покупателя"
                        />
                      </div>
                    </div>
                  </div>
                ))}
                
                <button
                  type="button"
                  onClick={addExtraExpense}
                  className="w-full px-4 py-2 border-2 border-dashed border-gray-300 rounded-lg text-gray-600 hover:border-primary-500 hover:text-primary-600 transition flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  Добавить еще один расход
                </button>

                <div className="flex justify-end pt-4">
                  <button
                    type="button"
                    onClick={saveExtraExpenses}
                    disabled={loading}
                    className="px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition disabled:opacity-50"
                  >
                    {loading ? 'Сохранение...' : 'Сохранить расходы'}
                  </button>
                </div>
              </div>
            )}

            {!extraExpensesEnabled && (
              <div className="flex justify-end pt-4">
                <button
                  type="button"
                  onClick={saveExtraExpenses}
                  disabled={loading}
                  className="px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition disabled:opacity-50"
                >
                  {loading ? 'Сохранение...' : 'Сохранить'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Дополнительные способы оплаты */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSection('paymentMethods')}
          className="w-full flex items-center justify-between p-6 hover:bg-gray-50 transition"
        >
          <div className="flex items-center gap-3">
            <CreditCard className="w-6 h-6 text-blue-600" />
            <h2 className="text-xl font-bold text-gray-900">Дополнительные способы оплаты</h2>
          </div>
          {expandedSections.paymentMethods ? (
            <ChevronUp className="w-5 h-5 text-gray-500" />
          ) : (
            <ChevronDown className="w-5 h-5 text-gray-500" />
          )}
        </button>
        
        {expandedSections.paymentMethods && (
          <div className="px-6 pb-6">
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm text-gray-600">
                Настройте дополнительные способы оплаты с коэффициентами (например, онлайн-платежи с комиссией)
              </p>
              <button
                type="button"
                onClick={addPaymentMethod}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Добавить
              </button>
            </div>
            <div className="space-y-3">
              {paymentMethods.map((method) => (
                <div key={method.id} className="flex flex-col gap-3 p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={method.is_active}
                      onChange={(e) => updatePaymentMethod(method.id, { is_active: e.target.checked })}
                      className="w-5 h-5"
                    />
                    <span className="text-sm font-medium text-gray-700">Активен</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Название способа оплаты
                      </label>
                      <input
                        type="text"
                        value={method.name}
                        onChange={(e) => updatePaymentMethod(method.id, { name: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                        placeholder="Например: Онлайн-оплата"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        Комиссия (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={method.coefficient === 0 ? '' : (Number.isInteger(method.coefficient) ? method.coefficient : Math.round(method.coefficient))}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const val = raw === '' ? 0 : parseInt(raw, 10);
                          if (!Number.isNaN(val) && val >= 0) {
                            updatePaymentMethod(method.id, { coefficient: val });
                          }
                        }}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                        placeholder="Например: 2"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => deletePaymentMethod(method.id)}
                      className="px-3 py-2 text-red-600 hover:bg-red-50 rounded-lg flex items-center gap-2"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span className="text-sm">Удалить</span>
                    </button>
                  </div>
                </div>
              ))}
              {paymentMethods.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  <CreditCard className="w-12 h-12 mx-auto mb-2 text-gray-400" />
                  <p>Нет дополнительных способов оплаты</p>
                  <p className="text-sm">Нажмите "Добавить" чтобы создать новый</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
