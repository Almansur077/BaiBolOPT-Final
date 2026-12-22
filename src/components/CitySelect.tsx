import { useState, useEffect } from 'react';
import { MapPin, Edit3 } from 'lucide-react';
import { CountryCode, getCitiesForCountry } from '../lib/localization';

interface CitySelectProps {
  value: string;
  onChange: (value: string) => void;
  countryCode: CountryCode;
  label?: string;
  placeholder?: string;
  required?: boolean;
  error?: string;
}

export default function CitySelect({
  value,
  onChange,
  countryCode,
  label = 'Город',
  placeholder = 'Выберите город',
  required = false,
  error,
}: CitySelectProps) {
  const [isCustom, setIsCustom] = useState(false);
  const [customCity, setCustomCity] = useState('');
  const cities = getCitiesForCountry(countryCode);

  useEffect(() => {
    const isValueInList = cities.includes(value);
    if (value && !isValueInList) {
      setIsCustom(true);
      setCustomCity(value);
    } else {
      setIsCustom(false);
      setCustomCity('');
    }
  }, [value, cities]);

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedValue = e.target.value;

    if (selectedValue === '__custom__') {
      setIsCustom(true);
      setCustomCity('');
      onChange('');
    } else {
      setIsCustom(false);
      setCustomCity('');
      onChange(selectedValue);
    }
  };

  const handleCustomInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    setCustomCity(newValue);
    onChange(newValue);
  };

  return (
    <div>
      {label && (
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {label}
          {required && <span className="text-gray-700 ml-1">*</span>}
        </label>
      )}

      {!isCustom ? (
        <select
          value={value}
          onChange={handleSelectChange}
          required={required}
          className={`w-full px-3 py-2 border ${
            error ? 'border-red-500' : 'border-gray-300'
          } rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent`}
        >
          <option value="">{placeholder}</option>
          {cities.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
          <option value="__custom__" className="font-medium border-t border-gray-300">
            ✏️ Другой город (ввести вручную)
          </option>
        </select>
      ) : (
        <div className="space-y-2">
          <div className="relative">
            <Edit3 className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              value={customCity}
              onChange={handleCustomInputChange}
              placeholder="Введите название города"
              required={required}
              className={`w-full pl-10 pr-3 py-2 border ${
                error ? 'border-red-500' : 'border-gray-300'
              } rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent`}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setIsCustom(false);
              setCustomCity('');
              onChange('');
            }}
            className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            ← Вернуться к списку городов
          </button>
        </div>
      )}

      {error && <p className="mt-1 text-sm text-red-500">{error}</p>}
    </div>
  );
}
