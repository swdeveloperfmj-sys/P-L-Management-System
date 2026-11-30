import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Eye, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, payload } from '../lib/api.js';
import PageTitle from '../components/PageTitle.jsx';
import { Button, EmptyState, Input, Loading, Modal, Panel, SearchBox, Select } from '../components/Ui.jsx';

const categoryKinds = [
  { value: 'revenue', label: 'Revenue' }, { value: 'cost_of_sales', label: 'Cost of Sales' },
  { value: 'operating_expense', label: 'Operating Expenses' }, { value: 'other_income', label: 'Other Income' }, { value: 'other_expense', label: 'Other Expenses' }
];
const configByPath = {
  '/companies': { endpoint: '/companies', title: 'Companies', description: 'Organize your reporting entities and company details.', noun: 'company', fields: [
    { name: 'code', label: 'Company code', required: true, hint: 'Must be unique.' }, { name: 'name', label: 'Company name', required: true }, { name: 'legalName', label: 'Legal name' }, { name: 'email', label: 'Email', type: 'email' }, { name: 'phone', label: 'Phone' }, { name: 'address', label: 'Address', full: true }, { name: 'currency', label: 'Currency', defaultValue: 'LKR', required: true }
  ], columns: [['code', 'Code'], ['name', 'Company'], ['legalName', 'Legal name'], ['currency', 'Currency']] },
  '/account-categories': { endpoint: '/account-categories', title: 'Account Categories', description: 'Configure the groups used to calculate each P&L statement.', noun: 'category', fields: [
    { name: 'code', label: 'Category code', required: true }, { name: 'name', label: 'Category name', required: true }, { name: 'statementGroup', label: 'Statement group', type: 'select-static', options: categoryKinds, required: true }, { name: 'sortOrder', label: 'Display order', type: 'number', defaultValue: 0 }, { name: 'parent', label: 'Parent category', type: 'select', source: '/account-categories', optionLabel: (c) => `${c.code} · ${c.name}`, nullable: true }
  ], columns: [['code', 'Code'], ['name', 'Category'], ['statementGroup', 'Statement group'], ['sortOrder', 'Order']] },
  '/accounts': { endpoint: '/accounts', title: 'Accounts', description: 'Maintain account codes and connect them to reporting categories.', noun: 'account', fields: [
    { name: 'code', label: 'Account code' }, { name: 'description', label: 'Description', required: true }, { name: 'category', label: 'Account category', type: 'select', source: '/account-categories', optionLabel: (c) => `${c.code} · ${c.name}`, required: true }, { name: 'company', label: 'Company (optional)', type: 'select', source: '/companies', optionLabel: (c) => `${c.code} · ${c.name}`, nullable: true }
  ], columns: [['code', 'Account code'], ['description', 'Description'], ['category', 'Category'], ['company', 'Company']] }
};

function display(row, field) {
  const value = row[field];
  if (value && typeof value === 'object') return value.name || value.code || value.label || '—';
  if (field === 'statementGroup') return String(value || '').replaceAll('_', ' ');
  return value ?? '—';
}
function blank(config) { return Object.fromEntries(config.fields.map((f) => [f.name, f.defaultValue ?? ''])); }
function valuesFor(row, config) { return Object.fromEntries(config.fields.map((f) => { const value = row?.[f.name]; return [f.name, value?._id ?? value ?? f.defaultValue ?? '']; })); }

function ResourceEditor({ config, initial, onSave, onClose, readOnly = false }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ defaultValues: initial });
  const [options, setOptions] = useState({});
  useEffect(() => { for (const f of config.fields.filter((field) => field.source)) api.get(f.source, { params: { limit: 100 } }).then((r) => setOptions((o) => ({ ...o, [f.name]: payload(r) }))).catch(() => {}); }, [config]);
  return <form onSubmit={handleSubmit(onSave)}>
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{config.fields.map((field) => <div key={field.name} className={field.full ? 'sm:col-span-2' : ''}>
      {field.type === 'select' || field.type === 'select-static' ? <Select label={field.label} disabled={readOnly} options={field.options || options[field.name]?.map((item) => ({ value: item._id, label: field.optionLabel(item) }))} placeholder={field.nullable ? 'None' : 'Select…'} error={errors[field.name]?.message} {...register(field.name, { required: field.required ? `${field.label} is required.` : false })}/> : <Input label={field.label} type={field.type || 'text'} readOnly={readOnly} hint={field.hint} error={errors[field.name]?.message} {...register(field.name, { required: field.required ? `${field.label} is required.` : false })}/>}
    </div>)}</div>
    <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4"><Button type="button" variant="outline" onClick={onClose}>Close</Button>{!readOnly && <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Saving…' : 'Save record'}</Button>}</div>
  </form>;
}

