import { Fragment, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ChevronDown, ChevronRight, Eye, Layers, Pencil, Plus, Power, Trash2 } from 'lucide-react';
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

function SubCompanyManager({ company }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [editing, setEditing] = useState(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    let current = true;
    setLoading(true);
    api.get(`/companies/${company._id}/sb-classes`)
      .then((response) => { if (current) setRows(payload(response)); })
      .catch((error) => { if (current) toast.error(error.userMessage); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [company._id, refreshKey]);

  const resetForm = () => { setEditing(null); setCode(''); setName(''); setDescription(''); };
  const editRow = (row) => { setEditing(row); setCode(row.code || ''); setName(row.name || ''); setDescription(row.description || ''); };
  const save = async (event) => {
    event.preventDefault();
    if (!name.trim()) { toast.error('Enter a sub-company name.'); return; }
    setSaving(true);
    try {
      let assignedCode = code.trim().toUpperCase();
      if (!assignedCode) {
        const baseCode = `${company.code}-${name}`.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toUpperCase().slice(0, 60) || `COMPANY-SUB-${rows.length + 1}`;
        const usedCodes = new Set(rows.filter((row) => row._id !== editing?._id).map((row) => row.code.toUpperCase()));
        assignedCode = baseCode;
        let suffix = 2;
        while (usedCodes.has(assignedCode)) { const tail = `-${suffix++}`; assignedCode = `${baseCode.slice(0, 60 - tail.length)}${tail}`; }
      }
      const body = { code: assignedCode, name: name.trim(), description: description.trim(), company: company._id, isActive: editing?.isActive ?? true };
      if (editing) await api.put(`/sb-classes/${editing._id}`, body);
      else await api.post('/sb-classes', body);
      toast.success(`Sub-company ${editing ? 'updated' : 'added'} for ${company.name}.`);
      resetForm();
      setRefreshKey((value) => value + 1);
    } catch (error) { toast.error(error.userMessage); }
    finally { setSaving(false); }
  };
  const toggle = async (row) => {
    try {
      await api.put(`/sb-classes/${row._id}`, { code: row.code, name: row.name, description: row.description || '', company: company._id, isActive: !row.isActive });
      toast.success(`Sub-company ${row.isActive ? 'deactivated' : 'activated'}.`);
      setRefreshKey((value) => value + 1);
    } catch (error) { toast.error(error.userMessage); }
  };
  const remove = async (row) => {
    if (!window.confirm(`Delete sub-company “${row.name}”?`)) return;
    try {
      await api.delete(`/sb-classes/${row._id}`);
      toast.success('Sub-company deleted.');
      if (editing?._id === row._id) resetForm();
      setRefreshKey((value) => value + 1);
    } catch (error) { toast.error(error.userMessage); }
  };

  return <div className="space-y-5">
    <div className="rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-800">Sub-companies added here belong to <strong>{company.name}</strong> and can be selected in P&amp;L and report filters.</div>
    <form onSubmit={save} className="rounded-xl border border-slate-200 p-4">
      <h3 className="mb-3 text-sm font-semibold text-ink">{editing ? 'Edit sub-company' : 'Add sub-company'}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input label="Sub-company code (optional)" value={code} onChange={(event) => setCode(event.target.value)} maxLength={60} hint="Leave blank to generate a code from the name." placeholder="Auto-generated if blank" />
        <Input label="Sub-company name" value={name} onChange={(event) => setName(event.target.value)} maxLength={180} required placeholder="Enter name" />
        <div className="sm:col-span-2"><Input label="Description (optional)" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Add a note" /></div>
      </div>
      <div className="mt-4 flex justify-end gap-2">{editing && <Button type="button" variant="outline" onClick={resetForm}>Cancel edit</Button>}<Button type="submit" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add sub-company'}</Button></div>
    </form>
    <div>
      <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold text-ink">Assigned sub-companies</h3><span className="text-xs text-slate-400">{rows.length} total</span></div>
      {loading ? <Loading label="Loading sub-companies"/> : rows.length === 0 ? <EmptyState title="No sub-companies assigned" description="Add one above to make it available for this company."/> : <div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="px-3 py-2.5 font-semibold">Code</th><th className="px-3 py-2.5 font-semibold">Sub-company</th><th className="px-3 py-2.5 font-semibold">Status</th><th className="px-3 py-2.5 text-right font-semibold">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row) => <tr key={row._id}><td className="px-3 py-3 text-slate-500">{row.code}</td><td className="px-3 py-3 font-medium text-slate-700">{row.name}</td><td className="px-3 py-3"><span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${row.isActive === false ? 'bg-slate-100 text-slate-500' : 'bg-emerald-50 text-emerald-700'}`}>{row.isActive === false ? 'Inactive' : 'Active'}</span></td><td className="px-3 py-2"><div className="flex justify-end gap-1"><button title="Edit sub-company" onClick={() => editRow(row)} className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-blue-600"><Pencil size={15}/></button><button title={row.isActive ? 'Deactivate' : 'Activate'} onClick={() => toggle(row)} className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-amber-600"><Power size={15}/></button><button title="Delete sub-company" onClick={() => remove(row)} className="rounded-md p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div>}
    </div>
  </div>;
}

function ExpandedSubCompanies({ company, columnCount }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get(`/companies/${company._id}/sb-classes`)
      .then((response) => { if (active) setRows(payload(response)); })
      .catch((error) => { if (active) toast.error(error.userMessage); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [company._id]);

  return <tr className="bg-slate-50/80">
    <td colSpan={columnCount} className="px-4 py-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div><h3 className="text-sm font-semibold text-ink">Sub-companies</h3><p className="mt-0.5 text-xs text-slate-400">Under {company.name}</p></div>
          {!loading && <span className="text-xs text-slate-400">{rows.length} total</span>}
        </div>
        {loading ? <Loading label="Loading sub-companies"/> : rows.length === 0 ? <EmptyState title="No sub-companies assigned" description="This company does not have any sub-companies yet."/> : <div className="overflow-x-auto rounded-lg border border-slate-100">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="px-3 py-2.5 font-semibold">Code</th><th className="px-3 py-2.5 font-semibold">Sub-company</th><th className="px-3 py-2.5 font-semibold">Description</th><th className="px-3 py-2.5 font-semibold">Status</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{rows.map((row) => <tr key={row._id} className="text-slate-600"><td className="px-3 py-2.5 text-slate-500">{row.code}</td><td className="px-3 py-2.5 font-medium text-slate-700">{row.name}</td><td className="px-3 py-2.5">{row.description || '—'}</td><td className="px-3 py-2.5"><span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${row.isActive === false ? 'bg-slate-100 text-slate-500' : 'bg-emerald-50 text-emerald-700'}`}>{row.isActive === false ? 'Inactive' : 'Active'}</span></td></tr>)}</tbody>
          </table>
        </div>}
      </div>
    </td>
  </tr>;
}

