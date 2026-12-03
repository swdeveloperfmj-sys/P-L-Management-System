import { Fragment, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, downloadFile, payload } from '../lib/api.js';
import { Button, Panel, Select } from '../components/Ui.jsx';
import CalendarDatePicker from '../components/CalendarDatePicker.jsx';
import ReportingMonthPicker from '../components/ReportingMonthPicker.jsx';
import ReportingYearPicker from '../components/ReportingYearPicker.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { formatMoney } from '../lib/format.js';
import { monthEndDate, monthStartDate, periodRangeParams } from '../lib/period-range.js';

const types = ['accrual', 'actual'];
const typeLabels = { accrual: 'PRED', actual: 'ACT' };
const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const genericBucketCodes = new Set(['REV', 'COS', 'OPEX', 'OINC', 'OEXP']);
const reportViews = [
  { value: 'summary', label: 'Summary' },
  { value: 'mom', label: 'MoM' },
  { value: 'yoy', label: 'YoY' },
  { value: 'accumulated', label: 'Accumulated' }
];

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
  { value: 'custom', label: 'Custom range' }, { value: 'today', label: 'Today' }, { value: 'yesterday', label: 'Yesterday' },
  { value: 'last-7-days', label: 'Last 7 days' }, { value: 'last-30-days', label: 'Last 30 days' },
  { value: 'this-week', label: 'This week (Mon-Sun)' }, { value: 'this-week-to-date', label: 'This week-to-date' },
  { value: 'last-week', label: 'Last week' }, { value: 'last-week-to-date', label: 'Last week-to-date' },
  { value: 'this-month', label: 'This month' }, { value: 'this-month-to-date', label: 'This month-to-date' },
  { value: 'last-month', label: 'Last month' }, { value: 'last-month-to-date', label: 'Last month-to-date' },
  { value: 'this-quarter', label: 'This quarter' }, { value: 'this-quarter-to-date', label: 'This quarter-to-date' },
  { value: 'last-quarter', label: 'Last quarter' }, { value: 'last-quarter-to-date', label: 'Last quarter-to-date' },
  { value: 'this-year', label: 'This year' }, { value: 'this-year-to-date', label: 'This year-to-date' },
  { value: 'last-year', label: 'Last year' }, { value: 'last-year-to-date', label: 'Last year-to-date' }
];

function centsOf(value) {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(value ?? '0').trim());
  if (!match) return 0n;
  const amount = BigInt(match[2]) * 100n + BigInt(((match[3] || '') + '00').slice(0, 2));
  return match[1] ? -amount : amount;
}

function moneyOf(cents) {
  const sign = cents < 0n ? '-' : '';
  const value = cents < 0n ? -cents : cents;
  return `${sign}${value / 100n}.${String(value % 100n).padStart(2, '0')}`;
}

function shiftFinancialYear(financialYear, offset) {
  const range = /^(\d{4})([-/])(\d{2,4})$/.exec(String(financialYear));
  if (!range) return String(Number(financialYear) + offset).padStart(4, '0');
  const start = String(Number(range[1]) + offset).padStart(4, '0');
  const end = range[3].length === 2
    ? String((Number(range[3]) + offset + 100) % 100).padStart(2, '0')
    : String(Number(range[3]) + offset).padStart(4, '0');
  return `${start}${range[2]}${end}`;
}

function previousMonth(period) {
  const month = Number(period.month);
  return month === 1
    ? { financialYear: shiftFinancialYear(period.financialYear, -1), month: '12' }
    : { ...period, month: String(month - 1) };
}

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

function periodLabel(period) {
  if (!period) return '';
  if (period.range) {
    const format = (part) => part ? `${monthNames[Number(part.month) - 1]} ${part.financialYear}` : '';
    const from = format(period.range.from);
    const to = format(period.range.to);
    if (from && to) return `${from} to ${to}`;
    if (from) return `${from} onward`;
    if (to) return `Through ${to}`;
  }
  if (period.annual) return String(period.financialYear);
  const month = monthNames[Number(period.month) - 1];
  return period.accumulated ? `January to ${month} ${period.financialYear}` : `${month} ${period.financialYear}`;
}