export function ResourcePage({ path }) {
  const config = configByPath[path]; const [rows, setRows] = useState([]); const [loading, setLoading] = useState(true); const [search, setSearch] = useState(''); const [modal, setModal] = useState(null);
  const load = () => { setLoading(true); api.get(config.endpoint, { params: { limit: 100, search } }).then((r) => setRows(payload(r))).catch((e) => toast.error(e.userMessage)).finally(() => setLoading(false)); };
  useEffect(() => { const id = setTimeout(load, 150); return () => clearTimeout(id); }, [config.endpoint, search]);
  const fieldsByKey = useMemo(() => Object.fromEntries(config.fields.map((f) => [f.name, f])), [config]);
  const save = async (value) => { const body = { ...value }; for (const f of config.fields) if (body[f.name] === '') delete body[f.name]; if (modal?.row?._id) await api.put(`${config.endpoint}/${modal.row._id}`, body); else await api.post(config.endpoint, body); toast.success(`${config.noun} saved.`); setModal(null); load(); };
  const toggle = async (row) => { try { await api.put(`${config.endpoint}/${row._id}`, { ...valuesFor(row, config), isActive: !row.isActive }); toast.success(`${config.noun} ${row.isActive ? 'deactivated' : 'activated'}.`); load(); } catch (e) { toast.error(e.userMessage); } };
  const remove = async (row) => { if (!window.confirm(`Delete ${display(row, config.columns[1][0])}?`)) return; try { await api.delete(`${config.endpoint}/${row._id}`); toast.success(`${config.noun} deleted.`); load(); } catch (e) { toast.error(e.userMessage); } };
  return <>
    <PageTitle title={config.title} description={config.description} action={<Button onClick={() => setModal({ mode: 'new' })}><Plus size={16}/> Add {config.noun}</Button>}/>
    <Panel><div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between"><SearchBox value={search} onChange={(e) => setSearch(e.target.value)}/><div className="text-xs text-slate-400">{rows.length} records</div></div>
      {loading ? <Loading/> : rows.length === 0 ? <EmptyState title={search ? 'No matching records' : `No ${config.title.toLowerCase()} yet`} description={search ? 'Try a different search term.' : `Add a ${config.noun} or import data from Excel.`}/> : <div className="overflow-x-auto"><table className="w-full min-w-[690px] text-left text-sm"><thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-400"><tr>{config.columns.map(([, label]) => <th key={label} className="px-4 py-3 font-semibold">{label}</th>)}<th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 text-right font-semibold">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row) => <tr key={row._id} className="hover:bg-slate-50/80">{config.columns.map(([field]) => <td key={field} className="max-w-[250px] truncate px-4 py-3.5 text-slate-600">{display(row, field)}</td>)}<td className="px-4 py-3.5"><span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${row.isActive === false ? 'bg-slate-100 text-slate-500' : 'bg-emerald-50 text-emerald-700'}`}>{row.isActive === false ? 'Inactive' : 'Active'}</span></td><td className="px-4 py-3.5"><div className="flex justify-end gap-1"><button title="View" onClick={() => setModal({ mode: 'view', row })} className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-blue-600"><Eye size={16}/></button><button title="Edit" onClick={() => setModal({ mode: 'edit', row })} className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-blue-600"><Pencil size={16}/></button><button title={row.isActive ? 'Deactivate' : 'Activate'} onClick={() => toggle(row)} className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-amber-600"><Power size={16}/></button><button title="Delete" onClick={() => remove(row)} className="rounded-md p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={16}/></button></div></td></tr>)}</tbody></table></div>}
    </Panel>
    {modal && <Modal title={`${modal.mode === 'new' ? 'Add' : modal.mode === 'edit' ? 'Edit' : 'View'} ${config.noun}`} onClose={() => setModal(null)}><ResourceEditor config={config} initial={modal.mode === 'new' ? blank(config) : valuesFor(modal.row, config)} readOnly={modal.mode === 'view'} onSave={save} onClose={() => setModal(null)}/></Modal>}
  </>;
}
