import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function decadeStart(year) {
  return Math.floor(year / 10) * 10;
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
  const selectedYear = Number(financialYear);
  const selectedMonth = Number(month);
  const hasPeriod = /^\d{4}$/.test(String(financialYear)) && Number.isInteger(selectedMonth) && selectedMonth >= 1 && selectedMonth <= 12;
  const selectedLabel = hasPeriod ? `${months[selectedMonth - 1]}, ${financialYear}` : '';
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('months');
  const [viewYear, setViewYear] = useState(() => hasPeriod ? selectedYear : new Date().getFullYear());
  const [decade, setDecade] = useState(() => decadeStart(hasPeriod ? selectedYear : new Date().getFullYear()));
  const yearOptions = Array.from({ length: 12 }, (_, index) => decade + index - 1);

  const togglePicker = () => {
    if (disabled) return;
    if (!open) {
      const initialYear = hasPeriod ? selectedYear : new Date().getFullYear();
      setViewYear(initialYear);
      setDecade(decadeStart(initialYear));
      setMode('months');
    }
    setOpen((current) => !current);
  };

  const selectMonth = (monthIndex) => {
    onChange({ financialYear: String(viewYear), month: String(monthIndex + 1) });
    setOpen(false);
  };

  const clearPeriod = () => onChange({ financialYear: '', month: '' });

  return <div className="relative block text-sm">
    <span className="mb-1.5 block font-medium text-slate-700">{label}</span>
    <button
      type="button"
      aria-label={`${label}: ${selectedLabel || placeholder}`}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={togglePicker}
      disabled={disabled}
      className="relative flex min-h-[42px] w-full items-center rounded-lg border border-slate-200 bg-white py-2 pl-10 pr-3 text-left text-ink transition hover:border-blue-300 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <CalendarDays aria-hidden="true" size={17} className="pointer-events-none absolute left-3 text-blue-600"/>
      <span className={selectedLabel ? '' : 'text-slate-400'}>{selectedLabel || placeholder}</span>
    </button>
    {open && <>
      <button type="button" aria-label="Close calendar" className="fixed inset-0 z-10 cursor-default" onClick={() => setOpen(false)}/>
      <div role="dialog" aria-label={`${label} calendar`} className="absolute left-0 top-full z-20 mt-1 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
        {mode === 'years' ? <>
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Previous decade" onClick={() => setDecade((current) => current - 10)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><ChevronLeft size={17}/></button>
            <span className="text-sm font-semibold text-slate-700">{decade} - {decade + 9}</span>
            <button type="button" aria-label="Next decade" onClick={() => setDecade((current) => current + 10)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><ChevronRight size={17}/></button>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {yearOptions.map((year) => {
              const isSelected = year === viewYear;
              const isAdjacentDecade = year < decade || year > decade + 9;
              return <button key={year} type="button" aria-pressed={isSelected} onClick={() => { setViewYear(year); setDecade(decadeStart(year)); setMode('months'); }} className={`rounded-lg px-2 py-2 text-sm transition ${isSelected ? 'bg-blue-600 font-semibold text-white' : isAdjacentDecade ? 'text-slate-400 hover:bg-blue-50 hover:text-blue-700' : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700'}`}>{year}</button>;
            })}
          </div>
        </> : <>
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Previous year" onClick={() => setViewYear((current) => current - 1)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><ChevronLeft size={17}/></button>
            <button type="button" onClick={() => { setDecade(decadeStart(viewYear)); setMode('years'); }} className="rounded-md px-2 py-1 text-sm font-semibold text-slate-700 hover:bg-slate-100">{viewYear}</button>
            <button type="button" aria-label="Next year" onClick={() => setViewYear((current) => current + 1)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><ChevronRight size={17}/></button>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {months.map((monthName, index) => {
              const isSelected = hasPeriod && selectedYear === viewYear && selectedMonth === index + 1;
              return <button key={monthName} type="button" aria-label={`${monthName} ${viewYear}`} aria-pressed={isSelected} onClick={() => selectMonth(index)} className={`rounded-lg px-2 py-2 text-sm transition ${isSelected ? 'bg-blue-600 font-semibold text-white' : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700'}`}>{monthName.slice(0, 3)}</button>;
            })}
          </div>
        </>}
      </div>
    </>}
    {allowClear && hasPeriod && <button type="button" onClick={clearPeriod} disabled={disabled} className="mt-2 text-xs font-medium text-blue-700 hover:underline disabled:cursor-not-allowed disabled:opacity-60">Clear period</button>}
  </div>;
}
