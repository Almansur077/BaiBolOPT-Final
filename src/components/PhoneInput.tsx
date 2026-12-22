import { useState, ChangeEvent } from 'react';

interface PhoneInputProps {
  value: string;
  onChange: (value: string, isValid: boolean) => void;
  required?: boolean;
  placeholder?: string;
  className?: string;
}

export default function PhoneInput({
  value,
  onChange,
  required = false,
  placeholder = '+7 (___) ___-__-__',
  className = '',
}: PhoneInputProps) {
  const [displayValue, setDisplayValue] = useState(formatPhoneNumber(value));

  function formatPhoneNumber(phone: string): string {
    const digits = phone.replace(/\D/g, '');

    if (digits.length === 0) return '';
    if (digits.length <= 1) return `+${digits}`;
    if (digits.length <= 4) return `+${digits[0]} (${digits.slice(1)}`;
    if (digits.length <= 7) return `+${digits[0]} (${digits.slice(1, 4)}) ${digits.slice(4)}`;
    if (digits.length <= 9) return `+${digits[0]} (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;

    return `+${digits[0]} (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7, 9)}-${digits.slice(9, 11)}`;
  }

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target.value;
    const digits = input.replace(/\D/g, '');

    if (digits.length <= 11) {
      const formatted = formatPhoneNumber(digits);
      setDisplayValue(formatted);
      const phone = digits.length > 0 ? `+${digits}` : '';
      const isValid = digits.length === 11;
      onChange(phone, isValid);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && displayValue.length > 0) {
      const digits = displayValue.replace(/\D/g, '');
      const newDigits = digits.slice(0, -1);
      const formatted = formatPhoneNumber(newDigits);
      setDisplayValue(formatted);
      const phone = newDigits.length > 0 ? `+${newDigits}` : '';
      const isValid = newDigits.length === 11;
      onChange(phone, isValid);
      e.preventDefault();
    }
  }

  return (
    <input
      type="text"
      value={displayValue}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      required={required}
      placeholder={placeholder}
      className={className}
    />
  );
}
