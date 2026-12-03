import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function yearFrom(value) {
  const year = String(value || '').match(/^(\d{4})/)?.[1];
  return Number(year) || new Date().getFullYear();
}

function decadeStart(year) {
  return Math.floor(year / 10) * 10;
}

export default function ReportingMonthPicker({ label, financialYear, month, onChange, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [choosingYear, setChoosingYear] = useState(false);
  const [selectedYear, setSelectedYear] = useState(() => yearFrom(financialYear));
  const [decade, setDecade] = useState(() => decadeStart(yearFrom(financialYear)));
  const selectedMonth = Number(month);
  const selectedLabel = selectedMonth >= 1 && selectedMonth <= 12
    ? `${months[selectedMonth - 1]} ${financialYear}`
    : 'Select month';
  const years = Array.from({ length: 12 }, (_, index) => decade + index - 1);

  const togglePicker = () => {
    if (disabled) return;
    if (!open) {
      const year = yearFrom(financialYear);
      setSelectedYear(year);
      setDecade(decadeStart(year));
      setChoosingYear(false);
    }
    setOpen((current) => !current);
  };

  return <div className="relative block text-sm">
    <span className="mb-1.5 block font-medium text-slate-700">{label}</span>
    <button
      type="button"
      aria-label={`${label}: ${selectedLabel}`}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={togglePicker}
      disabled={disabled}
      className="relative flex min-h-[42px] w-full items-center rounded-lg border border-slate-200 bg-white py-2 pl-10 pr-3 text-left text-ink transition hover:border-blue-300 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <CalendarDays aria-hidden="true" size={17} className="pointer-events-none absolute left-3 text-blue-600"/>
      <span>{selectedLabel}</span>
    </button>
    {open && <>
      <button type="button" aria-label="Close month picker" className="fixed inset-0 z-10 cursor-default" onClick={() => setOpen(false)}/>
      <div role="dialog" aria-label={`${label} calendar`} className="absolute left-0 top-full z-20 mt-1 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
        {choosingYear ? <>
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Previous decade" onClick={() => setDecade((current) => current - 10)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><ChevronLeft size={17}/></button>
            <span className="text-sm font-semibold text-slate-700">{decade} - {decade + 9}</span>
            <button type="button" aria-label="Next decade" onClick={() => setDecade((current) => current + 10)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><ChevronRight size={17}/></button>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {years.map((year) => {
              const isAdjacentDecade = year < decade || year > decade + 9;
              return <button key={year} type="button" aria-pressed={year === selectedYear} onClick={() => { setSelectedYear(year); setChoosingYear(false); }} className={`rounded-lg px-2 py-2 text-sm transition ${year === selectedYear ? 'bg-blue-600 font-semibold text-white' : isAdjacentDecade ? 'text-slate-400 hover:bg-blue-50 hover:text-blue-700' : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700'}`}>{year}</button>;
            })}
          </div>
        </> : <>
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Previous year" onClick={() => setSelectedYear((current) => current - 1)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><ChevronLeft size={17}/></button>
            <button type="button" onClick={() => { setDecade(decadeStart(selectedYear)); setChoosingYear(true); }} className="rounded-md px-2 py-1 text-sm font-semibold text-slate-700 hover:bg-slate-100">{selectedYear}</button>
            <button type="button" aria-label="Next year" onClick={() => setSelectedYear((current) => current + 1)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><ChevronRight size={17}/></button>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {months.map((monthName, index) => {
              const isSelected = selectedYear === yearFrom(financialYear) && index + 1 === selectedMonth;
              return <button key={monthName} type="button" aria-pressed={isSelected} onClick={() => { onChange({ financialYear: String(selectedYear), month: String(index + 1) }); setOpen(false); }} className={`rounded-lg px-2 py-2 text-sm transition ${isSelected ? 'bg-blue-600 font-semibold text-white' : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700'}`}>{monthName.slice(0, 3)}</button>;
            })}
          </div>
          <button type="button" onClick={() => { setDecade(decadeStart(selectedYear)); setChoosingYear(true); }} className="mt-2 w-full rounded-md px-2 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50">Choose year</button>
        </>}
      </div>
    </>}
  </div>;
}
