import { useEffect, useMemo, useState } from 'react';
import { Download, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, downloadFile, payload } from '../lib/api.js';
import PageTitle from '../components/PageTitle.jsx';
import { Button, Panel, Select } from '../components/Ui.jsx';
import CalendarDatePicker from '../components/CalendarDatePicker.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { formatMoney } from '../lib/format.js';
import { monthEndDate, monthStartDate, periodRangeParams } from '../lib/period-range.js';

const types = ['accrual', 'actual'];
const genericBucketCodes = new Set(['REV', 'COS', 'OPEX', 'OINC', 'OEXP']);

function dateValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function rangeForPreset(preset, now = new Date()) {
  const today = dateValue(now);
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const addDays = (date, count) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);
  const startOfWeek = addDays(startOfDay, -((startOfDay.getDay() + 6) % 7));
  const daysSinceWeekStart = Math.round((Date.UTC(startOfDay.getFullYear(), startOfDay.getMonth(), startOfDay.getDate()) - Date.UTC(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate())) / 86400000);
  const thisQuarterStartMonth = Math.floor(now.getMonth() / 3) * 3;
  const thisQuarterStart = new Date(now.getFullYear(), thisQuarterStartMonth, 1);
  const lastQuarterStart = new Date(now.getFullYear(), thisQuarterStartMonth - 3, 1);
  const lastQuarterEnd = new Date(thisQuarterStart.getFullYear(), thisQuarterStart.getMonth(), 0);
  const daysSinceQuarterStart = Math.round((Date.UTC(startOfDay.getFullYear(), startOfDay.getMonth(), startOfDay.getDate()) - Date.UTC(thisQuarterStart.getFullYear(), thisQuarterStart.getMonth(), thisQuarterStart.getDate())) / 86400000);
  const lastQuarterToDate = addDays(lastQuarterStart, daysSinceQuarterStart);
  const lastQuarterToDateEnd = lastQuarterToDate > lastQuarterEnd ? lastQuarterEnd : lastQuarterToDate;
  const previousMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const previousMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
  const previousMonthToDate = new Date(previousMonthStart.getFullYear(), previousMonthStart.getMonth(), Math.min(now.getDate(), previousMonthEnd.getDate()));
  const previousYearToDate = new Date(now.getFullYear() - 1, now.getMonth(), Math.min(now.getDate(), new Date(now.getFullYear() - 1, now.getMonth() + 1, 0).getDate()));
  const lastWeekStart = addDays(startOfWeek, -7);
  if (preset === 'today') return [today, today];
  if (preset === 'yesterday') { const yesterday = dateValue(addDays(startOfDay, -1)); return [yesterday, yesterday]; }
  if (preset === 'last-7-days') return [dateValue(addDays(startOfDay, -6)), today];
  if (preset === 'last-30-days') return [dateValue(addDays(startOfDay, -29)), today];
  if (preset === 'this-week') return [dateValue(startOfWeek), dateValue(addDays(startOfWeek, 6))];
  if (preset === 'this-week-to-date') return [dateValue(startOfWeek), today];
  if (preset === 'last-week') return [dateValue(lastWeekStart), dateValue(addDays(lastWeekStart, 6))];
  if (preset === 'last-week-to-date') return [dateValue(lastWeekStart), dateValue(addDays(lastWeekStart, daysSinceWeekStart))];
  if (preset === 'this-month') return [monthStartDate(now.getFullYear(), now.getMonth() + 1), monthEndDate(now.getFullYear(), now.getMonth() + 1)];
  if (preset === 'this-month-to-date') return [monthStartDate(now.getFullYear(), now.getMonth() + 1), today];
  if (preset === 'last-month') return [dateValue(previousMonthStart), dateValue(previousMonthEnd)];
  if (preset === 'last-month-to-date') return [dateValue(previousMonthStart), dateValue(previousMonthToDate)];
  if (preset === 'this-quarter') return [dateValue(thisQuarterStart), dateValue(new Date(thisQuarterStart.getFullYear(), thisQuarterStart.getMonth() + 3, 0))];
  if (preset === 'this-quarter-to-date') return [dateValue(thisQuarterStart), today];
  if (preset === 'last-quarter') return [dateValue(lastQuarterStart), dateValue(lastQuarterEnd)];
  if (preset === 'last-quarter-to-date') return [dateValue(lastQuarterStart), dateValue(lastQuarterToDateEnd)];
  if (preset === 'this-year') return [monthStartDate(now.getFullYear(), 1), monthEndDate(now.getFullYear(), 12)];
  if (preset === 'this-year-to-date') return [monthStartDate(now.getFullYear(), 1), today];
  if (preset === 'last-year') return [monthStartDate(now.getFullYear() - 1, 1), monthEndDate(now.getFullYear() - 1, 12)];
  if (preset === 'last-year-to-date') return [monthStartDate(now.getFullYear() - 1, 1), dateValue(previousYearToDate)];
  return null;
}