export default function ReportsPage() {
  const { currency } = useSettings();
  const cash = (value) => formatMoney(value, currency);
  const now = new Date();
  const [view, setView] = useState('summary');
  const [series, setSeries] = useState('both');
  const [filters, setFilters] = useState({ company: '', sbClass: '' });
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [accumulatedFrom, setAccumulatedFrom] = useState(() => monthStartDate(now.getFullYear(), 1));
  const [accumulatedTo, setAccumulatedTo] = useState(() => dateValue(now));
  const [dateRangePreset, setDateRangePreset] = useState('all');
  const [periodOne, setPeriodOne] = useState({ financialYear: String(now.getFullYear()), month: String(now.getMonth() + 1) });
  const [periodTwo, setPeriodTwo] = useState(() => previousMonth({ financialYear: String(now.getFullYear()), month: String(now.getMonth() + 1) }));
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
    ...(view === 'summary' ? periodRangeParams(dateFrom, dateTo) : view === 'accumulated' ? periodRangeParams(accumulatedFrom, accumulatedTo) : view === 'yoy' ? {
      financialYear: periodOne.financialYear,
      month: '12',
      annual: 'true',
      comparisonFinancialYear: periodTwo.financialYear
    } : view === 'mom' ? {
      ...periodOne,
      ...{
        comparisonFinancialYear: periodTwo.financialYear,
        comparisonMonth: periodTwo.month
      }
    } : periodOne)
  }), [filters, view, dateFrom, dateTo, accumulatedFrom, accumulatedTo, periodOne, periodTwo]);

  useEffect(() => {
    if ((view === 'mom' && (!periodOne.financialYear || !periodOne.month || !periodTwo.financialYear || !periodTwo.month))
      || (view === 'yoy' && (!periodOne.financialYear || !periodTwo.financialYear))
      || (view === 'accumulated' && (!accumulatedFrom || !accumulatedTo))) return undefined;
    let active = true;
    setReport(null);
    setLoading(true);
    const path = view === 'summary' ? '/reports' : '/reports/comparison';
    const params = view === 'summary' ? query : { ...query, view };
    api.get(path, { params })
      .then((response) => { if (active) setReport(payload(response)); })
      .catch((error) => { if (active) toast.error(error.userMessage); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [query, view, periodOne, periodTwo, accumulatedFrom, accumulatedTo]);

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
  const updateAccumulatedDate = (bound) => (value) => {
    if (bound === 'from') {
      setAccumulatedFrom(value);
      if (value && accumulatedTo && value > accumulatedTo) setAccumulatedTo(value);
      return;
    }
    setAccumulatedTo(value);
    if (value && accumulatedFrom && value < accumulatedFrom) setAccumulatedFrom(value);
  };
  const updateDateRangePreset = (event) => {
    const preset = event.target.value;
    if (!preset) { setDateRangePreset('all'); setDateFrom(''); setDateTo(''); return; }
    setDateRangePreset(preset);
    if (preset === 'custom') return;
    const range = rangeForPreset(preset);
    if (range) { setDateFrom(range[0]); setDateTo(range[1]); }
  };
  const changeView = (nextView) => {
    if (nextView === view) return;
    let latestPeriod = view === 'mom' || view === 'yoy' ? periodTwo : periodOne;
    if (view === 'accumulated') {
      const endPeriod = /^(\d{4})-(\d{2})-\d{2}$/.exec(accumulatedTo || '');
      if (endPeriod) latestPeriod = { financialYear: endPeriod[1], month: String(Number(endPeriod[2])) };
    }
    if (nextView !== 'summary' && view === 'summary') {
      const periodDate = dateTo || dateFrom;
      const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(periodDate || '');
      if (match) latestPeriod = { financialYear: match[1], month: String(Number(match[2])) };
    }
    if (nextView === 'summary') setPeriodOne(latestPeriod);
    else if (nextView === 'mom') {
      setPeriodOne(previousMonth(latestPeriod));
      setPeriodTwo(latestPeriod);
    } else if (nextView === 'yoy') {
      setPeriodOne({ ...latestPeriod, financialYear: shiftFinancialYear(latestPeriod.financialYear, -1) });
      setPeriodTwo(latestPeriod);
    } else if (nextView === 'accumulated') {
      setPeriodOne(latestPeriod);
      setAccumulatedFrom(monthStartDate(latestPeriod.financialYear, 1));
      setAccumulatedTo(monthEndDate(latestPeriod.financialYear, Number(latestPeriod.month)));
    }
    setView(nextView);
  };
  const exportReport = async () => {
    try {
      const accountCategories = selectedPnlItems.length ? { accountCategories: selectedPnlItems.join(',') } : {};
      if (view === 'summary') await downloadFile('/export/pnl', 'pnl-report.xlsx', { ...query, mode: 'both', ...accountCategories });
      else {
        const firstLabel = `${periodOne.financialYear}-${periodOne.month}`.replace(/[^a-zA-Z0-9_-]/g, '-');
        const secondLabel = `${periodTwo.financialYear}-${periodTwo.month}`.replace(/[^a-zA-Z0-9_-]/g, '-');
        const filename = view === 'mom' || view === 'yoy'
          ? view === 'yoy'
            ? `pnl-yoy-${periodOne.financialYear}-vs-${periodTwo.financialYear}.xlsx`
            : `pnl-mom-${firstLabel}-vs-${secondLabel}.xlsx`
          : view === 'accumulated'
            ? `pnl-accumulated-${`${accumulatedFrom}-to-${accumulatedTo}`.replace(/[^a-zA-Z0-9_-]/g, '-')}.xlsx`
          : `pnl-${view}-${firstLabel}.xlsx`;
        await downloadFile('/export/pnl-comparison', filename, { ...query, view, series, ...accountCategories });
      }
    } catch (error) { toast.error(error.userMessage); }
  };

  const currentData = view === 'summary' ? report : report?.current;
  const comparisonData = view === 'summary' ? null : report?.comparison;
  const rowsFor = (data, type) => new Map((data?.[type]?.pnlRows || []).map((row) => [row.key, row]));
  const currentRowsByType = Object.fromEntries(types.map((type) => [type, rowsFor(currentData, type)]));
  const comparisonRowsByType = Object.fromEntries(types.map((type) => [type, rowsFor(comparisonData, type)]));
  const statementRows = [];
  const seenRows = new Set();
  for (const type of types) for (const row of [...(currentData?.[type]?.pnlRows || []), ...(comparisonData?.[type]?.pnlRows || [])]) {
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

  const manualComparison = view === 'mom' || view === 'yoy';
  const reportDescription = view === 'mom' ? 'Compare any two selected months. Variation is Month 2 minus Month 1.'
    : view === 'yoy' ? 'Compare the full-year totals for two selected financial years. Variation is Year 2 minus Year 1.'
      : view === 'accumulated' ? 'Compare the selected date range with the same period last year.'
          : 'Detailed P&L lines, subtotals and percentages. Predicted and Actual amounts are shown separately.';
  const comparisonLabels = report ? {
    current: periodLabel(report.currentPeriod),
    previous: periodLabel(report.comparisonPeriod)
  } : { current: '', previous: '' };
  const selectedTypes = view === 'summary' || series === 'both' ? types : [series];
  const comparisonColCount = view === 'summary' ? types.length : selectedTypes.length * 3;
  const amountFor = (map, key) => map.get(key)?.amount || '0.00';
  const signedVariation = (value, percentageRow) => {
    if (percentageRow) return (value > 0n ? '+' : '') + moneyOf(value) + ' pp';
    return (value > 0n ? '+' : '') + cash(moneyOf(value));
  };
  const chartMetrics = [
    { key: 'net-income', label: 'Net sales' },
    { key: 'gross-profit', label: 'Gross profit' },
    { key: 'operating-profit', label: 'Operating profit' },
    { key: 'profit-after-finance', label: 'After finance' }
  ];
  const comparisonChartData = Object.fromEntries(types.map((type) => [type, chartMetrics.map((metric) => ({
    label: metric.label,
    first: Number(currentRowsByType[type].get(metric.key)?.amount || 0),
    second: Number(comparisonRowsByType[type].get(metric.key)?.amount || 0)
  }))]));
  return <>
    <div role="tablist" aria-label="Report view" className="mb-4 flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-panel">
      {reportViews.map((tab) => <button key={tab.value} type="button" role="tab" aria-selected={view === tab.value} onClick={() => changeView(tab.value)} className={`shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition ${view === tab.value ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-800'}`}>{tab.label}</button>)}
    </div>

    <Panel className="mb-4 p-4"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      <Select label="Company" value={filters.company} onChange={update('company')} placeholder="All companies" options={companies.map((company) => ({ value: company._id, label: company.name }))}/>
      <Select label="Sub-company" value={filters.sbClass} onChange={update('sbClass')} placeholder="All sub-companies" disabled={!filters.company || subCompaniesLoading} options={[{ value: 'none', label: 'Company-wide (no sub-company)' }, ...subCompanies.map((subCompany) => ({ value: subCompany._id, label: subCompany.name }))]}/>
      {view === 'summary' ? <>
        <Select label="Date range" value={dateRangePreset === 'all' ? '' : dateRangePreset} onChange={updateDateRangePreset} placeholder="All periods" options={dateRangeOptions}/>
        <CalendarDatePicker label="From date" value={dateFrom} onChange={updateDate('from')} placeholder="Beginning" allowClear/>
        <CalendarDatePicker label="To date" value={dateTo} onChange={updateDate('to')} placeholder="Current" allowClear/>
      </> : view === 'mom' ? <>
        <ReportingMonthPicker label="Month 1" financialYear={periodOne.financialYear} month={periodOne.month} onChange={setPeriodOne}/>
        <ReportingMonthPicker label="Month 2" financialYear={periodTwo.financialYear} month={periodTwo.month} onChange={setPeriodTwo}/>
      </> : view === 'yoy' ? <>
        <ReportingYearPicker label="Year 1" value={periodOne.financialYear} onChange={(financialYear) => setPeriodOne((current) => ({ ...current, financialYear }))}/>
        <ReportingYearPicker label="Year 2" value={periodTwo.financialYear} onChange={(financialYear) => setPeriodTwo((current) => ({ ...current, financialYear }))}/>
      </> : <>
        <CalendarDatePicker label="From date" value={accumulatedFrom} onChange={updateAccumulatedDate('from')}/>
        <CalendarDatePicker label="To date" value={accumulatedTo} onChange={updateAccumulatedDate('to')}/>
      </>}
      <PnlItemPicker items={pnlItems} value={selectedPnlItems} onChange={setSelectedPnlItems}/>
    </div>
      {view === 'summary'
        ? <p className="mt-2 text-xs text-slate-400">Date ranges filter whole months. Day-level filtering is unavailable because financial records are stored by month.</p>
        : <p className="mt-2 text-xs text-slate-400">{reportDescription} {manualComparison ? (view === 'yoy' ? "Selected years: " + periodOne.financialYear + " and " + periodTwo.financialYear + ". Positive variations are green; negative variations are red." : "Selected: " + periodLabel(periodOne) + " and " + periodLabel(periodTwo) + ". Positive variations are green; negative variations are red.") : "Period: " + (comparisonLabels.current || periodLabel({ ...periodOne, accumulated: true })) + (comparisonLabels.previous ? " Compared with " + comparisonLabels.previous : "")}</p>}
    </Panel>

    {view !== 'summary' && report && currentData && comparisonData && <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
      {selectedTypes.map((type) => <Panel key={type} className="overflow-hidden p-4 sm:p-5">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <p className={`text-xs font-semibold uppercase tracking-[.12em] ${type === 'accrual' ? 'text-blue-700' : 'text-emerald-700'}`}>{type === 'accrual' ? 'Predicted' : 'Actual'}</p>
            <h3 className="mt-1 text-sm font-semibold text-ink">P&amp;L highlights</h3>
          </div>
          <div className="max-w-[60%] text-right text-[11px] leading-5 text-slate-400">{comparisonLabels.current} <span className="px-1 text-slate-300">vs</span> {comparisonLabels.previous}</div>
        </div>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={comparisonChartData[type]} margin={{ top: 8, right: 8, left: 0, bottom: 2 }} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke="#edf1f6"/>
            <XAxis dataKey="label" interval={0} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#64748b' }} tickMargin={10}/>
            <YAxis reversed tickFormatter={(value) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value)} tickLine={false} axisLine={false} width={48} tick={{ fontSize: 10, fill: '#94a3b8' }}/>
            <Tooltip formatter={(value, name) => [cash(Number(value).toFixed(2)), name]} contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', boxShadow: '0 12px 24px rgba(15, 23, 42, 0.10)' }} labelStyle={{ color: '#334155', fontWeight: 600 }} itemStyle={{ fontSize: 12 }}/>
            <Legend verticalAlign="top" align="right" height={30} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, color: '#64748b' }}/>
            <Bar dataKey="first" name={comparisonLabels.current || 'Period 1'} fill="#60a5fa" radius={[4, 4, 0, 0]} maxBarSize={28}/>
            <Bar dataKey="second" name={comparisonLabels.previous || 'Period 2'} fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={28}/>
          </BarChart>
        </ResponsiveContainer>
      </Panel>)}
    </div>}

    <div className="mb-4 flex flex-wrap items-center gap-2">
      {view !== 'summary' && <>
        <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Show series</span>
        {['both', 'accrual', 'actual'].map((item) => <button key={item} type="button" onClick={() => setSeries(item)} aria-pressed={series === item} className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${series === item ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'}`}>{item === 'both' ? 'PRED + ACT' : typeLabels[item]}</button>)}
      </>}
      <Button className="ml-auto shrink-0" variant="outline" onClick={exportReport}><Download size={15}/> Export report</Button>
    </div>

    <Panel className="overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-semibold text-ink">{view === 'summary' ? 'Financial summary' : view === 'mom' ? 'Month over Month' : view === 'yoy' ? 'Year over Year' : 'Accumulated comparison'}</h2><p className="mt-1 text-xs text-slate-400">{reportDescription}</p></div>
      {loading ? <div className="py-16 text-center text-sm text-slate-400">Loading report…</div>
        : !visibleRows.length ? <div className="py-12 text-center text-sm text-slate-400">No P&amp;L items match this filter and period.</div>
          : <div className="overflow-x-auto"><table className={view === 'summary' ? 'w-full min-w-[680px] text-sm' : 'w-full min-w-[900px] text-sm'}>
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>
              <th className="w-[36%] px-5 py-3 text-left">P&amp;L details</th>
              {view === 'summary' ? <><th className="px-5 py-3 text-right">Predicted ({currency})</th><th className="px-5 py-3 text-right">Actual ({currency})</th></> : selectedTypes.flatMap((type) => [
                <th key={type + '-first'} className="px-5 py-3 text-right">{typeLabels[type]} {manualComparison ? (view === 'yoy' ? 'Year 1' : 'Month 1') : 'Current'}<br/><span className="font-normal normal-case">{comparisonLabels.current}</span></th>,
                <th key={type + '-second'} className="px-5 py-3 text-right">{typeLabels[type]} {manualComparison ? (view === 'yoy' ? 'Year 2' : 'Month 2') : 'Comparison'}<br/><span className="font-normal normal-case">{comparisonLabels.previous}</span></th>,
                <th key={type + '-variation'} className="px-5 py-3 text-right">{typeLabels[type]} Variation<br/><span className="font-normal normal-case">{manualComparison ? (view === 'yoy' ? 'Year 2 minus Year 1' : 'Month 2 minus Month 1') : 'Current minus Comparison'}</span></th>
              ])}
            </tr></thead>
            <tbody>{visibleRows.map((row) => {
              if (row.kind === 'section') return <tr key={row.key} className="border-t border-slate-200 bg-slate-50"><td colSpan={comparisonColCount + 1} className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{row.label}</td></tr>;
              const isStrong = ['net-income', 'gross-profit', 'operating-profit', 'profit-after-finance'].includes(row.key);
              const isTotal = row.kind === 'total' || isStrong;
              const cellClass = `${isTotal ? 'font-semibold' : 'text-slate-600'} ${isStrong ? 'bg-blue-50/70' : ''}`;
              const currentValue = (type) => amountFor(currentRowsByType[type], row.key);
              const previousValue = (type) => amountFor(comparisonRowsByType[type], row.key);
              return <tr key={row.key} className={`${isTotal ? 'border-t border-slate-200' : 'border-t border-slate-100'} ${isStrong ? 'bg-blue-50/70' : 'hover:bg-slate-50/60'}`}>
                <td className={`px-5 py-2.5 ${isStrong ? 'font-semibold text-ink' : isTotal ? 'font-semibold text-slate-700' : 'text-slate-600'}`}>{row.label}</td>
                {view === 'summary' && types.map((type) => <td key={type} className={`px-5 py-2.5 text-right tabular-nums ${cellClass}`}>{row.kind === 'percentage' ? `${currentValue(type)}%` : cash(currentValue(type))}</td>)}
                {view !== 'summary' && selectedTypes.map((type) => {
                  const first = currentValue(type);
                  const second = previousValue(type);
                  const variation = manualComparison
                    ? centsOf(second) - centsOf(first)
                    : centsOf(first) - centsOf(second);
                  const variationColor = variation > 0n ? 'text-emerald-700' : variation < 0n ? 'text-rose-700' : 'text-slate-500';
                  return <Fragment key={type}>
                    <td key={type + '-first'} className={'px-5 py-2.5 text-right tabular-nums ' + cellClass}>{row.kind === 'percentage' ? first + '%' : cash(first)}</td>
                    <td key={type + '-second'} className={'px-5 py-2.5 text-right tabular-nums ' + cellClass}>{row.kind === 'percentage' ? second + '%' : cash(second)}</td>
                    <td key={type + '-variation'} className={'px-5 py-2.5 text-right tabular-nums font-semibold ' + variationColor}>{signedVariation(variation, row.kind === 'percentage')}</td>
                  </Fragment>;
                })}
              </tr>;
            })}</tbody>
          </table></div>}
    </Panel>
  </>;
}
