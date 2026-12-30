import { useRef } from 'react';
import { Calendar } from 'lucide-react';
import { formatDdMmYy } from '../lib/hotel';

interface DatePickerDdMmYyProps {
  id?: string;
  value: string; // ISO YYYY-MM-DD
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  onChange: (nextDateKey: string) => void;
  'aria-label'?: string;
}

/**
 * Calendar-only date input that ALWAYS renders the date visibly in ddmmyy format.
 * Manual typing/pasting is prohibited; clicking opens the native calendar picker.
 */
export function DatePickerDdMmYy({
  id,
  value,
  min,
  max,
  required,
  disabled,
  placeholder = 'ddmmyy',
  className = '',
  onChange,
  'aria-label': ariaLabel,
}: DatePickerDdMmYyProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const openPicker = () => {
    if (disabled) return;
    const el = inputRef.current;
    if (!el) return;
    try {
      if (typeof el.showPicker === 'function') {
        el.showPicker();
      } else {
        el.focus();
        el.click();
      }
    } catch {
      el.focus();
    }
  };

  const display = value ? formatDdMmYy(value) : '';

  return (
    <div
      dir="ltr"
      className={`relative flex items-center justify-between gap-2 rounded-lg border border-[#E8CFD2] bg-white px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-[#9F1239]/25 focus-within:border-[#9F1239] transition-colors ${
        disabled ? 'opacity-60 bg-[#FAF7F7] cursor-not-allowed' : 'cursor-pointer hover:border-[#FDA4AF]'
      } ${className}`}
      onClick={openPicker}
    >
      <span className={`font-mono font-medium tracking-wider select-none tabular-nums ${display ? 'text-[#1F1215]' : 'text-stone-400'}`}>
        {display || placeholder}
      </span>
      <Calendar className="w-4 h-4 text-[#9F1239]/60 shrink-0 pointer-events-none" />
      <input
        ref={inputRef}
        id={id}
        type="date"
        aria-label={ariaLabel}
        value={value}
        min={min}
        max={max}
        required={required}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Tab') return;
          e.preventDefault();
          if (e.key === 'Enter' || e.key === ' ') openPicker();
        }}
        onPaste={(e) => e.preventDefault()}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
      />
    </div>
  );
}
