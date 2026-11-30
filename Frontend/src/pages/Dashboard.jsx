import { useEffect, useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Building2, CircleDollarSign, Coins, RefreshCw, TrendingUp, Wallet } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Bar, BarChart } from 'recharts';
import { api, payload } from '../lib/api.js';
import PageTitle from '../components/PageTitle.jsx';
import { Loading, Panel, Select } from '../components/Ui.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { formatMoney } from '../lib/format.js';

const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function Metric({ label, value, icon: Icon, kind = 'neutral', note }) {
  const ink = kind === 'good' ? 'text-emerald-600' : kind === 'bad' ? 'text-rose-600' : 'text-ink';
  return <Panel className="p-4 sm:p-5"><div className="flex items-start justify-between gap-2"><div><p className="text-xs font-medium text-slate-500">{label}</p><p className={`mt-3 text-xl font-semibold tracking-tight sm:text-2xl ${ink}`}>{value}</p>{note && <p className="mt-1 text-[11px] text-slate-400">{note}</p>}</div><div className="rounded-lg bg-blue-50 p-2.5 text-blue-600"><Icon size={18}/></div></div></Panel>;
}
function ChartPanel({ title, description, children }) { return <Panel className="print-card p-4 sm:p-5"><div className="mb-4"><h3 className="text-sm font-semibold text-ink">{title}</h3><p className="mt-1 text-xs text-slate-400">{description}</p></div>{children}</Panel>; }
function Tip({ active, payload: p, label, currency }) { if (!active || !p?.length) return null; return <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-xl"><p className="mb-2 text-xs font-semibold text-slate-700">{monthLabels[Number(label) - 1] || label}</p>{p.map((item) => <p key={item.dataKey} className="text-xs" style={{ color: item.color }}>{item.name}: {formatMoney(item.value, currency)}</p>)}</div>; }

export default function Dashboard() {
  const { currency } = useSettings();
  const cash = (value) => formatMoney(value, currency);
  const [filters, setFilters] = useState({ company: '', financialYear: '', month: '', type: 'accrual' });
  const [companies, setCompanies] = useState([]); const [periods, setPeriods] = useState([]);
  const [data, setData] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => { Promise.all([api.get('/companies?limit=100'), api.get('/financial-periods?limit=100')]).then(([co, pe]) => { setCompanies(payload(co)); setPeriods(payload(pe)); }).catch((e) => setError(e.userMessage)); }, []);
  useEffect(() => { let on = true; setLoading(true); setError(''); const { type, ...query } = filters; api.get('/dashboard', { params: { ...query, type } }).then((r) => { if (on) setData(payload(r)); }).catch((e) => { if (on) setError(e.userMessage); }).finally(() => on && setLoading(false)); return () => { on = false; }; }, [filters]);
  const yearOptions = useMemo(() => [...new Set(periods.map((p) => p.financialYear))].sort().reverse(), [periods]);
  const update = (field) => (e) => setFilters((current) => ({ ...current, [field]: e.target.value }));
  const selected = data?.totals?.[filters.type]; const net = selected?.netProfit || '0.00'; const netKind = Number(net) < 0 ? 'bad' : 'good';
  const chartData = (data?.charts || []).map((row) => ({ ...row, label: row.month, revenue: Number(row.revenue), expenses: Number(row.expenses), profit: Number(row.profit) }));
  return <>
    <PageTitle title="Dashboard" description="A clear view of your company’s financial performance." action={<button className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-blue-700" onClick={() => setFilters({ ...filters })}><RefreshCw size={15}/> Refresh</button>}/>
    {error && <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{error}</div>}
    <Panel className="no-print mb-5 flex flex-col gap-3 p-4 lg:flex-row lg:items-end lg:justify-between"><div className="grid flex-1 grid-cols-2 gap-3 md:grid-cols-3">
      <Select label="Company" placeholder="All companies" value={filters.company} onChange={update('company')} options={companies.map((c) => ({ value: c._id, label: c.name }))}/>
      <Select label="Financial year" placeholder="All years" value={filters.financialYear} onChange={update('financialYear')} options={yearOptions.map((v) => ({ value: v, label: v }))}/>
      <Select label="Month" placeholder="All months" value={filters.month} onChange={update('month')} options={monthLabels.map((label, i) => ({ value: String(i + 1), label }))}/>
    </div><div className="flex shrink-0 rounded-lg bg-slate-100 p-1"><button onClick={() => setFilters((f) => ({ ...f, type: 'accrual' }))} className={`rounded-md px-4 py-2 text-sm font-medium ${filters.type === 'accrual' ? 'bg-white text-ink shadow-sm' : 'text-slate-500'}`}>Accrual</button><button onClick={() => setFilters((f) => ({ ...f, type: 'actual' }))} className={`rounded-md px-4 py-2 text-sm font-medium ${filters.type === 'actual' ? 'bg-white text-ink shadow-sm' : 'text-slate-500'}`}>Actual</button></div></Panel>
    {loading && !data ? <Loading label="Loading dashboard"/> : <>
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Total companies" value={data?.counts?.companies ?? '—'} icon={Building2}/>
        <Metric label={`${filters.type === 'accrual' ? 'Accrual' : 'Actual'} revenue`} value={cash(selected?.totalRevenue ?? selected?.revenue)} icon={TrendingUp}/><Metric label="Total expenses" value={cash(selected?.totalExpenses)} icon={Wallet}/>
        <Metric label="Cost of sales" value={cash(selected?.cost_of_sales)} icon={Coins}/><Metric label="Operating expenses" value={cash(selected?.operating_expense)} icon={CircleDollarSign}/>
        <Metric label="Other income" value={cash(selected?.other_income)} icon={ArrowUpRight} kind="good"/><Metric label={`${filters.type === 'accrual' ? 'Accrual' : 'Actual'} net profit`} value={cash(net)} icon={Number(net) < 0 ? ArrowDownRight : ArrowUpRight} kind={netKind}/>
      </div>
      <div className="mb-4 flex items-center justify-between"><div><h2 className="text-base font-semibold text-ink">Monthly performance</h2><p className="mt-1 text-xs text-slate-400">{filters.type === 'accrual' ? 'Accrual' : 'Actual'} figures in {currency}</p></div>{loading && <RefreshCw className="animate-spin text-blue-500" size={16}/>}</div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartPanel title="Monthly revenue" description="Revenue and other income"><ResponsiveContainer width="100%" height={250}><AreaChart data={chartData} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}><defs><linearGradient id="revFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#2563eb" stopOpacity={.2}/><stop offset="95%" stopColor="#2563eb" stopOpacity={0}/></linearGradient></defs><CartesianGrid vertical={false} stroke="#edf1f6"/><XAxis dataKey="label" tickFormatter={(v) => monthLabels[v - 1]} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }}/><YAxis tickFormatter={(v) => `${Math.round(v / 1000)}k`} tickLine={false} axisLine={false} width={40} tick={{ fontSize: 10, fill: '#94a3b8' }}/><Tooltip content={<Tip currency={currency}/>}/><Area type="monotone" dataKey="revenue" name="Revenue" stroke="#2563eb" strokeWidth={2.5} fill="url(#revFill)"/></AreaChart></ResponsiveContainer></ChartPanel>
        <ChartPanel title="Monthly expenses" description="Cost of sales and operating expenses"><ResponsiveContainer width="100%" height={250}><BarChart data={chartData} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}><CartesianGrid vertical={false} stroke="#edf1f6"/><XAxis dataKey="label" tickFormatter={(v) => monthLabels[v - 1]} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }}/><YAxis tickFormatter={(v) => `${Math.round(v / 1000)}k`} tickLine={false} axisLine={false} width={40} tick={{ fontSize: 10, fill: '#94a3b8' }}/><Tooltip content={<Tip currency={currency}/>}/><Bar dataKey="expenses" name="Expenses" fill="#93b4eb" radius={[4, 4, 0, 0]} maxBarSize={34}/></BarChart></ResponsiveContainer></ChartPanel>
        <ChartPanel title="Monthly profit and loss" description="Revenue less cost and expenses"><ResponsiveContainer width="100%" height={250}><AreaChart data={chartData} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}><defs><linearGradient id="profitFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#10b981" stopOpacity={.2}/><stop offset="95%" stopColor="#10b981" stopOpacity={0}/></linearGradient></defs><CartesianGrid vertical={false} stroke="#edf1f6"/><XAxis dataKey="label" tickFormatter={(v) => monthLabels[v - 1]} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#94a3b8' }}/><YAxis tickFormatter={(v) => `${Math.round(v / 1000)}k`} tickLine={false} axisLine={false} width={40} tick={{ fontSize: 10, fill: '#94a3b8' }}/><Tooltip content={<Tip currency={currency}/>}/><Area type="monotone" dataKey="profit" name="Net profit" stroke="#10b981" strokeWidth={2.5} fill="url(#profitFill)"/></AreaChart></ResponsiveContainer></ChartPanel>
      <Panel className="flex flex-col justify-center p-6"><div className="mb-3 text-xs font-semibold uppercase tracking-[.12em] text-slate-400">Selected view</div><div className="text-2xl font-semibold text-ink">{filters.type === 'accrual' ? 'Accrual results' : 'Actual results'}</div><p className="mt-2 max-w-md text-sm leading-6 text-slate-500">Accrual and Actual figures remain separate. Use the filters above to focus the dashboard on a company or reporting period.</p><div className="mt-5 grid max-w-md grid-cols-2 gap-3"><div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-400">Gross profit</div><div className="mt-1 font-semibold text-ink">{cash(selected?.grossProfit)}</div></div><div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-400">Operating profit</div><div className="mt-1 font-semibold text-ink">{cash(selected?.operatingProfit)}</div></div></div></Panel>
      </div>
    </>}
  </>;
}
