import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { api, downloadFile, payload } from '../lib/api.js';
import PageTitle from '../components/PageTitle.jsx';
import { Button, Panel, Select } from '../components/Ui.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { formatMoney } from '../lib/format.js';

const lines = [['revenue', 'Revenue'], ['cost_of_sales', 'Cost of Sales'], ['grossProfit', 'Gross Profit'], ['operating_expense', 'Operating Expenses'], ['operatingProfit', 'Operating Profit'], ['other_income', 'Other Income'], ['other_expense', 'Other Expenses'], ['netProfit', 'Net Profit / Loss']];

export default function ReportsPage() {
  const { currency } = useSettings();
  const cash = (value) => formatMoney(value, currency);
  const [filters, setFilters] = useState({ company: '', financialYear: '' }); const [companies, setCompanies] = useState([]); const [years, setYears] = useState([]); const [report, setReport] = useState(null); const [loading, setLoading] = useState(true);
  useEffect(() => { Promise.all([api.get('/companies?limit=100'), api.get('/financial-periods?limit=100')]).then(([c, p]) => { setCompanies(payload(c)); setYears([...new Set(payload(p).map((x) => x.financialYear))].sort().reverse()); }).catch((e) => toast.error(e.userMessage)); }, []);
  const query = useMemo(() => Object.fromEntries(Object.entries(filters).filter(([, value]) => value)), [filters]);
  useEffect(() => { let active = true; setLoading(true); api.get('/reports', { params: query }).then((r) => active && setReport(payload(r))).catch((e) => toast.error(e.userMessage)).finally(() => active && setLoading(false)); return () => { active = false; }; }, [query]);
  const update = (field) => (e) => setFilters((f) => ({ ...f, [field]: e.target.value }));
  const exportReport = async () => { try { await downloadFile('/export/pnl', 'pnl-report.xlsx', { ...query, mode: 'both' }); } catch (e) { toast.error(e.userMessage); } };
  return <>
    <PageTitle title="Reports" description="Review financial summaries by company and year." action={<Button variant="outline" onClick={exportReport}><Download size={15}/> Export report</Button>}/>
    <Panel className="mb-4 p-4"><div className="grid gap-3 sm:grid-cols-2"><Select label="Company" value={filters.company} onChange={update('company')} placeholder="All companies" options={companies.map((c) => ({ value: c._id, label: c.name }))}/><Select label="Financial year" value={filters.financialYear} onChange={update('financialYear')} placeholder="All years" options={years.map((y) => ({ value: y, label: y }))}/></div></Panel>
    <Panel className="overflow-hidden"><div className="border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-semibold text-ink">Financial summary</h2><p className="mt-1 text-xs text-slate-400">Accrual and Actual amounts remain in their own columns.</p></div>{loading && !report ? <div className="py-16 text-center text-sm text-slate-400">Loading report…</div> : <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3 text-left">Description</th><th className="px-5 py-3 text-right">Accrual ({currency})</th><th className="px-5 py-3 text-right">Actual ({currency})</th></tr></thead><tbody>{lines.map(([field, label]) => <tr key={field} className={`${['grossProfit', 'operatingProfit', 'netProfit'].includes(field) ? 'border-t border-slate-200 font-semibold' : 'border-t border-slate-100'} ${field === 'netProfit' ? 'bg-blue-50/70 text-ink' : 'text-slate-700'}`}><td className="px-5 py-3">{label}</td><td className={`px-5 py-3 text-right tabular-nums ${Number(report?.accrual?.calculated?.[field] || report?.accrual?.totals?.[field]) < 0 ? 'text-rose-600' : ''}`}>{cash(report?.accrual?.calculated?.[field] || report?.accrual?.totals?.[field])}</td><td className={`px-5 py-3 text-right tabular-nums ${Number(report?.actual?.calculated?.[field] || report?.actual?.totals?.[field]) < 0 ? 'text-rose-600' : ''}`}>{cash(report?.actual?.calculated?.[field] || report?.actual?.totals?.[field])}</td></tr>)}</tbody></table></div>}</Panel>
  </>;
}
