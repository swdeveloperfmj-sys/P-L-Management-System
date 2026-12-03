import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, FileSpreadsheet, FileUp, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { api, downloadFile, payload } from '../lib/api.js';
import PageTitle from '../components/PageTitle.jsx';
import { Button, Panel, Select } from '../components/Ui.jsx';

const kinds = {
  companies: { label: 'Companies', required: ['code', 'name'], fields: ['code', 'name', 'legalName', 'email', 'phone', 'currency'] },
  accounts: { label: 'Accounts', required: ['description', 'categoryCode'], fields: ['code', 'description', 'categoryCode', 'companyCode'] },
  accruals: { label: 'Predicted records', required: ['companyCode', 'categoryCode', 'accountDescription', 'financialYear', 'month', 'amount'], fields: ['companyCode', 'categoryCode', 'accountCode', 'accountDescription', 'financialYear', 'month', 'amount', 'remarks'] },
  actuals: { label: 'Actual records', required: ['companyCode', 'categoryCode', 'accountDescription', 'financialYear', 'month', 'amount'], fields: ['companyCode', 'categoryCode', 'accountCode', 'accountDescription', 'financialYear', 'month', 'amount', 'remarks'] }
};
const labelize = (field) => field.replaceAll(/([A-Z])/g, ' $1').replaceAll('_', ' ').replace(/^./, (s) => s.toUpperCase());
const headerKey = (value) => String(value).toLowerCase().replaceAll(/[^a-z0-9]/g, '');