const dateRangeOptions = [
  { value: 'custom', label: 'Custom range' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last-7-days', label: 'Last 7 days' },
  { value: 'last-30-days', label: 'Last 30 days' },
  { value: 'this-week', label: 'This week (Mon-Sun)' },
  { value: 'this-week-to-date', label: 'This week-to-date' },
  { value: 'last-week', label: 'Last week' },
  { value: 'last-week-to-date', label: 'Last week-to-date' },
  { value: 'this-month', label: 'This month' },
  { value: 'this-month-to-date', label: 'This month-to-date' },
  { value: 'last-month', label: 'Last month' },
  { value: 'last-month-to-date', label: 'Last month-to-date' },
  { value: 'this-quarter', label: 'This quarter' },
  { value: 'this-quarter-to-date', label: 'This quarter-to-date' },
  { value: 'last-quarter', label: 'Last quarter' },
  { value: 'last-quarter-to-date', label: 'Last quarter-to-date' },
  { value: 'this-year', label: 'This year' },
  { value: 'this-year-to-date', label: 'This year-to-date' },
  { value: 'last-year', label: 'Last year' },
  { value: 'last-year-to-date', label: 'Last year-to-date' }
];

function PnlItemPicker({ items, value, onChange }) {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const selected = new Set(value);
  const matches = items.filter((item) => !selected.has(item._id) && `${item.code} ${item.name}`.toLowerCase().includes(search.trim().toLowerCase()));
  const add = (item) => { onChange([...value, item._id]); setSearch(''); setOpen(false); };
  const remove = (id) => onChange(value.filter((itemId) => itemId !== id));
  const selectedItems = value.map((id) => items.find((item) => item._id === id)).filter(Boolean);

  return <div className="relative">
    <label className="mb-1.5 block text-sm font-medium text-slate-700">P&amp;L items</label>
    <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1.5 focus-within:border-blue-400">
      {selectedItems.map((item) => <span key={item._id} className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-1 text-xs text-blue-700">{item.name}<button type="button" aria-label={`Remove ${item.name}`} onClick={() => remove(item._id)} className="rounded p-0.5 hover:bg-blue-100"><X size={12}/></button></span>)}
      <input value={search} onFocus={() => setOpen(true)} onChange={(event) => { setSearch(event.target.value); setOpen(true); }} onKeyDown={(event) => { if (event.key === 'Enter' && matches[0]) { event.preventDefault(); add(matches[0]); } if (event.key === 'Escape') setOpen(false); }} placeholder={selectedItems.length ? 'Add another item…' : 'Search P&L items…'} className="min-w-32 flex-1 border-0 bg-transparent px-2 py-1 text-sm outline-none placeholder:text-slate-400"/>
    </div>
    {open && <div className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
      {matches.length ? matches.map((item) => <button key={item._id} type="button" onClick={() => add(item)} className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm hover:bg-blue-50"><span className="text-slate-700">{item.name}</span><span className="ml-3 text-xs text-slate-400">{item.code}</span></button>) : <div className="px-3 py-2 text-sm text-slate-400">No matching items</div>}
    </div>}
    {open && <button type="button" aria-label="Close P&L item list" className="fixed inset-0 z-10 cursor-default" onClick={() => setOpen(false)}/>}
  </div>;
}

export default function ReportsPage() {
  const { currency } = useSettings();
  const cash = (value) => formatMoney(value, currency);
  const [filters, setFilters] = useState({ company: '', sbClass: '' });
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [dateRangePreset, setDateRangePreset] = useState('all');
  const [companies, setCompanies] = useState([]);
  const [subCompanies, setSubCompanies] = useState([]);
  const [pnlItems, setPnlItems] = useState([]);
  const [selectedPnlItems, setSelectedPnlItems] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [subCompaniesLoading, setSubCompaniesLoading] = useState(false);

  useEffect(() => {
    Promise.all([api.get('/companies?limit=100'), api.get('/account-categories?limit=100')])
      .then(([companyResponse, categoriesResponse]) => {
        setCompanies(payload(companyResponse));
        setPnlItems(payload(categoriesResponse).filter((item) => !genericBucketCodes.has(String(item.code || '').toUpperCase())));
      })
      .catch((error) => toast.error(error.userMessage));
  }, []);

  useEffect(() => {
    if (!filters.company) { setSubCompanies([]); setSubCompaniesLoading(false); return undefined; }
    let active = true;
    setSubCompaniesLoading(true);
    api.get(`/companies/${filters.company}/sb-classes`)
      .then((response) => { if (active) setSubCompanies(payload(response)); })
      .catch((error) => { if (active) toast.error(error.userMessage); })
      .finally(() => { if (active) setSubCompaniesLoading(false); });
    return () => { active = false; };
  }, [filters.company]);

  const query = useMemo(() => ({
    ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)),
    ...periodRangeParams(dateFrom, dateTo)
  }), [filters, dateFrom, dateTo]);
  useEffect(() => {
    let active = true;
    setReport(null);
    setLoading(true);
    api.get('/reports', { params: query })
      .then((response) => { if (active) setReport(payload(response)); })
      .catch((error) => { if (active) toast.error(error.userMessage); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [query]);

  const update = (field) => (event) => {
    const value = event.target.value;
    if (field === 'company') { setSubCompanies([]); setSubCompaniesLoading(Boolean(value)); }
    setFilters((current) => ({ ...current, [field]: value, ...(field === 'company' ? { sbClass: '' } : {}) }));
  };
  const updateDate = (bound) => (value) => {
    setDateRangePreset('custom');
    if (bound === 'from') {
      setDateFrom(value);
      if (value && dateTo && value > dateTo) setDateTo(value);
      return;
    }
    setDateTo(value);
    if (value && dateFrom && value < dateFrom) setDateFrom(value);
  };
  const updateDateRangePreset = (event) => {
    const preset = event.target.value;
    if (!preset) {
      setDateRangePreset('all');
      setDateFrom('');
      setDateTo('');
      return;
    }
    setDateRangePreset(preset);
    if (preset === 'custom') return;
    const range = rangeForPreset(preset);
    if (range) { setDateFrom(range[0]); setDateTo(range[1]); }
  };
  const exportReport = async () => {
    try { await downloadFile('/export/pnl', 'pnl-report.xlsx', { ...query, mode: 'both', ...(selectedPnlItems.length ? { accountCategories: selectedPnlItems.join(',') } : {}) }); }
    catch (error) { toast.error(error.userMessage); }
  };

  const rowsByType = Object.fromEntries(types.map((type) => [type, new Map((report?.[type]?.pnlRows || []).map((row) => [row.key, row]))]));
  const statementRows = [];
  const seenRows = new Set();
  for (const type of types) for (const row of report?.[type]?.pnlRows || []) {
    if (!seenRows.has(row.key)) { statementRows.push(row); seenRows.add(row.key); }
  }
  let visibleRows = statementRows;
  if (selectedPnlItems.length) {
    const selectedIds = new Set(selectedPnlItems);
    const matchedRows = [];
    let pendingSection = null;
    let sectionAdded = false;
    for (const row of statementRows) {
      if (row.kind === 'section') { pendingSection = row; sectionAdded = false; continue; }
      if (!row.categoryIds?.some((id) => selectedIds.has(String(id)))) continue;
      if (pendingSection && !sectionAdded) { matchedRows.push(pendingSection); sectionAdded = true; }
      matchedRows.push(row);
    }
    visibleRows = matchedRows;
  }

  return <>
    <PageTitle title="Reports" description="Review and export the detailed P&L statement by company, sub-company, P&L item and period." action={<Button variant="outline" onClick={exportReport}><Download size={15}/> Export report</Button>}/>
    <Panel className="mb-4 p-4"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      <Select label="Company" value={filters.company} onChange={update('company')} placeholder="All companies" options={companies.map((company) => ({ value: company._id, label: company.name }))}/>
      <Select label="Sub-company" value={filters.sbClass} onChange={update('sbClass')} placeholder="All sub-companies" disabled={!filters.company || subCompaniesLoading} options={[{ value: 'none', label: 'Company-wide (no sub-company)' }, ...subCompanies.map((subCompany) => ({ value: subCompany._id, label: subCompany.name }))]}/>
      <Select label="Date range" value={dateRangePreset === 'all' ? '' : dateRangePreset} onChange={updateDateRangePreset} placeholder="All periods" options={dateRangeOptions}/>
      <CalendarDatePicker label="From date" value={dateFrom} onChange={updateDate('from')} placeholder="Beginning" allowClear/>
      <CalendarDatePicker label="To date" value={dateTo} onChange={updateDate('to')} placeholder="Current" allowClear/>
      <PnlItemPicker items={pnlItems} value={selectedPnlItems} onChange={setSelectedPnlItems}/>
    </div><p className="mt-2 text-xs text-slate-400">Date ranges filter whole months. Day-level filtering is unavailable because financial records are stored by month.</p></Panel>

    <Panel className="overflow-hidden"><div className="border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-semibold text-ink">Financial summary</h2><p className="mt-1 text-xs text-slate-400">Detailed P&L lines, subtotals and percentages. Accrued and Actual amounts are shown separately.</p></div>
      {loading ? <div className="py-16 text-center text-sm text-slate-400">Loading report…</div> : !visibleRows.length ? <div className="py-12 text-center text-sm text-slate-400">No P&amp;L items match this filter and period.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="w-[55%] px-5 py-3 text-left">P&amp;L details</th><th className="px-5 py-3 text-right">Accrued ({currency})</th><th className="px-5 py-3 text-right">Actual ({currency})</th></tr></thead><tbody>{visibleRows.map((row) => {
        if (row.kind === 'section') return <tr key={row.key} className="border-t border-slate-200 bg-slate-50"><td colSpan={3} className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{row.label}</td></tr>;
        const isStrong = ['net-income', 'gross-profit', 'operating-profit', 'profit-after-finance'].includes(row.key);
        const isTotal = row.kind === 'total' || isStrong;
        return <tr key={row.key} className={`${isTotal ? 'border-t border-slate-200' : 'border-t border-slate-100'} ${isStrong ? 'bg-blue-50/70' : 'hover:bg-slate-50/60'}`}>
          <td className={`px-5 py-2.5 ${isStrong ? 'font-semibold text-ink' : isTotal ? 'font-semibold text-slate-700' : 'text-slate-600'}`}>{row.label}</td>
          {types.map((type) => {
            const value = rowsByType[type].get(row.key)?.amount || '0.00';
            return <td key={type} className={`px-5 py-2.5 text-right tabular-nums ${isTotal ? 'font-semibold' : 'text-slate-600'} ${isStrong && Number(value) < 0 ? 'text-rose-600' : isStrong ? 'text-emerald-700' : ''}`}>
              {row.kind === 'percentage' ? `${value}%` : cash(value)}
            </td>;
          })}
        </tr>;
      })}</tbody></table></div>}
    </Panel>
  </>;
}
