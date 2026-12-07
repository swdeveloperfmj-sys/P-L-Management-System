import { Fragment, useEffect, useState } from 'react';
import { Check, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, payload } from '../lib/api.js';
import { formatMoney } from '../lib/format.js';
import { useSettings } from '../context/SettingsContext.jsx';
import PageTitle from '../components/PageTitle.jsx';
import { Button, EmptyState, Input, Panel, Select } from '../components/Ui.jsx';

const moneyPattern = /^-?\d{1,14}(?:\.\d{1,2})?$/;
const companyWideOption = '__company_wide__';

function idOf(value) { return String(value?._id || value || ''); }
function newRuleRow() { return { company: '', sbClass: '', companyWide: false, percentage: '' }; }
function basisPoints(value) { return Math.round(Number(value) * 100); }
function formatPercentage(value) { return Number(value).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1'); }
function centsFromAmount(value) {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) return null;
  const magnitude = BigInt(match[2]) * 100n + BigInt(((match[3] || '') + '00').slice(0, 2));
  return match[1] ? -magnitude : magnitude;
}
function amountFromCents(value) {
  const sign = value < 0n ? '-' : '';
  const magnitude = value < 0n ? -value : value;
  return `${sign}${magnitude / 100n}.${String(magnitude % 100n).padStart(2, '0')}`;
}
function splitPreview(totalCents, rows) {
  const sign = totalCents < 0n ? -1n : 1n;
  const magnitude = totalCents < 0n ? -totalCents : totalCents;
  const shares = rows.map((row, index) => {
    const numerator = magnitude * BigInt(basisPoints(row.percentage));
    return { row, index, cents: numerator / 10000n, remainder: numerator % 10000n };
  });
  const allocated = shares.reduce((sum, share) => sum + share.cents, 0n);
  let remainderCents = magnitude - allocated;
  const order = [...shares].sort((left, right) => left.remainder === right.remainder ? left.index - right.index : left.remainder > right.remainder ? -1 : 1);
  for (let index = 0; remainderCents > 0n; index += 1, remainderCents -= 1n) order[index].cents += 1n;
  return shares.map((share) => ({ ...share.row, amount: amountFromCents(share.cents * sign) }));
}

