import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronRight, Download, Lock, Printer, Unlock } from 'lucide-react';
import { toast } from 'sonner';
import { api, downloadFile, payload } from '../lib/api.js';
import { downloadProfitAndLossPdf } from '../lib/pdf.js';
import PageTitle from '../components/PageTitle.jsx';
import { Button, EmptyState, Panel, Select } from '../components/Ui.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { formatMoney } from '../lib/format.js';

const monthOptions = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const genericBucketCodes = new Set(['REV', 'COS', 'OPEX', 'OINC', 'OEXP']);
const financialYearPattern = /^(?:\d{4}|\d{4}[-/]\d{2,4})$/;

function ReportingPeriodPicker({ financialYear, month, onYearChange, onMonthChange, disabled }) {
  const [open, setOpen] = useState(false);
  const pickerRef = useRef(null);
  const selectedMonth = Number(month);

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

  return <div ref={pickerRef} className="relative block text-sm">
    <span className="mb-1.5 block font-medium text-slate-700">Reporting period</span>
    <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((current) => !current)} disabled={disabled} className="flex min-h-[42px] w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-ink transition hover:border-blue-300 disabled:cursor-not-allowed disabled:opacity-60">
      <span className="flex min-w-0 items-center gap-2"><CalendarDays size={17} className="shrink-0 text-blue-600"/><span className="truncate">{monthOptions[selectedMonth - 1] || 'Choose month'} · {financialYear || 'Choose financial year'}</span></span>
      <ChevronDown size={16} className="shrink-0 text-slate-400"/>
    </button>
    {open && <div role="dialog" aria-label="Select reporting period" className="absolute left-0 top-full z-20 mt-2 w-full min-w-[290px] rounded-xl border border-slate-200 bg-white p-4 shadow-xl sm:w-[340px]">
      <div className="mb-3 flex items-center gap-2"><CalendarDays size={17} className="text-blue-600"/><div><div className="text-sm font-semibold text-ink">Choose reporting period</div><div className="text-xs text-slate-400">Select a financial year and month.</div></div></div>
      <label className="mb-3 block text-xs font-medium text-slate-600">Financial year
        <input autoFocus value={financialYear} onChange={onYearChange} placeholder="2026 or 2025-26" disabled={disabled} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-ink placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"/>
      </label>
      <div className="grid grid-cols-3 gap-2" aria-label="Months">
        {monthOptions.map((name, index) => <button key={name} type="button" onClick={() => { onMonthChange(String(index + 1)); setOpen(false); }} className={`rounded-lg border px-2 py-2 text-xs font-medium transition ${selectedMonth === index + 1 ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{name.slice(0, 3)}</button>)}
      </div>
    </div>}
  </div>;
}

function valuesFrom(data, categories) {
  const result = {};
  for (const category of categories) {
    const id = String(category._id);
    const accrual = data?.accrual?.categories?.find((item) => String(item.id) === id);
    const actual = data?.actual?.categories?.find((item) => String(item.id) === id);
    result[id] = { accrual: accrual?.amount ?? '', actual: actual?.amount ?? '' };
  }
  return result;
}

export default function PnlPage() {
  const { currency } = useSettings();
  const currencyFormat = (value) => formatMoney(value, currency);
  const [filters, setFilters] = useState({ company: '', sbClass: '', financialYear: String(new Date().getFullYear()), month: String(new Date().getMonth() + 1) });
  const [companies, setCompanies] = useState([]);
  const [subCompanies, setSubCompanies] = useState([]);
  const [subCompaniesLoading, setSubCompaniesLoading] = useState(false);
  const [categories, setCategories] = useState([]);
  const [lookupsLoading, setLookupsLoading] = useState(true);
  const [lockedFilters, setLockedFilters] = useState(null);
  const [data, setData] = useState(null);
  const [values, setValues] = useState({});
  const [expanded, setExpanded] = useState({});
  const [details, setDetails] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const locked = Boolean(lockedFilters);
  const entryCategories = useMemo(() => categories.filter((category) => !genericBucketCodes.has(String(category.code || '').toUpperCase())), [categories]);

  useEffect(() => {
    Promise.all([api.get('/companies?limit=100'), api.get('/account-categories?limit=100')])
      .then(([companyResponse, categoryResponse]) => {
        setCompanies(payload(companyResponse).filter((company) => company.isActive !== false));
        setCategories(payload(categoryResponse).filter((category) => category.isActive !== false));
      })
      .catch((error) => toast.error(error.userMessage))
      .finally(() => setLookupsLoading(false));
  }, []);

  useEffect(() => {
    if (!filters.company) {
      setSubCompanies([]);
      setSubCompaniesLoading(false);
      setFilters((current) => current.sbClass ? { ...current, sbClass: '' } : current);
      return undefined;
    }
    let active = true;
    setSubCompaniesLoading(true);
    api.get(`/companies/${filters.company}/sb-classes`)
      .then((response) => {
        if (!active) return;
        const available = payload(response).filter((subCompany) => subCompany.isActive !== false);
        setSubCompanies(available);
        setFilters((current) => current.company === filters.company
          ? { ...current, sbClass: available.length ? '' : 'none' }
          : current);
      })
      .catch((error) => { if (active) toast.error(error.userMessage); })
      .finally(() => { if (active) setSubCompaniesLoading(false); });
    return () => { active = false; };
  }, [filters.company]);

  useEffect(() => {
    if (!lockedFilters) return undefined;
    let active = true;
    setLoading(true);
    api.get('/pnl', { params: { ...lockedFilters, mode: 'both' } })
      .then((response) => {
        if (!active) return;
        const statement = payload(response);
        setData(statement);
        setValues(valuesFrom(statement, entryCategories));
        setExpanded({});
        setDetails({});
      })
      .catch((error) => { if (active) toast.error(error.userMessage); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [lockedFilters, entryCategories, refreshKey]);

  const updateFilter = (field) => (event) => {
    const value = event.target.value;
    if (field === 'company') {
      setSubCompanies([]);
      setSubCompaniesLoading(Boolean(value));
    }
    setFilters((current) => ({ ...current, [field]: value, ...(field === 'company' ? { sbClass: '' } : {}) }));
  };
  const lockDetails = () => {
    if (!filters.company) return toast.error('Choose a company first.');
    if (!filters.sbClass) return toast.error('Choose a sub-company or Company-wide first.');
    if (!financialYearPattern.test(filters.financialYear.trim())) return toast.error('Enter a financial year such as 2026 or 2026-27.');
    if (!filters.month) return toast.error('Choose a month first.');
    setData(null);
    setValues({});
    setLockedFilters({ ...filters, financialYear: filters.financialYear.trim(), month: Number(filters.month) });
  };
  const unlockDetails = () => {
    setLockedFilters(null);
    setData(null);
    setValues({});
    setExpanded({});
    setDetails({});
  };

  const saveStatement = async () => {
    if (!lockedFilters) return;
    for (const category of entryCategories) {
      const entry = values[category._id] || {};
      for (const type of ['accrual', 'actual']) {
        const amount = String(entry[type] ?? '').trim();
        if (amount && !/^-?\d{1,14}(?:\.\d{1,2})?$/.test(amount)) return toast.error(`Enter a valid amount for ${category.name} (${type === 'accrual' ? 'ACC' : 'ACT'}).`);
      }
    }
    setSaving(true);
    try {
      const lines = (type) => entryCategories.map((category) => ({ accountCategory: category._id, amount: values[category._id]?.[type] ?? '' }));
      await api.post('/pnl/entries', { ...lockedFilters, accrual: lines('accrual'), actual: lines('actual') });
      toast.success('ACC and ACT values saved.');
      setRefreshKey((value) => value + 1);
    } catch (error) { toast.error(error.userMessage); }
    finally { setSaving(false); }
  };

  const updateValue = (categoryId, type) => (event) => setValues((current) => ({
    ...current,
    [categoryId]: { ...(current[categoryId] || {}), [type]: event.target.value }
  }));
  const exportStatement = async () => {
    if (!lockedFilters) return;
    try { await downloadFile('/export/pnl', 'profit-and-loss.xlsx', { ...lockedFilters, mode: 'both' }); }
    catch (error) { toast.error(error.userMessage); }
  };

  const toggleDetails = async (row) => {
    if (expanded[row.key]) { setExpanded((old) => ({ ...old, [row.key]: false })); return; }
    setExpanded((old) => ({ ...old, [row.key]: true }));
    try {
      const types = ['accrual', 'actual'];
      const loaded = await Promise.all(types.map(async (type) => {
        const typeRow = data?.[type]?.pnlRows?.find((item) => item.key === row.key);
        const responses = await Promise.all((typeRow?.categoryIds || []).map((accountCategory) => api.get('/pnl/details', { params: { ...lockedFilters, type, accountCategory } })));
        return [type, responses.flatMap(payload)];
      }));
      setDetails((old) => ({ ...old, [row.key]: Object.fromEntries(loaded) }));
    } catch (error) { toast.error(error.userMessage); }
  };

  const displayRows = [];
  const seenRows = new Set();
  for (const type of ['accrual', 'actual']) for (const row of data?.[type]?.pnlRows || []) {
    if (!seenRows.has(row.key)) { displayRows.push(row); seenRows.add(row.key); }
  }
  const selectedCompany = companies.find((company) => company._id === lockedFilters?.company);
  const selectedSubCompany = subCompanies.find((subCompany) => subCompany._id === lockedFilters?.sbClass);
  const rowsByType = Object.fromEntries(['accrual', 'actual'].map((type) => [
    type,
    new Map((data?.[type]?.pnlRows || []).map((row) => [row.key, row]))
  ]));
  const pdfRows = displayRows.map((row) => ({
    ...row,
    accrual: rowsByType.accrual.get(row.key)?.amount ?? '0.00',
    actual: rowsByType.actual.get(row.key)?.amount ?? '0.00'
  }));
  const exportPdf = () => {
    if (!lockedFilters || !data || loading || !selectedCompany) return;
    const yearLabel = lockedFilters.financialYear.replace(/[^a-zA-Z0-9_-]/g, '-');
    const monthLabel = monthOptions[Number(lockedFilters.month) - 1];
    const companyLabel = (selectedCompany.code || selectedCompany.name).replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase();
    try {
      downloadProfitAndLossPdf({
        rows: pdfRows,
        companies: [selectedCompany],
        subCompany: selectedSubCompany?.name || 'Company-wide (no sub-company)',
        consolidated: false,
        financialYear: lockedFilters.financialYear,
        month: monthLabel,
        currency,
        filename: `profit-and-loss-${companyLabel}-${yearLabel}-${monthLabel.toLowerCase()}.pdf`
      });
    } catch (error) { toast.error(error.message || 'Could not create the PDF.'); }
  };

  return <>
    <PageTitle title="P&L Statement" description="Select a company and sub-company, choose a period, then enter ACC and ACT amounts." action={<div className="no-print flex gap-2"><Button variant="outline" onClick={() => window.print()} disabled={!locked}><Printer size={15}/> Print</Button><Button variant="outline" onClick={exportPdf} disabled={!locked || loading || !data}><Download size={15}/> Download PDF</Button><Button variant="outline" onClick={exportStatement} disabled={!locked}><Download size={15}/> Excel export</Button></div>}/>
    <Panel className="no-print mb-4 p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1.3fr_1.3fr] lg:items-end">
        <Select label="Company" value={filters.company} onChange={updateFilter('company')} placeholder="Select company" disabled={locked || lookupsLoading} options={companies.map((company) => ({ value: company._id, label: company.name }))}/>
        <Select label="Sub-company" value={filters.sbClass} onChange={updateFilter('sbClass')} placeholder="Choose sub-company" disabled={locked || !filters.company || subCompaniesLoading} options={[{ value: 'none', label: 'Company-wide (no sub-company)' }, ...subCompanies.map((subCompany) => ({ value: subCompany._id, label: subCompany.name }))]}/>
        <ReportingPeriodPicker financialYear={filters.financialYear} month={filters.month} onYearChange={updateFilter('financialYear')} onMonthChange={(value) => setFilters((current) => ({ ...current, month: value }))} disabled={locked}/>
      </div>
      <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-500">{locked ? <>Period locked for <strong>{selectedCompany?.name}</strong> · <strong>{selectedSubCompany?.name || 'Company-wide'}</strong> · {monthOptions[Number(lockedFilters.month) - 1]} {lockedFilters.financialYear}. ACC and ACT fields are below.</> : 'Choose a company and sub-company, financial year and month, then open the ACC and ACT fields below.'}</p>
        {locked
          ? <Button type="button" variant="outline" className="min-h-11 min-w-44 shrink-0" onClick={unlockDetails}><Unlock size={16}/><span>Change period</span></Button>
          : <Button type="button" className="min-h-11 min-w-52 shrink-0 bg-blue-700 px-5 text-base font-semibold shadow-md hover:bg-blue-800" onClick={lockDetails}><Lock size={17}/><span>Lock details &amp; continue</span></Button>}
      </div>
    </Panel>

    {!locked ? <Panel><EmptyState title="Choose and lock a reporting period" description="Select the company and sub-company, choose the financial year and month from the calendar, then click Lock details to load the P&L input lines."/></Panel> : <>
      <Panel className="no-print mb-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div><h2 className="text-sm font-semibold text-ink">Enter P&L values</h2><p className="mt-1 text-xs text-slate-400">Enter the detail lines below. ACC and ACT are saved separately; calculated totals appear in the statement.</p></div>
        </div>
        {!entryCategories.length ? <EmptyState title="P&L fields are not set up" description="Run npm run seed from the project folder to add the workbook P&L lines."/> : <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="w-[55%] px-5 py-3 text-left">P&L field</th><th className="px-5 py-3 text-right">ACC ({currency})</th><th className="px-5 py-3 text-right">ACT ({currency})</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{entryCategories.map((category) => <tr key={category._id} className="hover:bg-slate-50/60">
              <td className="px-5 py-2.5 text-slate-600">{category.name}</td>
              {['accrual', 'actual'].map((type) => <td key={type} className="px-5 py-2"><input type="text" inputMode="decimal" value={values[category._id]?.[type] ?? ''} onChange={updateValue(category._id, type)} placeholder="0.00" aria-label={`${category.name} ${type === 'accrual' ? 'ACC' : 'ACT'} amount`} disabled={loading || saving || !data} className="w-full max-w-[220px] rounded-md border border-slate-200 bg-white px-3 py-2 text-right tabular-nums placeholder:text-slate-300 focus:border-blue-400 focus:outline-none disabled:bg-slate-50"/></td>)}
            </tr>)}</tbody>
          </table>
        </div>}
        <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs text-slate-400">Leave a line empty when there is no amount. Cost and expense amounts are entered as positive values; credits can be negative.</div>
        <div className="flex justify-end border-t border-slate-100 px-5 py-4">
          <Button onClick={saveStatement} disabled={saving || loading || !data || !entryCategories.length}>{saving ? 'SAVING...' : 'SAVE'}</Button>
        </div>
      </Panel>

      <Panel className="print-card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4"><div className="text-center">
          <div className="text-xs font-semibold uppercase tracking-[.17em] text-blue-600">Profit and Loss</div>
          <h2 className="mt-1 text-lg font-semibold text-ink">{selectedCompany?.name || 'Company'} · {selectedSubCompany?.name || 'Company-wide'} · {lockedFilters.financialYear}</h2>
          <p className="mt-1 text-xs text-slate-400">{monthOptions[Number(lockedFilters.month) - 1]} · {currency}</p>
        </div></div>
        {loading && !data ? <div className="px-5 py-16 text-center text-sm text-slate-400">Loading statement…</div> : !data ? <EmptyState title="No statement data" description="The statement could not be loaded for this company and month."/> : <div className="overflow-x-auto">
          <table className="w-full min-w-[660px] text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="w-[50%] px-5 py-3 text-left">Description</th><th className="px-5 py-3 text-right">ACC</th><th className="px-5 py-3 text-right">ACT</th></tr></thead>
            <tbody>{displayRows.map((row) => <StatementRow key={row.key} row={row} rowsByType={Object.fromEntries(['accrual', 'actual'].map((type) => [type, data?.[type]?.pnlRows?.find((item) => item.key === row.key)]))} types={['accrual', 'actual']} cash={currencyFormat} onExpand={toggleDetails} expanded={expanded} details={details}/>)}</tbody>
          </table>
        </div>}
        <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs text-slate-400">Statement totals and percentages are calculated from the detail lines. ACC and ACT are stored separately.</div>
      </Panel>
    </>}
  </>;
}

function StatementRow({ row, rowsByType, types, cash, onExpand, expanded, details }) {
  if (row.kind === 'section') return <tr className="border-t border-slate-200 bg-slate-50"><td colSpan={types.length + 1} className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{row.label}</td></tr>;
  const canExpand = types.some((type) => rowsByType[type]?.categoryIds?.length);
  const isOpen = !!expanded[row.key];
  const isStrong = ['net-income', 'gross-profit', 'operating-profit', 'profit-after-finance'].includes(row.key);
  const isTotal = row.kind === 'total' || isStrong;
  return <>
    <tr className={`${isTotal ? 'border-t border-slate-200' : ''} ${isStrong ? 'bg-blue-50/70' : ''} hover:bg-slate-50/60`}>
      <td className={`px-5 py-2.5 ${isStrong ? 'font-semibold text-ink' : isTotal ? 'font-semibold text-slate-700' : 'text-slate-600'}`}>
        {canExpand ? <button onClick={() => onExpand(row)} className="inline-flex items-center gap-1.5 text-left hover:text-blue-700">{isOpen ? <ChevronDown size={14}/> : <ChevronRight size={14}/>} {row.label}</button> : row.label}
      </td>
      {types.map((type) => {
        const value = rowsByType[type]?.amount || '0.00';
        return <td key={type} className={`px-5 py-2.5 text-right tabular-nums ${isTotal ? 'font-semibold' : 'text-slate-600'} ${isStrong && Number(value) < 0 ? 'text-rose-600' : isStrong ? 'text-emerald-700' : ''}`}>
          {row.kind === 'percentage' ? `${value}%` : cash(value)}
        </td>;
      })}
    </tr>
    {isOpen && <tr><td colSpan={types.length + 1} className="bg-slate-50/60 px-8 py-2">
      {types.map((type) => <div key={type} className="mb-2 last:mb-0">
        <div className="mb-1 text-[10px] font-semibold uppercase text-slate-400">{type === 'accrual' ? 'Accrual accounts' : 'Actual accounts'}</div>
        {(details[row.key]?.[type] || []).length ? details[row.key][type].map((line) => <div key={line._id} className="flex justify-between gap-3 py-1 text-xs text-slate-500"><span>{line.accountCode ? `${line.accountCode} · ` : ''}{line.accountDescription}</span><span className="tabular-nums">{cash(line.amount)}</span></div>) : <div className="text-xs text-slate-400">No account lines in this field.</div>}
      </div>)}
    </td></tr>}
  </>;
}
