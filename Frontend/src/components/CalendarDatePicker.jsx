import { CalendarDays } from 'lucide-react';

export default function CalendarDatePicker({ label, value = '', onChange, placeholder = 'Choose date', allowClear = false, disabled = false }) {
  const id = `calendar-date-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return <div className="block text-sm">
    <label className="mb-1.5 block font-medium text-slate-700" htmlFor={id}>{label}</label>
    <div className="relative">
      <CalendarDays aria-hidden="true" size={17} className="pointer-events-none absolute left-3 top-1/2 z-[1] -translate-y-1/2 text-blue-600" />
      <input
        id={id}
        type="date"
        aria-label={`${label}: ${value || placeholder}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white py-2 pl-10 pr-3 text-left text-ink transition hover:border-blue-300 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
      />
    </div>
    {allowClear && value && <button type="button" onClick={() => onChange('')} disabled={disabled} className="mt-2 text-xs font-medium text-blue-700 hover:underline disabled:cursor-not-allowed disabled:opacity-60">Clear date</button>}
  </div>;
}
