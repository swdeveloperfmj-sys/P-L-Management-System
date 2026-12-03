import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';

function decadeStart(year) {
  return Math.floor(Number(year) / 10) * 10;
}

export default function ReportingYearPicker({ label = 'Year', value, onChange, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [decade, setDecade] = useState(() => decadeStart(value || new Date().getFullYear()));
  const years = Array.from({ length: 12 }, (_, index) => decade + index - 1);

  const togglePicker = () => {
    if (disabled) return;
    if (!open) setDecade(decadeStart(value || new Date().getFullYear()));
    setOpen((current) => !current);
  };

  return <div className="relative block text-sm">
    <span className="mb-1.5 block font-medium text-slate-700">{label}</span>
    <button
      type="button"
      aria-label={`${label}: ${value || 'Select year'}`}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={togglePicker}
      disabled={disabled}
      className="relative flex min-h-[42px] w-full items-center rounded-lg border border-slate-200 bg-white py-2 pl-10 pr-3 text-left text-ink transition hover:border-blue-300 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <CalendarDays aria-hidden="true" size={17} className="pointer-events-none absolute left-3 text-blue-600"/>
      <span>{value || 'Select year'}</span>
    </button>
    {open && <>
      <button type="button" aria-label="Close year picker" className="fixed inset-0 z-10 cursor-default" onClick={() => setOpen(false)}/>
      <div role="dialog" aria-label={`${label} calendar`} className="absolute left-0 top-full z-20 mt-1 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
        <div className="flex items-center justify-between">
          <button type="button" aria-label="Previous decade" onClick={() => setDecade((current) => current - 10)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><ChevronLeft size={17}/></button>
          <span className="text-sm font-semibold text-slate-700">{decade} – {decade + 9}</span>
          <button type="button" aria-label="Next decade" onClick={() => setDecade((current) => current + 10)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><ChevronRight size={17}/></button>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {years.map((year) => {
            const isAdjacentDecade = year < decade || year > decade + 9;
            const isSelected = String(year) === String(value);
            return <button
              key={year}
              type="button"
              aria-pressed={isSelected}
              onClick={() => { onChange(String(year)); setOpen(false); }}
              className={`rounded-lg px-2 py-2 text-sm transition ${isSelected ? 'bg-blue-600 font-semibold text-white' : isAdjacentDecade ? 'text-slate-400 hover:bg-blue-50 hover:text-blue-700' : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700'}`}
            >{year}</button>;
          })}
        </div>
        <button type="button" onClick={() => { const currentYear = String(new Date().getFullYear()); onChange(currentYear); setOpen(false); }} className="mt-2 w-full rounded-md px-2 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50">This year</button>
      </div>
    </>}
  </div>;
}
