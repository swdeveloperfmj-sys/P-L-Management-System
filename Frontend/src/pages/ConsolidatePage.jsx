import { useEffect, useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { api, downloadFile, payload } from '../lib/api.js';
import { downloadProfitAndLossPdf } from '../lib/pdf.js';
import PageTitle from '../components/PageTitle.jsx';
import { Button, EmptyState, Panel, Select } from '../components/Ui.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { formatMoney } from '../lib/format.js';

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function centsOf(value) {
  const raw = String(value ?? '0');
  const [whole = '0', fraction = ''] = raw.split('.');
  const sign = whole.startsWith('-') ? -1n : 1n;
  return BigInt(whole || 0) * 100n + sign * BigInt((fraction + '00').slice(0, 2));
}

function moneySum(values) {
  const cents = values.reduce((total, value) => total + centsOf(value), 0n);
  const sign = cents < 0n ? '-' : '';
  const absolute = cents < 0n ? -cents : cents;
  return `${sign}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`;
}

function percentageOf(numerator, denominator) {
  const topValue = centsOf(numerator);
  const bottomValue = centsOf(denominator);
  if (bottomValue === 0n) return '0.00';
  const negative = (topValue < 0n) !== (bottomValue < 0n);
  const top = topValue < 0n ? -topValue : topValue;
  const bottom = bottomValue < 0n ? -bottomValue : bottomValue;
  const hundredths = (top * 10000n + bottom / 2n) / bottom;
  return `${negative ? '-' : ''}${hundredths / 100n}.${String(hundredths % 100n).padStart(2, '0')}`;
}

const percentageRows = {
  'discount-percent': ['discount', 'sales-mrp'],
  'gross-profit-percent': ['gross-profit', 'net-income'],
  'operating-profit-percent': ['operating-profit', 'net-income'],
  'profit-after-finance-percent': ['profit-after-finance', 'net-income']
};

function combineReports(reports) {
  const byType = Object.fromEntries(['accrual', 'actual'].map((type) => {
    const byKey = new Map();
    for (const report of reports) for (const row of report?.[type]?.pnlRows || []) {
      if (!byKey.has(row.key)) byKey.set(row.key, { ...row, amounts: [] });
      byKey.get(row.key).amounts.push(row.amount ?? '0.00');
    }
    const rows = [...byKey.values()].map((row) => ({
      ...row,
      amount: row.kind === 'section' ? '' : moneySum(row.amounts),
      amounts: undefined
    }));
    const rowsByKey = new Map(rows.map((row) => [row.key, row]));
    for (const [key, [numeratorKey, denominatorKey]] of Object.entries(percentageRows)) {
      const row = rowsByKey.get(key);
      if (row) row.amount = percentageOf(rowsByKey.get(numeratorKey)?.amount, rowsByKey.get(denominatorKey)?.amount);
    }
    return [type, rows];
  }));
  const rowsByKey = new Map();
  for (const row of [...byType.accrual, ...byType.actual]) if (!rowsByKey.has(row.key)) rowsByKey.set(row.key, row);
  const rows = [...rowsByKey.values()].map((row) => ({
    ...row,
    accrual: byType.accrual.find((item) => item.key === row.key)?.amount ?? '0.00',
    actual: byType.actual.find((item) => item.key === row.key)?.amount ?? '0.00'
  }));
  return { accrual: { pnlRows: byType.accrual }, actual: { pnlRows: byType.actual }, rows };
}

export default function ConsolidatePage() {
  const { currency } = useSettings();
  const [companies, setCompanies] = useState([]);
  const [selectedCompanies, setSelectedCompanies] = useState([]);
  const [subCompanies, setSubCompanies] = useState([]);
  const [sbClass, setSBClass] = useState('');
  const [subCompaniesLoading, setSubCompaniesLoading] = useState(false);
  const [years, setYears] = useState([]);
  const [financialYearFrom, setFinancialYearFrom] = useState('');
  const [financialYearTo, setFinancialYearTo] = useState('');
  const [monthFrom, setMonthFrom] = useState('');
  const [monthTo, setMonthTo] = useState('');
  const [lookupsLoading, setLookupsLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState(null);
  const selectedKey = useMemo(() => selectedCompanies.join(','), [selectedCompanies]);
  const singleCompany = selectedCompanies.length === 1 ? selectedCompanies[0] : '';

  useEffect(() => {
    if (!singleCompany) { setSubCompanies([]); setSubCompaniesLoading(false); return undefined; }
    let active = true;
    setSubCompaniesLoading(true);
    api.get(`/companies/${singleCompany}/sb-classes`)
      .then((response) => { if (active) setSubCompanies(payload(response)); })
      .catch((error) => { if (active) toast.error(error.userMessage); })
      .finally(() => { if (active) setSubCompaniesLoading(false); });
    return () => { active = false; };
  }, [singleCompany]);

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/companies?limit=100'), api.get('/financial-periods?limit=100')])
      .then(([companyResponse, periodResponse]) => {
        if (!active) return;
        const companyList = payload(companyResponse);
        setCompanies(companyList);
        setSelectedCompanies(companyList.map((company) => company._id));
        setYears([...new Set(payload(periodResponse).map((period) => period.financialYear))].sort());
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
    const params = {
      ...(financialYearFrom ? { financialYearFrom } : {}),
      ...(financialYearTo ? { financialYearTo } : {}),
      ...(monthFrom ? { monthFrom } : {}),
      ...(monthTo ? { monthTo } : {}),
      ...(sbClass ? { sbClass } : {})
    };
    Promise.all(companyIds.map((company) => api.get('/pnl', { params: { ...params, company } })))
      .then((responses) => { if (active) setReport(combineReports(responses.map(payload))); })
      .catch((error) => { if (active) toast.error(error.userMessage); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [financialYearFrom, financialYearTo, lookupsLoading, monthFrom, monthTo, sbClass, selectedKey]);

  const allSelected = companies.length > 0 && selectedCompanies.length === companies.length;
  const setCompanySelection = (next) => { setSelectedCompanies(next); setSBClass(''); setSubCompanies([]); };
  const toggleCompany = (id) => setCompanySelection(selectedCompanies.includes(id)
    ? selectedCompanies.filter((companyId) => companyId !== id)
    : [...selectedCompanies, id]);
  const cash = (value) => formatMoney(value, currency);
  const yearRangeLabel = financialYearFrom && financialYearTo
    ? financialYearFrom === financialYearTo ? financialYearFrom : `${financialYearFrom} to ${financialYearTo}`
    : financialYearFrom ? `${financialYearFrom} onward`
    : financialYearTo ? `Through ${financialYearTo}`
    : 'All financial years';
  const fromYearOptions = years.filter((year) => !financialYearTo || year <= financialYearTo);
  const toYearOptions = years.filter((year) => !financialYearFrom || year >= financialYearFrom);
  const monthRangeLabel = monthFrom || monthTo
    ? `${monthFrom ? months[Number(monthFrom) - 1] : 'January'} to ${monthTo ? months[Number(monthTo) - 1] : 'December'}`
    : 'All months';
  const selectedSubCompany = sbClass === 'none'
    ? 'Company-wide (no sub-company)'
    : subCompanies.find((subCompany) => subCompany._id === sbClass)?.name;
  const updateYearFrom = (event) => {
    const value = event.target.value;
    setFinancialYearFrom(value);
    if (value && financialYearTo && financialYearTo < value) setFinancialYearTo(value);
  };
  const updateYearTo = (event) => {
    const value = event.target.value;
    setFinancialYearTo(value);
    if (value && financialYearFrom && financialYearFrom > value) setFinancialYearFrom(value);
  };
  const exportReport = async () => {
    if (!report || !selectedKey) return;
    try {
      const yearLabel = yearRangeLabel.replace(/[^a-zA-Z0-9_-]/g, '-');
      const monthLabel = monthRangeLabel.toLowerCase().replaceAll(' ', '-');
      await downloadFile('/export/pnl', `consolidated-pnl-${yearLabel}-${monthLabel}.xlsx`, {
        companies: selectedKey,
        ...(financialYearFrom ? { financialYearFrom } : {}),
        ...(financialYearTo ? { financialYearTo } : {}),
        ...(monthFrom ? { monthFrom } : {}),
        ...(monthTo ? { monthTo } : {}),
        ...(sbClass ? { sbClass } : {}),
        mode: 'both'
      });
    } catch (error) { toast.error(error.userMessage); }
  };
  const exportPdf = () => {
    if (!report || loading) return;
    const yearLabel = yearRangeLabel.replace(/[^a-zA-Z0-9_-]/g, '-');
    const monthLabel = monthRangeLabel.toLowerCase().replaceAll(' ', '-');
    try {
      downloadProfitAndLossPdf({
        rows: report.rows,
        companies: companies.filter((company) => selectedCompanies.includes(company._id)),
        financialYear: yearRangeLabel,
        month: monthRangeLabel,
        subCompany: selectedSubCompany,
        consolidated: selectedCompanies.length !== 1,
        currency,
        filename: `profit-and-loss-${yearLabel}-${monthLabel}.pdf`
      });
    } catch (error) { toast.error(error.message || 'Could not create the PDF.'); }
  };

  return <>
    <PageTitle
      title="Consolidate"
      description="View combined ACC and ACT amounts by company, sub-company, financial year, and month range."
      action={<div className="no-print flex gap-2"><Button variant="outline" onClick={() => window.print()} disabled={!report || loading}><Printer size={15}/> Print</Button><Button variant="outline" onClick={exportPdf} disabled={!report || loading}><Download size={15}/> Download PDF</Button><Button variant="outline" onClick={exportReport} disabled={!report || loading}><Download size={15}/> Excel export</Button></div>}
    />

    <Panel className="no-print mb-4 p-4">
      <div className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Select
            label="From year"
            value={financialYearFrom}
            onChange={updateYearFrom}
            placeholder="Beginning"
            disabled={lookupsLoading}
            options={fromYearOptions.map((year) => ({ value: year, label: year }))}
          />
          <Select
            label="To year"
            value={financialYearTo}
            onChange={updateYearTo}
            placeholder="Current"
            disabled={lookupsLoading}
            options={toYearOptions.map((year) => ({ value: year, label: year }))}
          />
          <Select
            label="Sub-company"
            value={sbClass}
            onChange={(event) => setSBClass(event.target.value)}
            placeholder={selectedCompanies.length !== 1 ? 'Select one company first' : subCompaniesLoading ? 'Loading sub-companies…' : 'All sub-companies'}
            disabled={lookupsLoading || subCompaniesLoading || selectedCompanies.length !== 1}
            options={[
              { value: 'none', label: 'Company-wide (no sub-company)' },
              ...subCompanies.map((subCompany) => ({ value: subCompany._id, label: subCompany.name }))
            ]}
          />
          <Select
            label="From month"
            value={monthFrom}
            onChange={(event) => setMonthFrom(event.target.value)}
            placeholder="January"
            disabled={lookupsLoading}
            options={months.map((name, index) => ({ value: String(index + 1), label: name }))}
          />
          <Select
            label="To month"
            value={monthTo}
            onChange={(event) => setMonthTo(event.target.value)}
            placeholder="December"
            disabled={lookupsLoading}
            options={months.map((name, index) => ({ value: String(index + 1), label: name }))}
          />
        </div>
        <p className="-mt-2 text-xs text-slate-400">Choose one company to filter its sub-companies. With multiple companies selected, all their sub-companies are included.</p>
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-slate-700">Companies included</h2>
              <p className="mt-1 text-xs text-slate-400">{selectedCompanies.length} of {companies.length} selected</p>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="px-2.5 py-1.5 text-xs" onClick={() => setCompanySelection(companies.map((company) => company._id))} disabled={lookupsLoading || allSelected}>Select all</Button>
              <Button type="button" variant="outline" className="px-2.5 py-1.5 text-xs" onClick={() => setCompanySelection([])} disabled={lookupsLoading || selectedCompanies.length === 0}>Clear</Button>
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
        <h2 className="text-sm font-semibold text-ink">Consolidated P&amp;L statement</h2>
        <p className="mt-1 text-xs text-slate-400">{allSelected ? 'All companies' : `${selectedCompanies.length} selected companies`} · {selectedCompanies.length === 1 ? selectedSubCompany || 'All sub-companies' : 'All sub-companies'} · {yearRangeLabel} · {monthRangeLabel} · Accrual and Actual amounts are shown separately.</p>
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
                <tbody>{report.rows.map((row) => {
                  if (row.kind === 'section') return <tr key={row.key} className="border-t border-slate-200 bg-slate-50"><td colSpan={3} className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{row.label}</td></tr>;
                  const emphasized = ['net-income', 'gross-profit', 'operating-profit', 'profit-after-finance'].includes(row.key) || row.kind === 'total';
                  return <tr key={row.key} className={`${emphasized ? 'border-t border-slate-200 font-semibold' : 'border-t border-slate-100'} ${row.key === 'net-income' ? 'bg-blue-50/70 text-ink' : 'text-slate-700'}`}>
                    <td className="px-5 py-2.5">{row.label}</td>
                    <td className={`px-5 py-2.5 text-right tabular-nums ${Number(row.accrual) < 0 ? 'text-rose-600' : ''}`}>{row.kind === 'percentage' ? `${row.accrual}%` : cash(row.accrual)}</td>
                    <td className={`px-5 py-2.5 text-right tabular-nums ${Number(row.actual) < 0 ? 'text-rose-600' : ''}`}>{row.kind === 'percentage' ? `${row.actual}%` : cash(row.actual)}</td>
                  </tr>;
                })}</tbody>
              </table>
            </div>}
    </Panel>
  </>;
}