export default function ImportExportPage() {
  const [searchParams] = useSearchParams(); const initialKind = kinds[searchParams.get('kind')] ? searchParams.get('kind') : 'companies';
  const [kind, setKind] = useState(initialKind); const [file, setFile] = useState(null); const [preview, setPreview] = useState(null); const [mapping, setMapping] = useState({}); const [busy, setBusy] = useState(false); const config = kinds[kind];
  useEffect(() => { setKind(initialKind); }, [initialKind]);
  const upload = async (selectedSheet) => {
    if (!file) return toast.error('Choose an Excel file first.');
    setBusy(true);
    try { const form = new FormData(); form.append('file', file); if (selectedSheet) form.append('sheet', selectedSheet); const result = payload(await api.post('/import/preview', form, { headers: { 'Content-Type': 'multipart/form-data' } })); setPreview(result); const next = {}; for (const target of kinds[kind].fields) { const source = result.headers.find((h) => headerKey(h) === headerKey(target) || headerKey(h) === headerKey(labelize(target))); if (source) next[target] = source; } setMapping(next); }
    catch (e) { toast.error(e.userMessage); setPreview(null); } finally { setBusy(false); }
  };
  const setType = (value) => { setKind(value); setPreview(null); setMapping({}); };
  const fields = useMemo(() => kinds[kind].fields, [kind]);
  const confirm = async () => {
    const missingMap = config.required.filter((target) => !mapping[target]);
    if (missingMap.length) return toast.error(`Map a column for ${missingMap.map(labelize).join(', ')}.`);
    if (!preview?.rows?.length) return toast.error('The worksheet has no data rows.');
    if (preview.rows.length > 500) return toast.error('Import up to 500 rows at a time. Split the workbook and repeat the import.');
    setBusy(true);
    try { const rows = preview.rows.map((source) => Object.fromEntries(fields.filter((f) => mapping[f]).map((f) => [f, source[mapping[f]]]))); const result = await api.post('/import/confirm', { kind, rows }); toast.success(`${result.data.meta?.count || rows.length} records imported.`); setPreview(null); setFile(null); setMapping({}); }
    catch (e) { toast.error(e.userMessage); } finally { setBusy(false); }
  };
  return <>
    <PageTitle title="Import & Export" description="Preview Excel worksheets, map source columns and download reports or templates."/>
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[.95fr_1.05fr]">
      <Panel className="p-5"><div className="mb-4 flex items-center gap-3"><div className="rounded-lg bg-blue-50 p-2.5 text-blue-600"><FileUp size={19}/></div><div><h2 className="text-sm font-semibold text-ink">Import from Excel</h2><p className="mt-1 text-xs text-slate-400">Upload an .xls or .xlsx file and review rows before saving.</p></div></div>
        <Select label="Data type" value={kind} onChange={(e) => setType(e.target.value)} options={Object.entries(kinds).map(([value, x]) => ({ value, label: x.label }))}/>
        <div className="mt-4 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-5 text-center"><FileSpreadsheet size={25} className="mx-auto mb-2 text-slate-400"/><label className="cursor-pointer text-sm font-medium text-blue-700 hover:text-blue-800">Choose an Excel file<input type="file" accept=".xls,.xlsx" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] || null); setPreview(null); }}/></label><div className="mt-1 text-xs text-slate-400">Excel .xls or .xlsx · max 12 MB</div>{file && <div className="mt-3 text-xs font-medium text-slate-600">{file.name}</div>}</div>
        <div className="mt-3 flex justify-end"><Button onClick={() => upload()} disabled={!file || busy}><Upload size={15}/>{busy ? 'Reading workbook…' : 'Preview worksheet'}</Button></div>
        {preview && <div className="mt-5 space-y-4 border-t border-slate-100 pt-4"><div className="grid gap-3 sm:grid-cols-2"><Select label="Worksheet" value={preview.selectedSheet} onChange={(e) => upload(e.target.value)} options={preview.worksheets.map((s) => ({ value: s, label: s }))}/><div className="self-end pb-2 text-sm text-slate-500"><span className="font-semibold text-ink">{preview.rowCount === 501 ? '501+' : preview.rowCount}</span> data rows · {preview.headers.length} columns</div></div>
          <div><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Column mapping</h3><div className="grid max-h-64 gap-2 overflow-auto pr-1 sm:grid-cols-2">{fields.map((target) => <Select key={target} label={`${labelize(target)}${config.required.includes(target) ? ' · required' : ''}`} value={mapping[target] || ''} onChange={(e) => setMapping((m) => ({ ...m, [target]: e.target.value }))} placeholder="Skip this field" options={preview.headers.map((h) => ({ value: h, label: h }))}/>)}</div></div>
          <div className="flex justify-end"><Button onClick={confirm} disabled={busy}><Upload size={15}/>{busy ? 'Importing…' : 'Confirm import'}</Button></div>
        </div>}
      </Panel>
      <div className="space-y-4"><Panel className="p-5"><div className="mb-4"><h2 className="text-sm font-semibold text-ink">Download a template</h2><p className="mt-1 text-xs text-slate-400">Use the suggested headings to simplify column mapping.</p></div><div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{Object.entries(kinds).map(([key, item]) => <div key={key} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-3"><div className="text-sm text-slate-700">{item.label}</div><button onClick={() => downloadFile(`/export/template/${key}`, `${key}-template.xlsx`).catch((e) => toast.error(e.userMessage))} title={`Download ${item.label} template`} className="rounded-md p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-700"><Download size={16}/></button></div>)}</div></Panel>
      <Panel className="p-5"><div className="mb-4"><h2 className="text-sm font-semibold text-ink">Export records</h2><p className="mt-1 text-xs text-slate-400">Download the saved data for spreadsheet review.</p></div><div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{Object.entries(kinds).map(([key, item]) => <Button key={key} variant="outline" className="justify-between" onClick={() => downloadFile(`/export/${key}`, `${key}-export.xlsx`).catch((e) => toast.error(e.userMessage))}>{item.label}<Download size={15}/></Button>)}</div></Panel>
      <Panel className="border-blue-100 bg-blue-50/60 p-4"><p className="text-sm font-medium text-blue-900">Import safety</p><p className="mt-1 text-xs leading-5 text-blue-800">Company codes and category codes must already exist for financial records. Duplicate records are reported and are not replaced.</p></Panel></div>
    </div>
    {preview && <Panel className="mt-4 overflow-hidden"><div className="border-b border-slate-100 p-4"><h2 className="text-sm font-semibold text-ink">Data preview</h2><p className="mt-1 text-xs text-slate-400">Showing up to 12 rows from {preview.selectedSheet}</p></div><div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400"><tr>{preview.headers.map((h) => <th key={h} className="px-3 py-2.5">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{preview.preview.map((row, i) => <tr key={i}>{preview.headers.map((h) => <td key={h} className="max-w-48 truncate px-3 py-2.5 text-slate-600">{String(row[h] ?? '—')}</td>)}</tr>)}</tbody></table></div></Panel>}
  </>;
}
