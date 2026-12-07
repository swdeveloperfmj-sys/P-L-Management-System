import { useEffect, useMemo, useState } from 'react';
import { Check, FileUp, Pencil, Plus, Trash2, Upload, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api, payload } from '../lib/api.js';
import { formatMoney } from '../lib/format.js';
import PageTitle from '../components/PageTitle.jsx';
import ReportingMonthPicker from '../components/ReportingMonthPicker.jsx';
import { Button, EmptyState, Input, Loading, Modal, Panel, SearchBox, Select } from '../components/Ui.jsx';

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const blankEmployee = () => ({ employeeNo: '', epfNo: '', name: '', department: '', location: '', costCentre: '', designation: '', company: '', sbClass: '' });
const idOf = (value) => String(value?._id || value || '');

export default function EmployeesPage() {
  const [tab, setTab] = useState('employees');
  const [employees, setEmployees] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [subCompanies, setSubCompanies] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selected, setSelected] = useState([]);
  const [bulkCompany, setBulkCompany] = useState('');
  const [bulkSubCompany, setBulkSubCompany] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [employeeModal, setEmployeeModal] = useState(null);
  const [employeeModalOpen, setEmployeeModalOpen] = useState(false);
  const [employeeForm, setEmployeeForm] = useState(blankEmployee());
  const [savingEmployee, setSavingEmployee] = useState(false);
  const [deletingEmployee, setDeletingEmployee] = useState('');
  const [employeeFile, setEmployeeFile] = useState(null);
  const [employeePreview, setEmployeePreview] = useState(null);
  const [previewingEmployees, setPreviewingEmployees] = useState(false);
  const [importingEmployees, setImportingEmployees] = useState(false);
  const [salaryPeriod, setSalaryPeriod] = useState(() => ({ financialYear: String(new Date().getFullYear()), month: String(new Date().getMonth() + 1) }));
  const [salaryType, setSalaryType] = useState('actual');
  const [salaryFile, setSalaryFile] = useState(null);
  const [salaryPreview, setSalaryPreview] = useState(null);
  const [previewingSalary, setPreviewingSalary] = useState(false);
  const [importingSalary, setImportingSalary] = useState(false);
  const [salaryBatches, setSalaryBatches] = useState([]);
  const [deletingBatch, setDeletingBatch] = useState('');

  const readyEmployeeRows = useMemo(() => employeePreview?.rows?.filter((row) => !row.duplicate) || [], [employeePreview]);
  const readySalaryRows = useMemo(() => salaryPreview?.rows?.filter((row) => row.status === 'ready') || [], [salaryPreview]);
  const employeeCompanyOptions = companies.map((company) => ({ value: company._id, label: company.name }));
  const loadEmployees = () => {
    setLoading(true);
    api.get('/employees', { params: { limit: 100, search: search.trim() || undefined, ...(unassignedOnly ? { sbClass: 'unassigned' } : {}) } })
      .then((response) => setEmployees(payload(response)))
      .catch((error) => toast.error(error.userMessage))
      .finally(() => setLoading(false));
  };
  const loadSalaryBatches = () => api.get('/employees/salaries/batches?limit=100').then((response) => setSalaryBatches(payload(response))).catch((error) => toast.error(error.userMessage));

  useEffect(() => {
    api.get('/companies?limit=100')
      .then((response) => setCompanies(payload(response).filter((company) => company.isActive !== false)))
      .catch((error) => toast.error(error.userMessage));
    loadSalaryBatches();
  }, []);

  useEffect(() => {
    const timer = setTimeout(loadEmployees, 180);
    return () => clearTimeout(timer);
  }, [search, unassignedOnly, refreshKey]);

  const ensureSubCompanies = async (companyId) => {
    if (!companyId || subCompanies[companyId]) return subCompanies[companyId] || [];
    const response = await api.get(`/companies/${companyId}/sb-classes`);
    const rows = payload(response).filter((row) => row.isActive !== false);
    setSubCompanies((current) => ({ ...current, [companyId]: rows }));
    return rows;
  };

  const openEmployee = async (employee = null) => {
    const form = employee ? {
      employeeNo: employee.employeeNo || '', epfNo: employee.epfNo || '', name: employee.name || '',
      department: employee.department || '', location: employee.location || '', costCentre: employee.costCentre || '',
      designation: employee.designation || '', company: idOf(employee.company), sbClass: idOf(employee.sbClass)
    } : blankEmployee();
    if (form.company) await ensureSubCompanies(form.company).catch((error) => toast.error(error.userMessage));
    setEmployeeForm(form);
    setEmployeeModal(employee);
    setEmployeeModalOpen(true);
  };

  const updateEmployeeField = (field, value) => {
    setEmployeeForm((current) => ({ ...current, [field]: value, ...(field === 'company' ? { sbClass: '' } : {}) }));
    if (field === 'company') ensureSubCompanies(value).catch((error) => toast.error(error.userMessage));
  };

  const saveEmployee = async (event) => {
    event.preventDefault();
    setSavingEmployee(true);
    try {
      if (employeeModal) await api.put(`/employees/${employeeModal._id}`, employeeForm);
      else await api.post('/employees', employeeForm);
      toast.success(employeeModal ? 'Employee updated.' : 'Employee added.');
      setEmployeeModal(null); setEmployeeModalOpen(false);
      setRefreshKey((value) => value + 1);
    } catch (error) { toast.error(error.userMessage); }
    finally { setSavingEmployee(false); }
  };

  const deleteEmployee = async (employee) => {
    if (!window.confirm(`Delete ${employee.name} from the employee register? Existing salary entries will stay in the P&L.`)) return;
    setDeletingEmployee(employee._id);
    try {
      await api.delete(`/employees/${employee._id}`);
      toast.success('Employee deleted.');
      setSelected((current) => current.filter((id) => id !== employee._id));
      setRefreshKey((value) => value + 1);
    } catch (error) { toast.error(error.userMessage); }
    finally { setDeletingEmployee(''); }
  };

  const toggleSelected = (employeeId) => setSelected((current) => {
    if (current.includes(employeeId)) return current.filter((id) => id !== employeeId);
    if (current.length >= 100) { toast.error('Assign no more than 100 employees at a time.'); return current; }
    return [...current, employeeId];
  });
  const selectAllVisible = () => setSelected((current) => {
    if (employees.length && employees.every((employee) => current.includes(employee._id))) return current.filter((id) => !employees.some((employee) => employee._id === id));
    const next = [...new Set([...current, ...employees.map((employee) => employee._id)])];
    if (next.length > 100) { toast.error('Assign no more than 100 employees at a time.'); return current; }
    return next;
  });

  const assignSelected = async () => {
    if (!selected.length || !bulkCompany || !bulkSubCompany) return toast.error('Choose a company and sub-company for the selected employees.');
    setAssigning(true);
    try {
      const response = await api.put('/employees/bulk-assignment', { ids: selected, company: bulkCompany, sbClass: bulkSubCompany });
      toast.success(`${payload(response).updated} employee assignments updated.`);
      setSelected([]); setBulkCompany(''); setBulkSubCompany(''); setRefreshKey((value) => value + 1);
    } catch (error) { toast.error(error.userMessage); }
    finally { setAssigning(false); }
  };

  const previewEmployeeFile = async () => {
    if (!employeeFile) return toast.error('Choose the employee Excel file first.');
    const form = new FormData(); form.append('file', employeeFile);
    setPreviewingEmployees(true);
    try { setEmployeePreview(payload(await api.post('/employees/import/preview', form))); }
    catch (error) { toast.error(error.userMessage); }
    finally { setPreviewingEmployees(false); }
  };

  const importEmployees = async () => {
    if (!readyEmployeeRows.length) return;
    setImportingEmployees(true);
    try {
      const result = payload(await api.post('/employees/import/confirm', { rows: readyEmployeeRows }));
      toast.success(`${result.imported} employees imported. Assign them to sub-companies before importing salaries.`);
      setEmployeePreview(null); setEmployeeFile(null); setRefreshKey((value) => value + 1);
    } catch (error) { toast.error(error.userMessage); }
    finally { setImportingEmployees(false); }
  };

  const previewSalaryFile = async () => {
    if (!salaryFile) return toast.error('Choose a salary Excel file first.');
    if (!salaryPeriod.financialYear || !salaryPeriod.month) return toast.error('Choose the financial year and month.');
    const form = new FormData(); form.append('file', salaryFile);
    form.append('financialYear', salaryPeriod.financialYear); form.append('month', salaryPeriod.month); form.append('type', salaryType);
    setPreviewingSalary(true);
    try { setSalaryPreview(payload(await api.post('/employees/salaries/preview', form))); }
    catch (error) { toast.error(error.userMessage); }
    finally { setPreviewingSalary(false); }
  };

  const importSalaries = async () => {
    if (!salaryPreview || !readySalaryRows.length) return;
    setImportingSalary(true);
    try {
      const result = payload(await api.post('/employees/salaries/confirm', {
        financialYear: salaryPreview.financialYear, month: salaryPreview.month, type: salaryPreview.type,
        fileName: salaryPreview.fileName,
        rows: readySalaryRows.map(({ employeeId, salaryAmount }) => ({ employeeId, salaryAmount }))
      }));
      toast.success(`${result.imported} salary rows posted to the Salaries P&L category (${formatMoney(result.totalAmount)}).`);
      setSalaryPreview(null); setSalaryFile(null); await loadSalaryBatches(); setRefreshKey((value) => value + 1);
    } catch (error) { toast.error(error.userMessage); }
    finally { setImportingSalary(false); }
  };

  const removeSalaryBatch = async (batch) => {
    const typeLabel = batch.type === 'accrual' ? 'Predicted' : 'Actual';
    if (!window.confirm(`Remove the ${typeLabel} salary upload for ${months[batch.month - 1]} ${batch.financialYear}? This also removes its P&L entries.`)) return;
    setDeletingBatch(batch._id);
    try { await api.delete(`/employees/salaries/batches/${batch._id}`); toast.success('Salary upload removed.'); await loadSalaryBatches(); setRefreshKey((value) => value + 1); }
    catch (error) { toast.error(error.userMessage); }
    finally { setDeletingBatch(''); }
  };

  const changeBulkCompany = (value) => {
    setBulkCompany(value); setBulkSubCompany('');
    ensureSubCompanies(value).catch((error) => toast.error(error.userMessage));
  };

  return <>
    <PageTitle title="Employees & Salaries" description="Import the staff roster, assign each employee to a company and sub-company, then upload salary amounts separately." action={tab === 'employees' ? <Button onClick={() => openEmployee()}><Plus size={16}/>Add employee</Button> : <Button variant="outline" onClick={() => setTab('employees')}>Manage employees</Button>} />

    <div className="mb-5 flex gap-2 border-b border-slate-200">
      <button onClick={() => setTab('employees')} className={`border-b-2 px-3 py-2.5 text-sm font-medium ${tab === 'employees' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}><Users size={15} className="mr-2 inline"/>Employees</button>
      <button onClick={() => setTab('salaries')} className={`border-b-2 px-3 py-2.5 text-sm font-medium ${tab === 'salaries' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}><Upload size={15} className="mr-2 inline"/>Salary uploads</button>
    </div>

    {tab === 'employees' ? <>
      <input id="employee-excel-file" type="file" accept=".xls,.xlsx" className="hidden" onChange={(event) => { setEmployeeFile(event.target.files?.[0] || null); setEmployeePreview(null); event.target.value = ''; }} />
      <Panel className="mb-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-end"><SearchBox value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search employees..."/><label className="flex h-10 items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={unassignedOnly} onChange={(event) => setUnassignedOnly(event.target.checked)} className="rounded border-slate-300 text-blue-600"/>Show employees without a sub-company</label></div>
          <div className="flex flex-wrap items-center gap-2">{employeeFile && <span className="max-w-56 truncate text-xs text-slate-500">{employeeFile.name}</span>}<Button variant="outline" onClick={() => document.getElementById('employee-excel-file')?.click()}><FileUp size={15}/>{employeeFile ? 'Change roster file' : 'Select Excel roster'}</Button><Button onClick={previewEmployeeFile} disabled={!employeeFile || previewingEmployees}>{previewingEmployees ? 'Reading...' : 'Preview import'}</Button></div>
        </div>
        <p className="mt-2 text-xs text-slate-400">The roster import reads employee fields only. Bank and account details are ignored. New employees start without a company assignment.</p>
      </Panel>

      {selected.length > 0 && <Panel className="mb-4 p-4"><div className="grid grid-cols-1 gap-3 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-end"><div className="pb-2 text-sm font-medium text-slate-700">{selected.length} selected</div><Select label="Company" value={bulkCompany} onChange={(event) => changeBulkCompany(event.target.value)} options={employeeCompanyOptions} placeholder="Choose company"/><Select label="Sub-company" value={bulkSubCompany} onChange={(event) => setBulkSubCompany(event.target.value)} options={(subCompanies[bulkCompany] || []).map((row) => ({ value: row._id, label: row.name }))} placeholder={bulkCompany ? 'Choose sub-company' : 'Choose company first'} disabled={!bulkCompany}/><Button onClick={assignSelected} disabled={assigning || !bulkCompany || !bulkSubCompany}>{assigning ? 'Assigning...' : 'Assign selected'}</Button></div></Panel>}

      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><div><h2 className="text-sm font-semibold text-ink">Employee register</h2><p className="mt-0.5 text-xs text-slate-400">{employees.length} shown · choose rows to assign them together</p></div><Button variant="outline" onClick={() => setRefreshKey((value) => value + 1)}>Refresh</Button></div>
        {loading ? <Loading label="Loading employees"/> : employees.length === 0 ? <EmptyState title="No employees found" description="Add an employee or import the roster spreadsheet to get started."/> : <div className="overflow-x-auto"><table className="w-full min-w-[1040px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="w-10 px-4 py-3"><input type="checkbox" aria-label="Select all visible employees" checked={employees.length > 0 && employees.every((employee) => selected.includes(employee._id))} onChange={selectAllVisible} className="rounded border-slate-300 text-blue-600"/></th><th className="px-3 py-3">Employee</th><th className="px-3 py-3">Department / location</th><th className="px-3 py-3">Designation</th><th className="px-3 py-3">Company / sub-company</th><th className="px-4 py-3 text-right">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{employees.map((employee) => <tr key={employee._id} className="hover:bg-slate-50/70"><td className="px-4 py-3"><input type="checkbox" checked={selected.includes(employee._id)} onChange={() => toggleSelected(employee._id)} aria-label={`Select ${employee.name}`} className="rounded border-slate-300 text-blue-600"/></td><td className="px-3 py-3"><div className="font-medium text-slate-700">{employee.name}</div><div className="mt-0.5 text-xs text-slate-400">{employee.epfNo ? `EPF ${employee.epfNo}` : employee.employeeNo || 'No employee number'}</div></td><td className="px-3 py-3 text-slate-600">{employee.department || '—'}<div className="mt-0.5 text-xs text-slate-400">{[employee.location, employee.costCentre].filter(Boolean).join(' · ') || '—'}</div></td><td className="px-3 py-3 text-slate-600">{employee.designation || '—'}</td><td className="px-3 py-3">{employee.company && employee.sbClass ? <><div className="font-medium text-slate-700">{employee.company.name}</div><div className="mt-0.5 text-xs text-slate-400">{employee.sbClass.name}</div></> : <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">Needs assignment</span>}</td><td className="px-4 py-3 text-right"><div className="flex justify-end gap-1"><Button variant="outline" className="px-2.5 py-1.5" onClick={() => openEmployee(employee)}><Pencil size={14}/>Edit</Button><Button variant="danger" className="px-2.5 py-1.5" disabled={deletingEmployee === employee._id} onClick={() => deleteEmployee(employee)}><Trash2 size={14}/>{deletingEmployee === employee._id ? 'Deleting...' : 'Delete'}</Button></div></td></tr>)}</tbody></table></div>}
      </Panel>
    </> : <>
      <Panel className="mb-5 p-5">
        <div className="mb-4"><h2 className="text-sm font-semibold text-ink">Upload salary amounts</h2><p className="mt-1 text-xs text-slate-500">Use a separate .xls or .xlsx file with an EPF No (recommended) or Name column and a Salary Amount column. Salary rows go to the Salaries P&amp;L category.</p></div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ReportingMonthPicker label="Salary period" financialYear={salaryPeriod.financialYear} month={salaryPeriod.month} onChange={setSalaryPeriod}/>
          <Select label="Entry type" value={salaryType} onChange={(event) => setSalaryType(event.target.value)} options={[{ value: 'actual', label: 'Actual' }, { value: 'accrual', label: 'Predicted' }]}/>
          <label className="block text-sm"><span className="mb-1.5 block font-medium text-slate-700">Salary Excel file</span><input type="file" accept=".xls,.xlsx" onChange={(event) => { setSalaryFile(event.target.files?.[0] || null); setSalaryPreview(null); event.target.value = ''; }} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-blue-700"/></label>
          <div className="flex items-end"><Button className="w-full" onClick={previewSalaryFile} disabled={!salaryFile || previewingSalary}><Upload size={15}/>{previewingSalary ? 'Reading...' : 'Preview salary upload'}</Button></div>
        </div>
        <p className="mt-3 rounded-lg bg-blue-50 px-3 py-2.5 text-xs leading-5 text-blue-800">Each employee must already have a company and sub-company assignment. The preview matches the file to the employee register and lists rows that need fixing. One upload is allowed per period and entry type; remove the earlier upload to replace it.</p>
      </Panel>

      {salaryPreview && <Panel className="mb-5 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-sm font-semibold text-ink">Salary preview · {months[Number(salaryPreview.month) - 1]} {salaryPreview.financialYear} · {salaryPreview.type === 'actual' ? 'Actual' : 'Predicted'}</h2><p className="mt-1 text-xs text-slate-400">{salaryPreview.fileName} · {salaryPreview.readyCount} ready · {salaryPreview.blockedCount} need attention</p></div><Button onClick={importSalaries} disabled={!readySalaryRows.length || importingSalary}><Check size={15}/>{importingSalary ? 'Posting...' : `Post ${readySalaryRows.length} ready rows`}</Button></div>
        <div className="max-h-[480px] overflow-auto"><table className="w-full min-w-[820px] text-left text-sm"><thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="px-3 py-2.5">Row</th><th className="px-3 py-2.5">Employee</th><th className="px-3 py-2.5">Salary amount</th><th className="px-3 py-2.5">Sub-company assignment</th><th className="px-3 py-2.5">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{salaryPreview.rows.map((row) => <tr key={`${row.rowNumber}-${row.employeeId || row.name}`}><td className="px-3 py-2.5 text-slate-400">{row.rowNumber}</td><td className="px-3 py-2.5"><div className="font-medium text-slate-700">{row.name || '—'}</div><div className="text-xs text-slate-400">{row.epfNo ? `EPF ${row.epfNo}` : ''}</div></td><td className="px-3 py-2.5 text-slate-700">{row.salaryAmount ? formatMoney(row.salaryAmount) : '—'}</td><td className="px-3 py-2.5 text-slate-600">{row.company ? <>{row.company}<div className="text-xs text-slate-400">{row.sbClass}</div></> : '—'}</td><td className="px-3 py-2.5"><span title={row.message} className={`rounded-full px-2.5 py-1 text-xs font-medium ${row.status === 'ready' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>{row.status === 'ready' ? 'Ready' : row.status}</span>{row.message && <div className="mt-1 max-w-64 text-xs text-slate-400">{row.message}</div>}</td></tr>)}</tbody></table></div>
      </Panel>}

      <Panel className="overflow-hidden"><div className="border-b border-slate-100 px-4 py-3"><h2 className="text-sm font-semibold text-ink">Recent salary uploads</h2><p className="mt-0.5 text-xs text-slate-400">Remove an open-period upload here to correct and import it again.</p></div>{salaryBatches.length === 0 ? <EmptyState title="No salary uploads yet" description="Completed salary imports will appear here."/> : <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="px-4 py-3">Period</th><th className="px-3 py-3">Type</th><th className="px-3 py-3">Employees</th><th className="px-3 py-3">Total salary</th><th className="px-3 py-3">Uploaded file</th><th className="px-4 py-3 text-right">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{salaryBatches.map((batch) => <tr key={batch._id}><td className="px-4 py-3 font-medium text-slate-700">{months[batch.month - 1]} {batch.financialYear}</td><td className="px-3 py-3 text-slate-600">{batch.type === 'actual' ? 'Actual' : 'Predicted'}</td><td className="px-3 py-3 text-slate-600">{batch.rows?.length || 0}</td><td className="px-3 py-3 text-slate-700">{formatMoney(batch.totalAmount)}</td><td className="max-w-56 truncate px-3 py-3 text-xs text-slate-500">{batch.sourceFileName || '—'}</td><td className="px-4 py-3 text-right"><Button variant="danger" className="px-2.5 py-1.5" disabled={deletingBatch === batch._id} onClick={() => removeSalaryBatch(batch)}><Trash2 size={14}/>{deletingBatch === batch._id ? 'Removing...' : 'Remove upload'}</Button></td></tr>)}</tbody></table></div>}</Panel>
    </>}

    {employeeModalOpen && <Modal title={employeeModal ? 'Edit employee' : 'Add employee'} onClose={() => setEmployeeModalOpen(false)} wide><form onSubmit={saveEmployee}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input label="Employee name" value={employeeForm.name} onChange={(event) => updateEmployeeField('name', event.target.value)} maxLength={180} required/>
        <Input label="Employee number" value={employeeForm.employeeNo} onChange={(event) => updateEmployeeField('employeeNo', event.target.value)} maxLength={40}/>
        <Input label="EPF number" value={employeeForm.epfNo} onChange={(event) => updateEmployeeField('epfNo', event.target.value)} maxLength={40}/>
        <Input label="Department" value={employeeForm.department} onChange={(event) => updateEmployeeField('department', event.target.value)} maxLength={120}/>
        <Input label="Location" value={employeeForm.location} onChange={(event) => updateEmployeeField('location', event.target.value)} maxLength={120}/>
        <Input label="Cost centre" value={employeeForm.costCentre} onChange={(event) => updateEmployeeField('costCentre', event.target.value)} maxLength={120}/>
        <Input label="Designation" value={employeeForm.designation} onChange={(event) => updateEmployeeField('designation', event.target.value)} maxLength={180}/>
        <Select label="Company" value={employeeForm.company} onChange={(event) => updateEmployeeField('company', event.target.value)} options={employeeCompanyOptions} placeholder="Not assigned"/>
        <Select label="Sub-company" value={employeeForm.sbClass} onChange={(event) => updateEmployeeField('sbClass', event.target.value)} options={(subCompanies[employeeForm.company] || []).map((row) => ({ value: row._id, label: row.name }))} placeholder={employeeForm.company ? 'Not assigned' : 'Choose company first'} disabled={!employeeForm.company}/>
      </div>
      <p className="mt-3 text-xs text-slate-400">Provide an EPF number, location or cost centre to distinguish this employee. Assign a sub-company before importing their salary.</p>
      <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4"><Button type="button" variant="outline" onClick={() => setEmployeeModalOpen(false)}>Cancel</Button><Button type="submit" disabled={savingEmployee}>{savingEmployee ? 'Saving...' : 'Save employee'}</Button></div>
    </form></Modal>}

    {employeePreview && <Modal title="Review employee roster" onClose={() => { setEmployeePreview(null); setEmployeeFile(null); }} wide>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-medium text-slate-700">{employeePreview.fileName} · {employeePreview.rowCount} employee rows</span><span className="text-xs text-slate-500">{readyEmployeeRows.length} new · {employeePreview.rowCount - readyEmployeeRows.length} duplicate rows skipped</span></div>
      <p className="mb-3 rounded-lg bg-blue-50 px-3 py-2 text-xs leading-5 text-blue-800">Review the fields below. Bank and account information is not read into the app. Imported employees will need company and sub-company assignments.</p>
      <div className="max-h-[58vh] overflow-auto rounded-lg border border-slate-100"><table className="w-full min-w-[780px] text-left text-xs"><thead className="sticky top-0 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400"><tr>{['No.', 'EPF No.', 'Name', 'Department', 'Location', 'Cost centre', 'Designation', 'Import'].map((label) => <th key={label} className="px-2.5 py-2">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{employeePreview.rows.map((row, index) => <tr key={`${row.epfNo}-${index}`} className={row.duplicate ? 'bg-amber-50/50 text-slate-400' : 'text-slate-600'}><td className="px-2.5 py-2">{row.employeeNo || '—'}</td><td className="px-2.5 py-2">{row.epfNo || '—'}</td><td className="px-2.5 py-2 font-medium text-slate-700">{row.name}</td><td className="px-2.5 py-2">{row.department || '—'}</td><td className="px-2.5 py-2">{row.location || '—'}</td><td className="px-2.5 py-2">{row.costCentre || '—'}</td><td className="px-2.5 py-2">{row.designation || '—'}</td><td className="px-2.5 py-2">{row.duplicate ? 'Skip duplicate' : 'New'}</td></tr>)}</tbody></table></div>
      <div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={() => { setEmployeePreview(null); setEmployeeFile(null); }}>Cancel</Button><Button onClick={importEmployees} disabled={!readyEmployeeRows.length || importingEmployees}><Check size={15}/>{importingEmployees ? 'Importing...' : `Import ${readyEmployeeRows.length} employees`}</Button></div>
    </Modal>}
  </>;
}
