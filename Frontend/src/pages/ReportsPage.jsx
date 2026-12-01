import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { api, downloadFile, payload } from '../lib/api.js';
import PageTitle from '../components/PageTitle.jsx';
import { Button, Panel, Select } from '../components/Ui.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { formatMoney } from '../lib/format.js';

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const types = ['accrual', 'actual'];

export default function ReportsPage() {
  const { currency } = useSettings();
  const cash = (value) => formatMoney(value, currency);
  const [filters, setFilters] = useState({ company: '', sbClass: '', financialYearFrom: '', financialYearTo: '', month: '' });
  const [companies, setCompanies] = useState([]);
  const [subCompanies, setSubCompanies] = useState([]);
  const [years, setYears] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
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
    setLoading(true);
    api.get('/reports', { params: query })
      .then((response) => { if (active) setReport(payload(response)); })
      .catch((error) => { if (active) toast.error(error.userMessage); })
      .finally(() => { if (active) setLoading(false); });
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

  const rowsByType = Object.fromEntries(types.map((type) => [type, new Map((report?.[type]?.pnlRows || []).map((row) => [row.key, row]))]));
  const statementRows = [];
  const seenRows = new Set();
  for (const type of types) for (const row of report?.[type]?.pnlRows || []) {
    if (!seenRows.has(row.key)) { statementRows.push(row); seenRows.add(row.key); }
  }

  return <>
    <PageTitle title="Reports" description="Review and export the detailed P&L statement by company, sub-company and period." action={<Button variant="outline" onClick={exportReport}><Download size={15}/> Export report</Button>}/>
    <Panel className="mb-4 p-4"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <Select label="Company" value={filters.company} onChange={update('company')} placeholder="All companies" options={companies.map((company) => ({ value: company._id, label: company.name }))}/>
      <Select label="Sub-company" value={filters.sbClass} onChange={update('sbClass')} placeholder="All sub-companies" disabled={!filters.company || subCompaniesLoading} options={[{ value: 'none', label: 'Company-wide (no sub-company)' }, ...subCompanies.map((subCompany) => ({ value: subCompany._id, label: subCompany.name }))]}/>
      <Select label="From year" value={filters.financialYearFrom} onChange={update('financialYearFrom')} placeholder="Beginning" options={fromYearOptions.map((year) => ({ value: year, label: year }))}/>
      <Select label="To year" value={filters.financialYearTo} onChange={update('financialYearTo')} placeholder="Current" options={toYearOptions.map((year) => ({ value: year, label: year }))}/>
      <Select label="Month" value={filters.month} onChange={update('month')} placeholder="All months" options={months.map((month, index) => ({ value: String(index + 1), label: month }))}/>
    </div></Panel>

    <Panel className="overflow-hidden"><div className="border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-semibold text-ink">Financial summary</h2><p className="mt-1 text-xs text-slate-400">Detailed P&L lines, subtotals and percentages. Accrual and Actual amounts are shown separately.</p></div>
      {loading ? <div className="py-16 text-center text-sm text-slate-400">Loading report…</div> : !statementRows.length ? <div className="py-12 text-center text-sm text-slate-400">No P&L lines match these filters.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="w-[55%] px-5 py-3 text-left">P&amp;L details</th><th className="px-5 py-3 text-right">Accrual ({currency})</th><th className="px-5 py-3 text-right">Actual ({currency})</th></tr></thead><tbody>{statementRows.map((row) => {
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
