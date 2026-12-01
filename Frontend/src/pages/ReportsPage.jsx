import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { api, downloadFile, payload } from '../lib/api.js';
import PageTitle from '../components/PageTitle.jsx';
import { Button, Panel, Select } from '../components/Ui.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { formatMoney } from '../lib/format.js';

const lines = [['revenue', 'Revenue'], ['cost_of_sales', 'Cost of Sales'], ['grossProfit', 'Gross Profit'], ['operating_expense', 'Operating Expenses'], ['operatingProfit', 'Operating Profit'], ['other_income', 'Other Income'], ['other_expense', 'Other Expenses'], ['netProfit', 'Net Profit / Loss']];
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function ReportsPage() {
  const { currency } = useSettings();
  const cash = (value) => formatMoney(value, currency);
  const [filters, setFilters] = useState({ company: '', sbClass: '', financialYearFrom: '', financialYearTo: '', month: '' });
  const [companies, setCompanies] = useState([]);
  const [subCompanies, setSubCompanies] = useState([]);
  const [years, setYears] = useState([]);
  const [report, setReport] = useState(null);
  const [details, setDetails] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(true);
  const [subCompaniesLoading, setSubCompaniesLoading] = useState(false);

  useEffect(() => {
    Promise.all([api.get('/companies?limit=100'), api.get('/financial-periods?limit=100')])
      .then(([companyResponse, periodResponse]) => {
        setCompanies(payload(companyResponse));
        setYears([...new Set(payload(periodResponse).map((period) => period.financialYear))].sort());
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

  const query = useMemo(() => Object.fromEntries(Object.entries(filters).filter(([, value]) => value)), [filters]);
  useEffect(() => {
    let active = true;
    setReport(null);
    setDetails([]);
    setLoading(true);
    setDetailsLoading(true);
    api.get('/reports', { params: query })
      .then((response) => { if (active) setReport(payload(response)); })
      .catch((error) => { if (active) toast.error(error.userMessage); })
      .finally(() => { if (active) setLoading(false); });
    Promise.all([
      api.get('/pnl/details', { params: { ...query, type: 'accrual' } }),
      api.get('/pnl/details', { params: { ...query, type: 'actual' } })
    ]).then(([accrualResponse, actualResponse]) => {
      if (!active) return;
      setDetails([
        ...payload(accrualResponse).map((row) => ({ ...row, entryType: 'ACC' })),
        ...payload(actualResponse).map((row) => ({ ...row, entryType: 'ACT' }))
      ]);
    }).catch((error) => { if (active) toast.error(error.userMessage); })
      .finally(() => { if (active) setDetailsLoading(false); });
    return () => { active = false; };
  }, [query]);

  const fromYearOptions = years.filter((year) => !filters.financialYearTo || year <= filters.financialYearTo);
  const toYearOptions = years.filter((year) => !filters.financialYearFrom || year >= filters.financialYearFrom);
  const update = (field) => (event) => {
    const value = event.target.value;
    if (field === 'company') { setSubCompanies([]); setSubCompaniesLoading(Boolean(value)); }
    setFilters((current) => {
      const next = { ...current, [field]: value, ...(field === 'company' ? { sbClass: '' } : {}) };
      if (field === 'financialYearFrom' && value && next.financialYearTo && next.financialYearTo < value) next.financialYearTo = value;
      if (field === 'financialYearTo' && value && next.financialYearFrom && next.financialYearFrom > value) next.financialYearFrom = value;
      return next;
    });
  };
  const exportReport = async () => {
    try { await downloadFile('/export/pnl', 'pnl-report.xlsx', { ...query, mode: 'both' }); }
    catch (error) { toast.error(error.userMessage); }
  };

  return <>
    <PageTitle title="Reports" description="Review and export summary totals and transaction details by company, sub-company and period." action={<Button variant="outline" onClick={exportReport}><Download size={15}/> Export report</Button>}/>
    <Panel className="mb-4 p-4"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <Select label="Company" value={filters.company} onChange={update('company')} placeholder="All companies" options={companies.map((company) => ({ value: company._id, label: company.name }))}/>
      <Select label="Sub-company" value={filters.sbClass} onChange={update('sbClass')} placeholder="All sub-companies" disabled={!filters.company || subCompaniesLoading} options={[{ value: 'none', label: 'Company-wide (no sub-company)' }, ...subCompanies.map((subCompany) => ({ value: subCompany._id, label: subCompany.name }))]}/>
      <Select label="From year" value={filters.financialYearFrom} onChange={update('financialYearFrom')} placeholder="Beginning" options={fromYearOptions.map((year) => ({ value: year, label: year }))}/>
      <Select label="To year" value={filters.financialYearTo} onChange={update('financialYearTo')} placeholder="Current" options={toYearOptions.map((year) => ({ value: year, label: year }))}/>
      <Select label="Month" value={filters.month} onChange={update('month')} placeholder="All months" options={months.map((month, index) => ({ value: String(index + 1), label: month }))}/>
    </div></Panel>

    <Panel className="mb-4 overflow-hidden"><div className="border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-semibold text-ink">Financial summary</h2><p className="mt-1 text-xs text-slate-400">Accrual and Actual amounts remain in their own columns.</p></div>{loading ? <div className="py-16 text-center text-sm text-slate-400">Loading report…</div> : <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3 text-left">Description</th><th className="px-5 py-3 text-right">Accrual ({currency})</th><th className="px-5 py-3 text-right">Actual ({currency})</th></tr></thead><tbody>{lines.map(([field, label]) => <tr key={field} className={`${['grossProfit', 'operatingProfit', 'netProfit'].includes(field) ? 'border-t border-slate-200 font-semibold' : 'border-t border-slate-100'} ${field === 'netProfit' ? 'bg-blue-50/70 text-ink' : 'text-slate-700'}`}><td className="px-5 py-3">{label}</td><td className={`px-5 py-3 text-right tabular-nums ${Number(report?.accrual?.calculated?.[field] || report?.accrual?.totals?.[field]) < 0 ? 'text-rose-600' : ''}`}>{cash(report?.accrual?.calculated?.[field] || report?.accrual?.totals?.[field])}</td><td className={`px-5 py-3 text-right tabular-nums ${Number(report?.actual?.calculated?.[field] || report?.actual?.totals?.[field]) < 0 ? 'text-rose-600' : ''}`}>{cash(report?.actual?.calculated?.[field] || report?.actual?.totals?.[field])}</td></tr>)}</tbody></table></div>}</Panel>

    <Panel className="overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4"><div><h2 className="text-sm font-semibold text-ink">Detailed transactions</h2><p className="mt-1 text-xs text-slate-400">Underlying ACC and ACT entries for the selected filters.</p></div><span className="text-xs text-slate-400">{detailsLoading ? 'Loading…' : `${details.length} entries`}</span></div>
      {detailsLoading ? <div className="py-12 text-center text-sm text-slate-400">Loading details…</div> : details.length === 0 ? <div className="py-12 text-center text-sm text-slate-400">No transaction details match these filters.</div> : <div className="max-h-[65vh] overflow-auto"><table className="w-full min-w-[1250px] text-sm"><thead className="sticky top-0 z-10 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3 text-left">Type</th><th className="px-3 py-3 text-left">Company</th><th className="px-3 py-3 text-left">Sub-company</th><th className="px-3 py-3 text-left">Financial year</th><th className="px-3 py-3 text-left">Month</th><th className="px-3 py-3 text-left">Category</th><th className="px-3 py-3 text-left">Account code</th><th className="px-3 py-3 text-left">Account description</th><th className="px-3 py-3 text-left">Remarks</th><th className="px-3 py-3 text-right">Amount ({currency})</th></tr></thead><tbody className="divide-y divide-slate-100">{details.map((row) => <tr key={`${row.entryType}-${row._id}`} className="hover:bg-slate-50/70"><td className="whitespace-nowrap px-3 py-2.5"><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${row.entryType === 'ACC' ? 'bg-blue-50 text-blue-700' : 'bg-violet-50 text-violet-700'}`}>{row.entryType}</span></td><td className="px-3 py-2.5 text-slate-600">{row.company?.name || '—'}</td><td className="px-3 py-2.5 text-slate-600">{row.sbClass?.name || 'Company-wide'}</td><td className="whitespace-nowrap px-3 py-2.5 text-slate-600">{row.financialYear}</td><td className="px-3 py-2.5 text-slate-600">{months[Number(row.month) - 1] || row.month}</td><td className="px-3 py-2.5 text-slate-600">{row.accountCategory ? `${row.accountCategory.code} · ${row.accountCategory.name}` : '—'}</td><td className="px-3 py-2.5 text-slate-600">{row.accountCode || row.account?.code || '—'}</td><td className="max-w-[280px] truncate px-3 py-2.5 text-slate-600" title={row.accountDescription || row.account?.description}>{row.accountDescription || row.account?.description || '—'}</td><td className="max-w-[220px] truncate px-3 py-2.5 text-slate-500" title={row.remarks}>{row.remarks || '—'}</td><td className={`whitespace-nowrap px-3 py-2.5 text-right tabular-nums ${Number(row.amount) < 0 ? 'text-rose-600' : 'text-slate-700'}`}>{cash(row.amount)}</td></tr>)}</tbody></table></div>}
    </Panel>
  </>;
}