export default function CommonExpensesPage() {
  const { currency } = useSettings();
  const [rules, setRules] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [expenseCategories, setExpenseCategories] = useState([]);
  const [subCompaniesByCompany, setSubCompaniesByCompany] = useState({});
  const [allocations, setAllocations] = useState([]);
  const [selectedLocation, setSelectedLocation] = useState('');
  const [creatingLocation, setCreatingLocation] = useState(false);
  const [newLocation, setNewLocation] = useState('');
  const [draftRows, setDraftRows] = useState([]);
  const [form, setForm] = useState({ type: 'actual', accountCategory: '', amount: '' });
  const [loading, setLoading] = useState(true);
  const [savingRules, setSavingRules] = useState(false);
  const [posting, setPosting] = useState(false);
  const [deleting, setDeleting] = useState('');
  const [editingAllocation, setEditingAllocation] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [updatingAllocation, setUpdatingAllocation] = useState('');

  const selectedRule = rules.find((rule) => rule.mainLocation === selectedLocation);
  const locationForRule = creatingLocation ? newLocation.trim().toUpperCase() : selectedLocation;
  const percentageTotal = draftRows.reduce((total, row) => total + (row.percentage === '' ? 0 : basisPoints(row.percentage)), 0);
  const selectedTargets = draftRows.filter((row) => row.company).map((row) => `${row.company}:${row.sbClass || (row.companyWide ? 'company-wide' : 'unselected')}`);
  const hasDuplicateTargets = new Set(selectedTargets).size !== selectedTargets.length;
  const canSaveRules = Boolean(locationForRule) && draftRows.length > 0 && percentageTotal === 10000 && !hasDuplicateTargets
    && draftRows.every((row) => row.company && (row.sbClass || row.companyWide) && row.percentage !== '');
  const amountCents = moneyPattern.test(form.amount) ? centsFromAmount(form.amount) : null;
  const previewRows = selectedRule && amountCents !== null ? splitPreview(amountCents, selectedRule.rows) : [];
  const selectedCategory = expenseCategories.find((category) => idOf(category) === form.accountCategory);
  const rulesNeedTargets = rules.some((rule) => rule.rows?.some((row) => !idOf(row.sbClass) && !row.companyWide));
  const canPost = Boolean(selectedRule && selectedRule.rows.length && selectedRule.rows.every((row) => idOf(row.sbClass) || row.companyWide)
    && selectedRule.rows.reduce((total, row) => total + basisPoints(row.percentage), 0) === 10000
    && form.accountCategory && form.amount && amountCents !== null && form.type);

  const load = async () => {
    try {
      const [ruleResponse, companyResponse, categoryResponse, allocationResponse] = await Promise.all([
        api.get('/common-expenses/rules'),
        api.get('/companies?limit=100'),
        api.get('/account-categories?limit=100&isActive=true'),
        api.get('/common-expenses/allocations?limit=50')
      ]);
      const loadedRules = payload(ruleResponse);
      const loadedCompanies = payload(companyResponse).filter((company) => company.isActive !== false);
      const loadedExpenseCategories = payload(categoryResponse).filter((category) =>
        ['operating_expense', 'other_expense'].includes(category.statementGroup)
        && !['OPEX', 'OEXP'].includes(String(category.code || '').toUpperCase())
        && !['DISCOUNT', 'VAT', 'SSCL'].includes(String(category.name || '').trim().toUpperCase())
      );
      const subCompanyPairs = await Promise.all(loadedCompanies.map(async (company) => {
        const response = await api.get(`/companies/${company._id}/sb-classes`);
        return [company._id, payload(response).filter((subCompany) => subCompany.isActive !== false)];
      }));
      setRules(loadedRules);
      setCompanies(loadedCompanies);
      setExpenseCategories(loadedExpenseCategories);
      setSubCompaniesByCompany(Object.fromEntries(subCompanyPairs));
      setAllocations(payload(allocationResponse));
      if (!selectedLocation && loadedRules.length) setSelectedLocation(loadedRules[0].mainLocation);
    } catch (error) { toast.error(error.userMessage); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (creatingLocation) return;
    setDraftRows((selectedRule?.rows || []).map((row) => ({
      company: idOf(row.company),
      sbClass: idOf(row.sbClass),
      companyWide: Boolean(row.companyWide),
      percentage: String(row.percentage)
    })));
  }, [selectedLocation, selectedRule?.updatedAt, creatingLocation]);

  const startNewLocation = () => {
    setCreatingLocation(true);
    setSelectedLocation('');
    setNewLocation('');
    setDraftRows([newRuleRow()]);
  };
  const changeLocation = (value) => {
    setCreatingLocation(false);
    setNewLocation('');
    setSelectedLocation(value);
  };
  const updateRuleRow = (index, field, value) => setDraftRows((current) => current.map((row, rowIndex) => {
    if (rowIndex !== index) return row;
    if (field === 'company') return { ...row, company: value, sbClass: '', companyWide: Boolean(value) };
    if (field === 'sbClass') return value === companyWideOption
      ? { ...row, sbClass: '', companyWide: true }
      : { ...row, sbClass: value, companyWide: false };
    return { ...row, [field]: value };
  }));

  const saveRules = async () => {
    if (!canSaveRules) return toast.error('Complete every rule and make the percentages total exactly 100%.');
    setSavingRules(true);
    try {
      const response = await api.put(`/common-expenses/rules/${encodeURIComponent(locationForRule)}`, {
        rows: draftRows.map((row) => ({ ...row, percentage: Number(row.percentage) }))
      });
      const saved = payload(response);
      setRules((current) => [...current.filter((rule) => rule.mainLocation !== saved.mainLocation), saved].sort((a, b) => a.mainLocation.localeCompare(b.mainLocation)));
      setSelectedLocation(saved.mainLocation);
      setCreatingLocation(false);
      setNewLocation('');
      toast.success(`Allocation rules for ${saved.mainLocation} saved. Existing allocations are unchanged.`);
    } catch (error) { toast.error(error.userMessage); }
    finally { setSavingRules(false); }
  };

  const postAllocation = async () => {
    if (!canPost || !selectedRule) return toast.error('Choose a location and enter a valid amount.');
    setPosting(true);
    try {
      const postingDate = new Date();
      const response = await api.post('/common-expenses/allocate', {
        mainLocation: selectedRule.mainLocation,
        financialYear: String(postingDate.getFullYear()),
        month: postingDate.getMonth() + 1,
        type: form.type,
        accountCategory: form.accountCategory,
        amount: form.amount,
        expectedRuleUpdatedAt: selectedRule.updatedAt
      });
      const saved = payload(response);
      setAllocations((current) => [saved, ...current].slice(0, 50));
      setForm((current) => ({ ...current, amount: '' }));
      toast.success(`Common expense split across ${saved.rows.length} allocation targets.`);
    } catch (error) { toast.error(error.userMessage); }
    finally { setPosting(false); }
  };

  const startEditingAllocation = (allocation) => {
    setEditingAllocation(String(allocation._id));
    setEditAmount(String(allocation.totalAmount));
  };

  const cancelEditingAllocation = () => {
    setEditingAllocation('');
    setEditAmount('');
  };

  const updateAllocation = async (allocation) => {
    if (!moneyPattern.test(editAmount)) return toast.error('Enter a valid amount with up to two decimal places.');
    setUpdatingAllocation(String(allocation._id));
    try {
      const response = await api.put(`/common-expenses/allocations/${allocation._id}`, {
        amount: editAmount,
        expectedUpdatedAt: allocation.updatedAt
      });
      const saved = payload(response);
      setAllocations((current) => current.map((row) => row._id === saved._id ? saved : row));
      cancelEditingAllocation();
      toast.success('Allocation amount updated using its saved percentages.');
    } catch (error) { toast.error(error.userMessage); }
    finally { setUpdatingAllocation(''); }
  };

  const removeAllocation = async (allocation) => {
    if (!window.confirm(`Remove the full ${formatMoney(allocation.totalAmount, currency)} allocation for ${allocation.mainLocation}?`)) return;
    setDeleting(String(allocation._id));
    try {
      await api.delete(`/common-expenses/allocations/${allocation._id}`);
      setAllocations((current) => current.filter((row) => row._id !== allocation._id));
      toast.success('Common expense allocation removed.');
    } catch (error) { toast.error(error.userMessage); }
    finally { setDeleting(''); }
  };

  return <>
    <PageTitle title="Common Expenses" description="Set percentages for each company or sub-company under a main location. Posted amounts are split into the matching P&L entries."/>
    {loading ? <Panel className="p-12 text-center text-sm text-slate-400">Loading common expense settings...</Panel> : <>
      {!rules.length && <Panel className="mb-4 border-blue-100 bg-blue-50/70 p-4 text-sm leading-6 text-blue-900">Initial CRS and KCC rules are added by running <strong>npm run seed</strong> in the Backend folder. You can also create a location below and enter its allocation rows.</Panel>}
      {rulesNeedTargets && <Panel className="mb-4 border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">Some existing rules do not have a target selected. For CRS and KCC defaults, run <strong>npm run seed</strong> in the Backend folder once, then refresh this page. You can also select a sub-company or company-wide target below.</Panel>}

      <Panel className="mb-4 overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-semibold text-ink">Allocation rules</h2><p className="mt-1 text-xs text-slate-400">Each main location must total 100%. Changes apply to new allocations only.</p></div>
        <div className="grid gap-4 p-5 lg:grid-cols-[minmax(200px,1fr)_auto]"><div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          {!creatingLocation ? <Select label="Main location" value={selectedLocation} onChange={(event) => changeLocation(event.target.value)} options={rules.map((rule) => ({ value: rule.mainLocation, label: rule.mainLocation }))} placeholder="Select location"/> : <Input label="New main location" value={newLocation} onChange={(event) => setNewLocation(event.target.value)} maxLength={60} placeholder="e.g. CRS"/>}
          <Button type="button" variant="outline" onClick={creatingLocation ? () => { setCreatingLocation(false); setNewLocation(''); setSelectedLocation(rules[0]?.mainLocation || ''); } : startNewLocation}><Plus size={15}/>{creatingLocation ? 'Cancel' : 'New location'}</Button>
        </div><div className="self-end text-right text-sm"><span className="text-slate-500">Total:</span> <strong className={percentageTotal === 10000 ? 'text-emerald-700' : 'text-rose-600'}>{(percentageTotal / 100).toFixed(2)}%</strong></div></div>
        {!draftRows.length ? <EmptyState title="Choose a location" description="Select a main location or create one to manage its allocation rules."/> : <>
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3 text-left">Allocated company</th><th className="px-4 py-3 text-left">Sub-company</th><th className="w-40 px-4 py-3 text-right">Percentage</th><th className="w-14 px-3 py-3"/></tr></thead>
            <tbody className="divide-y divide-slate-100">{draftRows.map((row, index) => <tr key={`${index}-${row.company}-${row.sbClass}`}>
              <td className="px-3 py-2"><select value={row.company} onChange={(event) => updateRuleRow(index, 'company', event.target.value)} className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 outline-none focus:border-blue-400"><option value="">Select company</option>{companies.map((company) => <option key={company._id} value={company._id}>{company.name}</option>)}</select></td>
              <td className="px-3 py-2"><select value={row.sbClass || (row.companyWide ? companyWideOption : '')} onChange={(event) => updateRuleRow(index, 'sbClass', event.target.value)} disabled={!row.company} className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 outline-none focus:border-blue-400 disabled:bg-slate-50"><option value="">{row.company ? 'Choose a target' : 'Select a company first'}</option><option value={companyWideOption}>Company-wide (no sub-company)</option>{(subCompaniesByCompany[row.company] || []).map((subCompany) => <option key={subCompany._id} value={subCompany._id}>{subCompany.name}</option>)}</select></td>
              <td className="px-3 py-2"><input type="number" min="0" max="100" step="0.01" value={row.percentage} onChange={(event) => updateRuleRow(index, 'percentage', event.target.value)} placeholder="0.00" className="w-full rounded-md border border-slate-200 px-3 py-2 text-right tabular-nums outline-none focus:border-blue-400"/></td>
              <td className="px-3 py-2 text-center"><button type="button" title="Remove row" onClick={() => setDraftRows((current) => current.filter((_, rowIndex) => rowIndex !== index))} className="rounded-md p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15}/></button></td>
            </tr>)}</tbody>
          </table></div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4"><div>{hasDuplicateTargets && <p className="mb-2 text-xs text-rose-600">Each allocation target can only appear once for this location.</p>}<Button type="button" variant="outline" onClick={() => setDraftRows((current) => [...current, newRuleRow()])}><Plus size={15}/>Add allocation row</Button><p className="mt-2 text-xs text-slate-400">Manage sub-company names under Companies. Companies without one can use the company-wide option.</p></div><Button type="button" onClick={saveRules} disabled={savingRules || !canSaveRules}><Save size={15}/>{savingRules ? 'Saving...' : 'Save rules'}</Button></div>
        </>}
      </Panel>

      <Panel className="mb-4 overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-semibold text-ink">Allocate common expense</h2><p className="mt-1 text-xs text-slate-400">Choose its P&amp;L category, then split the amount across the saved company and sub-company percentages.</p></div>
        <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4">
          <Select label="Main location" value={selectedLocation} onChange={(event) => changeLocation(event.target.value)} options={rules.map((rule) => ({ value: rule.mainLocation, label: rule.mainLocation }))} placeholder="Select location"/>
          <Select label="P&L expense category" value={form.accountCategory} onChange={(event) => setForm((current) => ({ ...current, accountCategory: event.target.value }))} options={expenseCategories.map((category) => ({ value: idOf(category), label: category.name }))} placeholder="Select expense category" disabled={!expenseCategories.length}/>
          <Select label="Entry type" value={form.type} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value }))} options={[{ value: 'actual', label: 'Actual' }, { value: 'accrual', label: 'Predicted' }]}/>
          <Input label={`Total amount (${currency})`} value={form.amount} onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))} inputMode="decimal" placeholder="0.00" hint="The total is split to the nearest cent."/>
        </div>
        <p className="px-5 pb-4 text-xs text-slate-400">Posting period is the current month. Each allocated entry is added to the selected P&amp;L category.</p>
        {selectedRule && amountCents !== null && form.amount !== '' && <div className="border-t border-slate-100 px-5 py-4">
          <h3 className="mb-3 text-sm font-semibold text-ink">Allocation preview - {selectedRule.mainLocation}{selectedCategory ? ` · ${selectedCategory.name}` : ''}</h3>
          <div className="overflow-x-auto rounded-lg border border-slate-100"><table className="w-full min-w-[680px] text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-400"><tr><th className="px-4 py-2.5 text-left">Sub-company</th><th className="px-4 py-2.5 text-left">Allocated company</th><th className="px-4 py-2.5 text-right">Percentage</th><th className="px-4 py-2.5 text-right">Allocated amount</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{previewRows.map((row, index) => <tr key={`${idOf(row.sbClass) || idOf(row.company)}-${index}`}><td className="px-4 py-2.5 text-slate-600">{row.sbClass?.name || (row.companyWide ? 'Company-wide (no sub-company)' : 'Target not selected')}</td><td className="px-4 py-2.5 text-slate-600">{row.company?.name || 'Company'}</td><td className="px-4 py-2.5 text-right tabular-nums">{formatPercentage(row.percentage)}%</td><td className="px-4 py-2.5 text-right font-medium tabular-nums">{formatMoney(row.amount, currency)}</td></tr>)}</tbody>
            <tfoot className="border-t border-slate-200 bg-slate-50"><tr><td colSpan="3" className="px-4 py-2.5 font-semibold">Total allocated</td><td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatMoney(form.amount, currency)}</td></tr></tfoot>
          </table></div>
          <div className="mt-3 flex justify-end"><Button type="button" onClick={postAllocation} disabled={!canPost || posting}><Save size={15}/>{posting ? 'Posting...' : 'Post allocation'}</Button></div>
        </div>}
      </Panel>

      <Panel className="overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-semibold text-ink">Recent allocations</h2><p className="mt-1 text-xs text-slate-400">Each allocation keeps a snapshot of the percentages used when it was posted. Edit its total to recalculate the split from that snapshot.</p></div>
        {!allocations.length ? <EmptyState title="No allocations posted" description="Common expense allocations will appear here after posting."/> : <div className="overflow-x-auto"><table className="w-full min-w-[940px] text-sm">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3 text-left">Location / period</th><th className="px-4 py-3 text-left">Category</th><th className="px-4 py-3 text-left">Type</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3 text-left">Allocated to</th><th className="w-24 px-3 py-3"/></tr></thead>
          <tbody className="divide-y divide-slate-100">{allocations.map((allocation) => {
            const isEditing = editingAllocation === String(allocation._id);
            const previewCents = isEditing && moneyPattern.test(editAmount) ? centsFromAmount(editAmount) : null;
            const editedRows = previewCents === null ? null : splitPreview(previewCents, allocation.rows || []);
            return <Fragment key={allocation._id}>
              <tr>
                <td className="px-4 py-3 font-medium text-slate-700">{allocation.mainLocation} / {allocation.financialYear}/{String(allocation.month).padStart(2, '0')}</td>
                <td className="px-4 py-3 text-slate-600">{allocation.accountCategory?.name || 'Expense'}</td>
                <td className="px-4 py-3 text-slate-600">{allocation.type === 'accrual' ? 'Predicted' : 'Actual'}</td>
                <td className="px-4 py-3 text-right tabular-nums">{isEditing
                  ? <input aria-label="Updated allocation total" type="text" inputMode="decimal" value={editAmount} onChange={(event) => setEditAmount(event.target.value)} className="w-36 rounded-md border border-slate-200 px-3 py-2 text-right tabular-nums outline-none focus:border-blue-400"/>
                  : formatMoney(allocation.totalAmount, currency)}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{(allocation.rows || []).map((row) => `${row.sbClass?.name || 'Company-wide'} (${row.company?.name || 'Company'}) ${formatPercentage(row.percentage)}% - ${formatMoney(row.amount, currency)}`).join(' / ')}</td>
                <td className="px-3 py-3 text-center"><div className="flex justify-center">
                  {isEditing ? <>
                    <button type="button" title="Save allocation amount" disabled={updatingAllocation === String(allocation._id)} onClick={() => updateAllocation(allocation)} className="rounded-md p-2 text-emerald-600 hover:bg-emerald-50 disabled:opacity-50"><Check size={15}/></button>
                    <button type="button" title="Cancel editing" disabled={updatingAllocation === String(allocation._id)} onClick={cancelEditingAllocation} className="rounded-md p-2 text-slate-400 hover:bg-slate-100 disabled:opacity-50"><X size={15}/></button>
                  </> : <>
                    <button type="button" title="Edit allocation amount" disabled={Boolean(editingAllocation) || deleting === String(allocation._id)} onClick={() => startEditingAllocation(allocation)} className="rounded-md p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-600 disabled:opacity-50"><Pencil size={15}/></button>
                    <button type="button" title="Remove full allocation" disabled={Boolean(editingAllocation) || deleting === String(allocation._id)} onClick={() => removeAllocation(allocation)} className="rounded-md p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"><Trash2 size={15}/></button>
                  </>}
                </div></td>
              </tr>
              {isEditing && <tr className="bg-blue-50/50">
                <td colSpan="6" className="px-4 pb-4 pt-2">
                  <div className="mb-2 text-sm font-semibold text-ink">Allocation preview - {allocation.mainLocation}</div>
                  {editedRows ? <div className="overflow-x-auto rounded-lg border border-slate-100 bg-white"><table className="w-full min-w-[620px] text-sm">
                    <thead className="bg-slate-50 text-[11px] uppercase text-slate-400"><tr><th className="px-4 py-2.5 text-left">Sub-company</th><th className="px-4 py-2.5 text-left">Allocated company</th><th className="px-4 py-2.5 text-right">Percentage</th><th className="px-4 py-2.5 text-right">Allocated amount</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">{editedRows.map((row, index) => <tr key={`${idOf(row.sbClass) || idOf(row.company)}-${index}`}><td className="px-4 py-2.5 text-slate-600">{row.sbClass?.name || 'Company-wide (no sub-company)'}</td><td className="px-4 py-2.5 text-slate-600">{row.company?.name || 'Company'}</td><td className="px-4 py-2.5 text-right tabular-nums">{formatPercentage(row.percentage)}%</td><td className="px-4 py-2.5 text-right font-medium tabular-nums">{formatMoney(row.amount, currency)}</td></tr>)}</tbody>
                    <tfoot className="border-t border-slate-200 bg-slate-50"><tr><td colSpan="3" className="px-4 py-2.5 font-semibold">Total allocated</td><td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatMoney(editAmount, currency)}</td></tr></tfoot>
                  </table></div> : <p className="text-xs text-slate-500">Enter a valid amount with up to two decimal places to preview the split.</p>}
                </td>
              </tr>}
            </Fragment>;
          })}</tbody>
        </table></div>}
      </Panel>
    </>}
  </>;
}
