import { useEffect, useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { toast } from 'sonner';
import { api, payload } from '../lib/api.js';
import PageTitle from '../components/PageTitle.jsx';
import { Button, EmptyState, Panel, Select } from '../components/Ui.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { formatMoney } from '../lib/format.js';

const lines = [
  ['revenue', 'Revenue'],
  ['cost_of_sales', 'Cost of Sales'],
  ['grossProfit', 'Gross Profit'],
  ['operating_expense', 'Operating Expenses'],
  ['operatingProfit', 'Operating Profit'],
  ['other_income', 'Other Income'],
  ['other_expense', 'Other Expenses'],
  ['netProfit', 'Net Profit / Loss']
];

function moneySum(values) {
  const cents = values.reduce((total, value) => {
    const raw = String(value ?? '0');
    const [whole = '0', fraction = ''] = raw.split('.');
    const sign = whole.startsWith('-') ? -1n : 1n;
    return total + BigInt(whole || 0) * 100n + sign * BigInt((fraction + '00').slice(0, 2));
  }, 0n);
  const sign = cents < 0n ? '-' : '';
  const absolute = cents < 0n ? -cents : cents;
  return `${sign}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`;
}

function combineReports(reports) {
  return Object.fromEntries(['accrual', 'actual'].map((type) => [type, {
    calculated: Object.fromEntries(lines.map(([field]) => [
      field,
      moneySum(reports.map((report) => report?.[type]?.calculated?.[field] ?? report?.[type]?.totals?.[field]))
    ]))
  }]));
}

export default function ConsolidatePage() {
  const { currency } = useSettings();
  const [companies, setCompanies] = useState([]);
  const [selectedCompanies, setSelectedCompanies] = useState([]);
  const [years, setYears] = useState([]);
  const [financialYear, setFinancialYear] = useState('');
  const [lookupsLoading, setLookupsLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(null);
  const selectedKey = useMemo(() => selectedCompanies.join(','), [selectedCompanies]);

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/companies?limit=100'), api.get('/financial-periods?limit=100')])
      .then(([companyResponse, periodResponse]) => {
        if (!active) return;
        const companyList = payload(companyResponse);
        setCompanies(companyList);
        setSelectedCompanies(companyList.map((company) => company._id));
        setYears([...new Set(payload(periodResponse).map((period) => period.financialYear))].sort().reverse());
      })
      .catch((error) => { if (active) toast.error(error.userMessage); })
      .finally(() => { if (active) setLookupsLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (lookupsLoading) return undefined;
    const companyIds = selectedKey ? selectedKey.split(',') : [];
    if (!companyIds.length) {
      setReport(null);
      setLoading(false);
      return undefined;
    }

    let active = true;
    setLoading(true);
    setReport(null);
    const params = financialYear ? { financialYear } : {};
    Promise.all(companyIds.map((company) => api.get('/reports', { params: { ...params, company } })))
      .then((responses) => { if (active) setReport(combineReports(responses.map(payload))); })
      .catch((error) => { if (active) toast.error(error.userMessage); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [financialYear, lookupsLoading, selectedKey]);

  const allSelected = companies.length > 0 && selectedCompanies.length === companies.length;
  const toggleCompany = (id) => setSelectedCompanies((current) => current.includes(id)
    ? current.filter((companyId) => companyId !== id)
    : [...current, id]);
  const cash = (value) => formatMoney(value, currency);

  return <>
    <PageTitle
      title="Consolidate"
      description="View combined P&L totals across all companies or a selection of companies."
      action={<Button variant="outline" onClick={() => window.print()} disabled={!report || loading}><Printer size={15}/> Print / PDF</Button>}
    />

    <Panel className="no-print mb-4 p-4">
      <div className="grid gap-4 sm:grid-cols-[minmax(220px,1fr)_2fr] sm:items-start">
        <Select
          label="Financial year"
          value={financialYear}
          onChange={(event) => setFinancialYear(event.target.value)}
          placeholder="All years"
          disabled={lookupsLoading}
          options={years.map((year) => ({ value: year, label: year }))}
        />
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-slate-700">Companies included</h2>
              <p className="mt-1 text-xs text-slate-400">{selectedCompanies.length} of {companies.length} selected</p>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="px-2.5 py-1.5 text-xs" onClick={() => setSelectedCompanies(companies.map((company) => company._id))} disabled={lookupsLoading || allSelected}>Select all</Button>
              <Button type="button" variant="outline" className="px-2.5 py-1.5 text-xs" onClick={() => setSelectedCompanies([])} disabled={lookupsLoading || selectedCompanies.length === 0}>Clear</Button>
            </div>
          </div>
          {companies.length > 0 ? <div className="mt-3 grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
            {companies.map((company) => <label key={company._id} className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm hover:bg-slate-50">
              <input type="checkbox" checked={selectedCompanies.includes(company._id)} onChange={() => toggleCompany(company._id)} className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"/>
              <span className="min-w-0"><span className="block truncate font-medium text-slate-700">{company.name}</span><span className="text-xs text-slate-400">{company.code}</span></span>
            </label>)}
          </div> : <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">{lookupsLoading ? 'Loading companies…' : 'No companies available.'}</p>}
        </div>
      </div>
    </Panel>

    <Panel className="overflow-hidden print-card">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="text-sm font-semibold text-ink">Consolidated P&amp;L summary</h2>
        <p className="mt-1 text-xs text-slate-400">{allSelected ? 'All companies' : `${selectedCompanies.length} selected companies`} · {financialYear || 'All financial years'} · Accrual and Actual totals are shown separately.</p>
      </div>
      {!companies.length && !lookupsLoading
        ? <EmptyState title="No companies available" description="Add companies first to calculate consolidated totals."/>
        : !selectedCompanies.length && !lookupsLoading
        ? <EmptyState title="Select at least one company" description="Choose one or more companies above to calculate consolidated totals."/>
        : loading || lookupsLoading
          ? <div className="px-5 py-16 text-center text-sm text-slate-400">Calculating consolidated totals…</div>
          : !report
            ? <EmptyState title="No totals available" description="The selected companies could not be loaded."/>
            : <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3 text-left">Description</th><th className="px-5 py-3 text-right">Accrual ({currency})</th><th className="px-5 py-3 text-right">Actual ({currency})</th></tr></thead>
                <tbody>{lines.map(([field, label]) => {
                  const accrual = report.accrual.calculated[field] || '0.00';
                  const actual = report.actual.calculated[field] || '0.00';
                  const emphasized = ['grossProfit', 'operatingProfit', 'netProfit'].includes(field);
                  return <tr key={field} className={`${emphasized ? 'border-t border-slate-200 font-semibold' : 'border-t border-slate-100'} ${field === 'netProfit' ? 'bg-blue-50/70 text-ink' : 'text-slate-700'}`}>
                    <td className="px-5 py-3">{label}</td>
                    <td className={`px-5 py-3 text-right tabular-nums ${Number(accrual) < 0 ? 'text-rose-600' : ''}`}>{cash(accrual)}</td>
                    <td className={`px-5 py-3 text-right tabular-nums ${Number(actual) < 0 ? 'text-rose-600' : ''}`}>{cash(actual)}</td>
                  </tr>;
                })}</tbody>
              </table>
            </div>}
    </Panel>
  </>;
}
