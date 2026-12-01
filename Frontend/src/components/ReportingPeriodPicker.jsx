import { CalendarDays } from 'lucide-react';

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function toMonthValue(financialYear, month) {
  const year = String(financialYear || '').match(/^(\d{4})$/)?.[1];
  const monthNumber = Number(month);
  if (!year || monthNumber < 1 || monthNumber > 12) return '';
  return `${year}-${String(monthNumber).padStart(2, '0')}`;
}

export default function ReportingPeriodPicker({
  financialYear = '',
  month = '',
  onChange,
  label = 'Reporting period',
  placeholder = 'Select period',
  allowClear = false,
  disabled = false
}) {
  const selectedMonth = Number(month);
  const selectedLabel = financialYear && selectedMonth >= 1 && selectedMonth <= 12
    ? `${months[selectedMonth - 1]}, ${financialYear}`
    : '';

  const handleChange = (event) => {
    const [year, selected] = event.target.value.split('-');
    onChange({ financialYear: year || '', month: selected ? String(Number(selected)) : '' });
  };

  const clearPeriod = () => onChange({ financialYear: '', month: '' });

  return <div className="block text-sm">
    <label className="mb-1.5 block font-medium text-slate-700" htmlFor={`reporting-period-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{label}</label>
    <div className="relative">
      <CalendarDays aria-hidden="true" size={17} className="pointer-events-none absolute left-3 top-1/2 z-[1] -translate-y-1/2 text-blue-600" />
      <input
        id={`reporting-period-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
        type="month"
        aria-label={`${label}: ${selectedLabel || placeholder}`}
        value={toMonthValue(financialYear, month)}
        onChange={handleChange}
        disabled={disabled}
        className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white py-2 pl-10 pr-3 text-left text-ink transition hover:border-blue-300 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
      />
    </div>
    {allowClear && (financialYear || month) && <button type="button" onClick={clearPeriod} disabled={disabled} className="mt-2 text-xs font-medium text-blue-700 hover:underline disabled:cursor-not-allowed disabled:opacity-60">Clear period</button>}
  </div>;
}
