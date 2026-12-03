import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const weekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.getFullYear() === Number(match[1]) && date.getMonth() === Number(match[2]) - 1 && date.getDate() === Number(match[3]) ? date : null;
}

function dateValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function decadeStart(year) {
  return Math.floor(year / 10) * 10;
}

export default function CalendarDatePicker({ label, value = '', onChange, placeholder = 'Choose date', allowClear = false, disabled = false }) {
  const selectedDate = parseDate(value);
  const today = new Date();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('days');
  const [viewDate, setViewDate] = useState(() => selectedDate || today);
  const [decade, setDecade] = useState(() => decadeStart((selectedDate || today).getFullYear()));
  const dateLabel = selectedDate
    ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(selectedDate)
    : placeholder;
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const yearOptions = Array.from({ length: 12 }, (_, index) => decade + index - 1);
  const monthStart = new Date(year, month, 1);
  const calendarStart = new Date(year, month, 1 - monthStart.getDay());
  const calendarDays = Array.from({ length: 42 }, (_, index) => new Date(calendarStart.getFullYear(), calendarStart.getMonth(), calendarStart.getDate() + index));

  const togglePicker = () => {
    if (disabled) return;
    if (!open) {
      const initialDate = parseDate(value) || new Date();
      setViewDate(initialDate);
      setDecade(decadeStart(initialDate.getFullYear()));
      setMode('days');
    }
    setOpen((current) => !current);
  };
  const updateMonth = (amount) => setViewDate((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1));

  return <div className="relative block text-sm">
    <span className="mb-1.5 block font-medium text-slate-700">{label}</span>
    <button
      type="button"
      aria-label={`${label}: ${dateLabel}`}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={togglePicker}
      disabled={disabled}
      className="relative flex min-h-[42px] w-full items-center rounded-lg border border-slate-200 bg-white py-2 pl-10 pr-3 text-left text-ink transition hover:border-blue-300 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <CalendarDays aria-hidden="true" size={17} className="pointer-events-none absolute left-3 text-blue-600"/>
      <span>{dateLabel}</span>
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
            {yearOptions.map((optionYear) => {
              const isSelected = optionYear === year;
              const isAdjacentDecade = optionYear < decade || optionYear > decade + 9;
              return <button key={optionYear} type="button" aria-pressed={isSelected} onClick={() => { setViewDate((current) => new Date(optionYear, current.getMonth(), 1)); setMode('months'); }} className={`rounded-lg px-2 py-2 text-sm transition ${isSelected ? 'bg-blue-600 font-semibold text-white' : isAdjacentDecade ? 'text-slate-400 hover:bg-blue-50 hover:text-blue-700' : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700'}`}>{optionYear}</button>;
            })}
          </div>
        </> : mode === 'months' ? <>
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Previous year" onClick={() => setViewDate((current) => new Date(current.getFullYear() - 1, current.getMonth(), 1))} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><ChevronLeft size={17}/></button>
            <button type="button" onClick={() => { setDecade(decadeStart(year)); setMode('years'); }} className="rounded-md px-2 py-1 text-sm font-semibold text-slate-700 hover:bg-slate-100">{year}</button>
            <button type="button" aria-label="Next year" onClick={() => setViewDate((current) => new Date(current.getFullYear() + 1, current.getMonth(), 1))} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><ChevronRight size={17}/></button>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {months.map((monthName, index) => <button key={monthName} type="button" aria-pressed={index === month} onClick={() => { setViewDate((current) => new Date(current.getFullYear(), index, 1)); setMode('days'); }} className={`rounded-lg px-2 py-2 text-sm transition ${index === month ? 'bg-blue-600 font-semibold text-white' : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700'}`}>{monthName.slice(0, 3)}</button>)}
          </div>
        </> : <>
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Previous month" onClick={() => updateMonth(-1)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><ChevronLeft size={17}/></button>
            <button type="button" onClick={() => setMode('months')} className="rounded-md px-2 py-1 text-sm font-semibold text-slate-700 hover:bg-slate-100">{months[month]} {year}</button>
            <button type="button" aria-label="Next month" onClick={() => updateMonth(1)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"><ChevronRight size={17}/></button>
          </div>
          <div className="mt-2 gap-1 text-center" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
            {weekdays.map((weekday) => <span key={weekday} className="py-1 text-[11px] font-medium text-slate-400">{weekday}</span>)}
            {calendarDays.map((date) => {
              const valueForDate = dateValue(date);
              const isSelected = valueForDate === value;
              const isToday = valueForDate === dateValue(today);
              const isCurrentMonth = date.getMonth() === month;
              return <button key={valueForDate} type="button" aria-label={new Intl.DateTimeFormat('en', { dateStyle: 'full' }).format(date)} aria-pressed={isSelected} onClick={() => { onChange(valueForDate); setOpen(false); }} className={`aspect-square rounded-lg text-xs transition ${isSelected ? 'bg-blue-600 font-semibold text-white' : isToday ? 'font-semibold text-blue-700 ring-1 ring-blue-200' : isCurrentMonth ? 'text-slate-700 hover:bg-blue-50 hover:text-blue-700' : 'text-slate-300 hover:bg-blue-50 hover:text-blue-700'}`}>{date.getDate()}</button>;
            })}
          </div>
        </>}
      </div>
    </>}
    {allowClear && value && <button type="button" onClick={() => onChange('')} disabled={disabled} className="mt-2 text-xs font-medium text-blue-700 hover:underline disabled:cursor-not-allowed disabled:opacity-60">Clear date</button>}
  </div>;
}
