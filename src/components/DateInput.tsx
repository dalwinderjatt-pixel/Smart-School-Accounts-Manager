import React, { useEffect, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { formatDateDDMMYYYY } from '../utils/dateUtils';

interface DateInputProps {
  value: string; // ISO YYYY-MM-DD or ''
  onChange: (isoDate: string) => void;
  className?: string;
  wrapperClassName?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  title?: string;
  id?: string;
}

function isValidIsoParts(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(year, month - 1, day);
  return dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day;
}

function parseUserDateToIso(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return '';

  // Support DD/MM/YYYY or DD-MM-YYYY or D/M/YYYY
  const sepMatch = cleaned.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
  if (sepMatch) {
    const d = parseInt(sepMatch[1], 10);
    const m = parseInt(sepMatch[2], 10);
    const y = parseInt(sepMatch[3], 10);
    if (isValidIsoParts(y, m, d)) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return null;
  }

  // Support compact 8-digit DDMMYYYY
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 8) {
    const d = parseInt(digits.slice(0, 2), 10);
    const m = parseInt(digits.slice(2, 4), 10);
    const y = parseInt(digits.slice(4, 8), 10);
    if (isValidIsoParts(y, m, d)) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return null;
}

export default function DateInput({
  value,
  onChange,
  className = 'border border-[#141414] bg-white px-2.5 py-1.5 text-xs font-mono focus:outline-none',
  wrapperClassName = 'relative inline-flex items-center',
  placeholder = 'DD/MM/YYYY',
  disabled = false,
  required = false,
  title = 'Date format: DD/MM/YYYY',
  id,
}: DateInputProps) {
  const [text, setText] = useState<string>(() => (value ? formatDateDDMMYYYY(value) : ''));
  const pickerRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setText(value ? formatDateDDMMYYYY(value) : '');
  }, [value]);

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Auto-insert slashes when typing purely digits cleanly
    const digitsOnly = raw.replace(/\D/g, '');
    let nextDisplay = raw;
    if (/^\d+$/.test(raw) && digitsOnly.length <= 8) {
      if (digitsOnly.length > 4) {
        nextDisplay = `${digitsOnly.slice(0, 2)}/${digitsOnly.slice(2, 4)}/${digitsOnly.slice(4)}`;
      } else if (digitsOnly.length > 2) {
        nextDisplay = `${digitsOnly.slice(0, 2)}/${digitsOnly.slice(2)}`;
      }
    }
    setText(nextDisplay);

    if (!nextDisplay.trim() && !required) {
      onChange('');
      return;
    }

    const iso = parseUserDateToIso(nextDisplay);
    if (iso && iso !== value) {
      onChange(iso);
    }
  };

  const handleBlur = () => {
    if (!text.trim()) {
      if (!required) {
        onChange('');
        setText('');
      } else {
        setText(value ? formatDateDDMMYYYY(value) : '');
      }
      return;
    }
    const iso = parseUserDateToIso(text);
    if (iso) {
      if (iso !== value) onChange(iso);
      setText(formatDateDDMMYYYY(iso));
    } else {
      setText(value ? formatDateDDMMYYYY(value) : '');
    }
  };

  const openNativePicker = () => {
    if (disabled || !pickerRef.current) return;
    try {
      const el = pickerRef.current as HTMLInputElement & { showPicker?: () => void };
      if (typeof el.showPicker === 'function') {
        el.showPicker();
      } else {
        el.focus();
        el.click();
      }
    } catch {
      pickerRef.current.focus();
    }
  };

  return (
    <div className={wrapperClassName}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        maxLength={10}
        value={text}
        onChange={handleTextChange}
        onBlur={handleBlur}
        placeholder={placeholder}
        disabled={disabled}
        title={title}
        className={`${className} pr-8`}
      />
      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={value || ''}
        disabled={disabled}
        onChange={e => {
          const v = e.target.value;
          if (v || !required) {
            onChange(v);
            setText(v ? formatDateDDMMYYYY(v) : '');
          }
        }}
        className="absolute right-0 top-0 w-7 h-full opacity-0 pointer-events-none"
      />
      <button
        type="button"
        onClick={openNativePicker}
        disabled={disabled}
        title="Open Calendar (DD/MM/YYYY)"
        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#141414] opacity-65 hover:opacity-100 cursor-pointer disabled:opacity-30 p-0.5"
      >
        <Calendar className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
