import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown } from 'lucide-react';

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const financialYearPattern = /^(?:\d{4}|\d{4}[-/]\d{2,4})$/;

export default function ReportingPeriodPicker({
  financialYear = '',
  month = '',
  onChange,
  label = 'Reporting period',
  placeholder = 'Select period',
  allowClear = false,
  disabled = false
}) {
  const [open, setOpen] = useState(false);
  const [yearDraft, setYearDraft] = useState(financialYear);
  const pickerRef = useRef(null);
  const selectedMonth = Number(month);
  const validDraftYear = financialYearPattern.test(yearDraft.trim());

  useEffect(() => {
    if (!open) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!pickerRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  const openPicker = () => {
    setYearDraft(financialYear);
    setOpen((current) => !current);
  };
  const chooseMonth = (value) => {
    if (!validDraftYear) return;
    onChange({ financialYear: yearDraft.trim(), month: String(value) });
    setOpen(false);
  };
  const updateYear = (event) => {
    const value = event.target.value;
    setYearDraft(value);
    if (financialYearPattern.test(value.trim())) onChange({ financialYear: value.trim(), month });
  };
  const clearPeriod = () => {
    setYearDraft('');
    onChange({ financialYear: '', month: '' });
    setOpen(false);
  };

  return <div ref={pickerRef} className="relative block text-sm">
    <span className="mb-1.5 block font-medium text-slate-700">{label}</span>
    <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={openPicker} disabled={disabled} className="flex min-h-[42px] w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-ink transition hover:border-blue-300 disabled:cursor-not-allowed disabled:opacity-60">
      <span className="flex min-w-0 items-center gap-2"><CalendarDays size={17} className="shrink-0 text-blue-600"/><span className="truncate">{financialYear && selectedMonth >= 1 && selectedMonth <= 12 ? `${months[selectedMonth - 1]} · ${financialYear}` : placeholder}</span></span>
      <ChevronDown size={16} className="shrink-0 text-slate-400"/>
    </button>
    {open && <div role="dialog" aria-label={label} className="absolute left-0 top-full z-20 mt-2 w-full min-w-[290px] rounded-xl border border-slate-200 bg-white p-4 shadow-xl sm:w-[340px]">
      <div className="mb-3 flex items-center gap-2"><CalendarDays size={17} className="text-blue-600"/><div><div className="text-sm font-semibold text-ink">Choose reporting period</div><div className="text-xs text-slate-400">Select a financial year and month.</div></div></div>
      <label className="mb-3 block text-xs font-medium text-slate-600">Financial year
        <input autoFocus value={yearDraft} onChange={updateYear} placeholder="2026 or 2025-26" disabled={disabled} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-ink placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"/>
      </label>
      <div className="grid grid-cols-3 gap-2" aria-label="Months">
        {months.map((name, index) => <button key={name} type="button" disabled={!validDraftYear} onClick={() => chooseMonth(index + 1)} className={`rounded-lg border px-2 py-2 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${selectedMonth === index + 1 ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{name.slice(0, 3)}</button>)}
      </div>
      {!validDraftYear && <p className="mt-2 text-xs text-amber-600">Enter a year such as 2026 or 2025-26 to choose a month.</p>}
      {allowClear && <button type="button" onClick={clearPeriod} className="mt-3 text-xs font-medium text-blue-700 hover:underline">Clear period</button>}
    </div>}
  </div>;
}