export function ResourcePage({ path }) {
  const config = configByPath[path]; const [rows, setRows] = useState([]); const [loading, setLoading] = useState(true); const [search, setSearch] = useState(''); const [modal, setModal] = useState(null); const [subCompanyCompany, setSubCompanyCompany] = useState(null); const [expandedCompanyId, setExpandedCompanyId] = useState(null);
  const load = () => { setLoading(true); api.get(config.endpoint, { params: { limit: 100, search } }).then((r) => setRows(payload(r))).catch((e) => toast.error(e.userMessage)).finally(() => setLoading(false)); };
  useEffect(() => { const id = setTimeout(load, 150); return () => clearTimeout(id); }, [config.endpoint, search]);
  const fieldsByKey = useMemo(() => Object.fromEntries(config.fields.map((f) => [f.name, f])), [config]);
  const save = async (value) => { const body = { ...value }; for (const f of config.fields) if (body[f.name] === '') delete body[f.name]; if (modal?.row?._id) await api.put(`${config.endpoint}/${modal.row._id}`, body); else await api.post(config.endpoint, body); toast.success(`${config.noun} saved.`); setModal(null); load(); };
  const toggle = async (row) => { try { await api.put(`${config.endpoint}/${row._id}`, { ...valuesFor(row, config), isActive: !row.isActive }); toast.success(`${config.noun} ${row.isActive ? 'deactivated' : 'activated'}.`); load(); } catch (e) { toast.error(e.userMessage); } };
  const remove = async (row) => { if (!window.confirm(`Delete ${display(row, config.columns[1][0])}?`)) return; try { await api.delete(`${config.endpoint}/${row._id}`); toast.success(`${config.noun} deleted.`); load(); } catch (e) { toast.error(e.userMessage); } };
  const toggleCompanyExpansion = (event, row) => {
    if (event.target.closest('button')) return;
    setExpandedCompanyId((current) => current === row._id ? null : row._id);
  };
  return <>
    <PageTitle title={config.title} description={config.description} action={<Button onClick={() => setModal({ mode: 'new' })}><Plus size={16}/> Add {config.noun}</Button>}/>
    <Panel><div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between"><SearchBox value={search} onChange={(e) => setSearch(e.target.value)}/><div className="text-xs text-slate-400">{rows.length} records</div></div>
      {loading ? <Loading/> : rows.length === 0 ? <EmptyState title={search ? 'No matching records' : `No ${config.title.toLowerCase()} yet`} description={search ? 'Try a different search term.' : `Add a ${config.noun} or import data from Excel.`}/> : <div className="overflow-x-auto"><table className="w-full min-w-[690px] text-left text-sm"><thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-400"><tr>{config.columns.map(([, label]) => <th key={label} className="px-4 py-3 font-semibold">{label}</th>)}<th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 text-right font-semibold">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map((row) => <Fragment key={row._id}>
        <tr onDoubleClick={path === '/companies' ? (event) => toggleCompanyExpansion(event, row) : undefined} title={path === '/companies' ? 'Double-click to show sub-companies' : undefined} className={`hover:bg-slate-50/80 ${path === '/companies' ? 'cursor-pointer' : ''}`}>
          {config.columns.map(([field], index) => <td key={field} className="max-w-[250px] truncate px-4 py-3.5 text-slate-600">{path === '/companies' && index === 0 ? <span className="inline-flex items-center gap-1.5">{expandedCompanyId === row._id ? <ChevronDown size={14} className="text-blue-600"/> : <ChevronRight size={14} className="text-slate-400"/>}{display(row, field)}</span> : display(row, field)}</td>)}
          <td className="px-4 py-3.5"><span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${row.isActive === false ? 'bg-slate-100 text-slate-500' : 'bg-emerald-50 text-emerald-700'}`}>{row.isActive === false ? 'Inactive' : 'Active'}</span></td>
          <td className="px-4 py-3.5"><div className="flex justify-end gap-1">{path === '/companies' && <button title="Manage sub-companies" onClick={() => setSubCompanyCompany(row)} className="rounded-md p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-600"><Layers size={16}/></button>}<button title="View" onClick={() => setModal({ mode: 'view', row })} className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-blue-600"><Eye size={16}/></button><button title="Edit" onClick={() => setModal({ mode: 'edit', row })} className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-blue-600"><Pencil size={16}/></button><button title={row.isActive ? 'Deactivate' : 'Activate'} onClick={() => toggle(row)} className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-amber-600"><Power size={16}/></button><button title="Delete" onClick={() => remove(row)} className="rounded-md p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={16}/></button></div></td>
        </tr>
        {path === '/companies' && expandedCompanyId === row._id && <ExpandedSubCompanies company={row} columnCount={config.columns.length + 2}/>}
      </Fragment>)}</tbody></table></div>}
    </Panel>
    {modal && <Modal title={`${modal.mode === 'new' ? 'Add' : modal.mode === 'edit' ? 'Edit' : 'View'} ${config.noun}`} onClose={() => setModal(null)}><ResourceEditor config={config} initial={modal.mode === 'new' ? blank(config) : valuesFor(modal.row, config)} readOnly={modal.mode === 'view'} onSave={save} onClose={() => setModal(null)}/></Modal>}
    {subCompanyCompany && <Modal title={`Sub-companies — ${subCompanyCompany.name}`} onClose={() => setSubCompanyCompany(null)} wide><SubCompanyManager key={subCompanyCompany._id} company={subCompanyCompany}/></Modal>}
  </>;
}
