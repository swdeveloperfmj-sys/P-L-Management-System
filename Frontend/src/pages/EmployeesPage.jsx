import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, FileUp, Plus, Trash2, Upload, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api, payload } from '../lib/api.js';
import { formatMoney } from '../lib/format.js';
import PageTitle from '../components/PageTitle.jsx';
import ReportingMonthPicker from '../components/ReportingMonthPicker.jsx';
import { Button, EmptyState, Input, Loading, Modal, Panel, SearchBox, Select } from '../components/Ui.jsx';

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const employeeDataColumns = [
  { key: 'employeeNo', label: 'No.', kind: 'text', width: 80 },
  { key: 'epfNo', label: 'EPF No.', kind: 'text', width: 125 },
  { key: 'location', label: 'Location', kind: 'text', width: 180 },
  { key: 'costCentre', label: 'Cost Centre', kind: 'text', width: 170 },
  { key: 'name', label: 'Name', kind: 'text', width: 260 },
  { key: 'sex', label: 'Sex', kind: 'text', width: 90 },
  { key: 'designation', label: 'Designation', kind: 'text', width: 300 },
  { key: 'department', label: 'Department', kind: 'text', width: 180 },
  { key: 'basicSalary', label: 'Basic Salary', kind: 'amount' },
  { key: 'bra1', label: 'BRA 1', kind: 'amount' },
  { key: 'bra2', label: 'BRA 2', kind: 'amount' },
  { key: 'arrearsDays', label: 'Arrears Days', kind: 'quantity' },
  { key: 'salaryArrears', label: 'Salary Arrears', kind: 'amount' },
  { key: 'balanceLeaveDays', label: 'Balance Leave Days', kind: 'quantity' },
  { key: 'balanceLeave', label: 'Balance Leave', kind: 'amount' },
  { key: 'total', label: 'Total', kind: 'amount' },
  { key: 'noPayDays', label: 'No Pay Days', kind: 'quantity' },
  { key: 'noPayDeductions', label: 'No Pay Deductions', kind: 'amount' },
  { key: 'lateMinute', label: 'Late Minute', kind: 'quantity' },
  { key: 'late', label: 'Late', kind: 'amount' },
  { key: 'totalForEpf', label: 'Total For E.P.F', kind: 'amount' },
  { key: 'normalOtHours', label: 'Normal OT Hours', kind: 'quantity' },
  { key: 'normalOtAmount', label: 'Normal O.T Amount', kind: 'amount' },
  { key: 'doubleOtHours', label: 'Double OT Hours', kind: 'quantity' },
  { key: 'doubleOtAmount', label: 'Double O.T Amount', kind: 'amount' },
  { key: 'grossPay', label: 'Gross Pay', kind: 'amount' },
  { key: 'epf8', label: 'E.P.F 8%', kind: 'amount' },
  { key: 'salaryAdvance', label: 'Salary Advance', kind: 'amount' },
  { key: 'festivalAdvance', label: 'Festival Advance', kind: 'amount' },
  { key: 'payeTax', label: 'Paye Tax', kind: 'amount' },
  { key: 'phoneBill', label: 'Phone Bill', kind: 'amount' },
  { key: 'deathDonation', label: 'Death Donation', kind: 'amount' },
  { key: 'stampDuty', label: 'Stamp Duty', kind: 'amount' },
  { key: 'personalLoan', label: 'Personal Loan', kind: 'amount' },
  { key: 'otherDeduction', label: 'Other Deduction (Meal) / Staff Purchasing', kind: 'amount', width: 300 },
  { key: 'totalDeductions', label: 'Total Deductions', kind: 'amount' },
  { key: 'balancePay', label: 'Balance Pay', kind: 'amount' },
  { key: 'etf3', label: 'E.T.F 3%', kind: 'amount' },
  { key: 'epf12', label: 'E.P.F 12%', kind: 'amount' },
  { key: 'epf20', label: 'E.P.F 20%', kind: 'amount' },
  { key: 'attendance', label: 'Attendance', kind: 'amount' },
  { key: 'grooming', label: 'Grooming', kind: 'amount' },
  { key: 'holidayExtraHr', label: 'Holiday / Extra Hr', kind: 'amount' },
  { key: 'meal', label: 'Meal', kind: 'amount' },
  { key: 'travelling', label: 'Travelling', kind: 'amount' },
  { key: 'fuelAllowance', label: 'Fuel Allowance', kind: 'amount' },
  { key: 'special', label: 'Special', kind: 'amount' },
  { key: 'nightAllowance', label: 'Night Allowance', kind: 'amount' },
  { key: 'totalAllowances', label: 'Total Allowances', kind: 'amount' },
  { key: 'bankTransferAmount', label: 'Bank Transfer Amount', kind: 'amount' },
  { key: 'bank', label: 'Bank', kind: 'text', width: 200 },
  { key: 'branch', label: 'Branch', kind: 'text', width: 220 },
  { key: 'accountNo', label: 'Account No.', kind: 'text', width: 200 }
];
const employeeColumns = [
  ...employeeDataColumns,
  { key: 'company', label: 'Company', kind: 'company', width: 220 },
  { key: 'sbClass', label: 'Sub-company', kind: 'subCompany', width: 240 }
];
const basicBraTotalColumn = { key: 'basicBraTotal', label: 'Basic + BRA 1 + BRA 2', kind: 'calculatedAmount', width: 180 };
const employeeRegisterColumns = employeeColumns
  .filter((field) => field.key !== 'employeeNo')
  .flatMap((field) => field.key === 'bra2' ? [field, basicBraTotalColumn] : [field]);
const employeePreviewColumns = employeeDataColumns.flatMap((field) => field.key === 'bra2' ? [field, basicBraTotalColumn] : [field]);
const employeeColumnWidthsStorageKey = 'ledgerly.employeeRegister.columnWidths.v1';
const defaultEmployeeColumnWidth = (field) => Math.round((field.width || 124) * 0.78);
const clampEmployeeColumnWidth = (width) => Math.max(56, Math.min(800, Math.round(width)));
function readEmployeeColumnWidths() {
  const defaults = Object.fromEntries(employeeRegisterColumns.map((field) => [field.key, defaultEmployeeColumnWidth(field)]));
  if (typeof window === 'undefined') return defaults;
  try {
    const saved = JSON.parse(window.localStorage.getItem(employeeColumnWidthsStorageKey) || '{}');
    return Object.fromEntries(employeeRegisterColumns.map((field) => {
      const width = Number(saved[field.key]);
      return [field.key, Number.isFinite(width) ? clampEmployeeColumnWidth(width) : defaults[field.key]];
    }));
  } catch { return defaults; }
}
const blankEmployee = () => ({ ...Object.fromEntries(employeeDataColumns.map(({ key }) => [key, ''])), company: '', sbClass: '' });
const idOf = (value) => String(value?._id || value || '');
const keyOf = (employee) => String(employee._id || employee.draftId);
const valueOf = (value) => value && typeof value === 'object' && value.$numberDecimal !== undefined ? value.$numberDecimal : value ?? '';
const numericValue = (value) => {
  const raw = valueOf(value);
  if (raw === '' || raw === null || raw === undefined) return 0;
  const number = Number(raw);
  return Number.isFinite(number) ? number : 0;
};
const basicBraTotal = (employee) => numericValue(employee.basicSalary) + numericValue(employee.bra1) + numericValue(employee.bra2);
const isSummableField = (field) => ['amount', 'quantity', 'calculatedAmount'].includes(field.kind);
const sumField = (rows, field) => rows.reduce((sum, employee) => sum + (field.kind === 'calculatedAmount' ? basicBraTotal(employee) : numericValue(employee[field.key])), 0);
const displayTotal = (value, kind) => Number(value).toLocaleString('en-LK', {
  minimumFractionDigits: kind === 'quantity' ? 0 : 2,
  maximumFractionDigits: 2
});

function employeePayload(employee) {
  return {
    ...Object.fromEntries(employeeDataColumns.map(({ key }) => [key, valueOf(employee[key])])),
    company: idOf(employee.company), sbClass: idOf(employee.sbClass),
    sortOrder: Number(employee.sortOrder) || 0
  };
}

function rowCanSave(employee) {
  return Boolean(employee.name?.trim() && (employee.epfNo?.trim() || employee.location?.trim() || employee.costCentre?.trim()));
}

export default function EmployeesPage() {
  const [tab, setTab] = useState('employees');
  const [companies, setCompanies] = useState([]);
  useEffect(() => {
    api.get('/companies?limit=100').then((response) => setCompanies(payload(response).filter((company) => company.isActive !== false))).catch((error) => toast.error(error.userMessage));
  }, []);

  return <>
    <PageTitle title="Employees & Salaries" description="Edit employee records in the grid, assign sub-companies, then upload salary amounts separately." action={tab === 'salaries' ? <Button variant="outline" onClick={() => setTab('employees')}>Manage employees</Button> : null}/>
    <div className="mb-5 flex gap-2 border-b border-slate-200">
      <button onClick={() => setTab('employees')} className={`border-b-2 px-3 py-2.5 text-sm font-medium ${tab === 'employees' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}><Users size={15} className="mr-2 inline"/>Employees</button>
      <button onClick={() => setTab('salaries')} className={`border-b-2 px-3 py-2.5 text-sm font-medium ${tab === 'salaries' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}><Upload size={15} className="mr-2 inline"/>Salary uploads</button>
    </div>
    <div className={tab === 'employees' ? '' : 'hidden'}><EmployeeRegister companies={companies}/></div>
    <div className={tab === 'salaries' ? '' : 'hidden'}><SalaryUploads/></div>
  </>;
}

function EmployeeRegister({ companies }) {
  const [employees, setEmployees] = useState([]);
  const employeesRef = useRef([]);
  const [columnWidths, setColumnWidths] = useState(readEmployeeColumnWidths);
  const columnResizeRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [search, setSearch] = useState('');
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [selected, setSelected] = useState([]);
  const [activeRowKey, setActiveRowKey] = useState('');
  const [subCompanies, setSubCompanies] = useState({});
  const [bulkCompany, setBulkCompany] = useState('');
  const [bulkSubCompany, setBulkSubCompany] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [saveStates, setSaveStates] = useState({});
  const [employeeFile, setEmployeeFile] = useState(null);
  const [employeePreview, setEmployeePreview] = useState(null);
  const [previewingEmployees, setPreviewingEmployees] = useState(false);
  const [importingEmployees, setImportingEmployees] = useState(false);
  const [deletingEmployee, setDeletingEmployee] = useState('');
  const timerRef = useRef(new Map());
  const savingRef = useRef(new Set());
  const orderQueueRef = useRef(Promise.resolve());

  useEffect(() => {
    try { window.localStorage.setItem(employeeColumnWidthsStorageKey, JSON.stringify(columnWidths)); }
    catch { /* Keep the current widths for this session if storage is unavailable. */ }
  }, [columnWidths]);

  useEffect(() => {
    const finishResize = () => { columnResizeRef.current = null; };
    const moveResize = (event) => {
      const resize = columnResizeRef.current;
      if (!resize) return;
      const width = clampEmployeeColumnWidth(resize.startWidth + event.clientX - resize.startX);
      setColumnWidths((current) => current[resize.key] === width ? current : { ...current, [resize.key]: width });
    };
    window.addEventListener('pointermove', moveResize);
    window.addEventListener('pointerup', finishResize);
    window.addEventListener('pointercancel', finishResize);
    return () => {
      window.removeEventListener('pointermove', moveResize);
      window.removeEventListener('pointerup', finishResize);
      window.removeEventListener('pointercancel', finishResize);
    };
  }, []);

  const setRows = (nextOrUpdater) => {
    const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(employeesRef.current) : nextOrUpdater;
    employeesRef.current = next;
    setEmployees(next);
    return next;
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get('/employees', { params: { limit: 500 } })
      .then((response) => {
        if (!active) return;
        const rows = payload(response);
        employeesRef.current = rows;
        setEmployees(rows);
        setSaveStates({});
      })
      .catch((error) => { if (active) toast.error(error.userMessage); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshKey]);

  useEffect(() => () => {
    for (const [key, timer] of timerRef.current.entries()) { clearTimeout(timer); persistEmployee(key); }
    timerRef.current.clear();
  }, []);

  const visibleEmployees = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('en');
    return employees.filter((employee) => {
      if (unassignedOnly && employee.sbClass) return false;
      if (!query) return true;
      return [...employeeDataColumns.map(({ key }) => valueOf(employee[key])), employee.company?.name, employee.sbClass?.name]
        .some((value) => String(value || '').toLocaleLowerCase('en').includes(query));
    });
  }, [employees, search, unassignedOnly]);
  const departmentTotals = useMemo(() => {
    const groups = new Map();
    for (const employee of employees) {
      const department = String(employee.department || '').trim() || 'Unassigned';
      if (!groups.has(department)) groups.set(department, []);
      groups.get(department).push(employee);
    }
    return [...groups.entries()].map(([department, rows]) => ({ department, rows }));
  }, [employees]);
  const readyEmployeeRows = useMemo(() => employeePreview?.rows?.filter((row) => !row.duplicate) || [], [employeePreview]);
  const hasUnfinishedChanges = employees.some((row) => row._draft)
    || Object.values(saveStates).some((status) => ['pending', 'saving', 'draft', 'incomplete', 'error'].includes(status));
  const employeeTableWidth = employeeRegisterColumns.reduce((sum, field) => sum + (columnWidths[field.key] || defaultEmployeeColumnWidth(field)), 104);

  const startColumnResize = (event, field) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    columnResizeRef.current = {
      key: field.key,
      startX: event.clientX,
      startWidth: columnWidths[field.key] || defaultEmployeeColumnWidth(field)
    };
  };

  const resizeColumnWithKeyboard = (event, field) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 10 : -10;
    setColumnWidths((current) => ({
      ...current,
      [field.key]: clampEmployeeColumnWidth((current[field.key] || defaultEmployeeColumnWidth(field)) + delta)
    }));
  };

  const resetColumnWidth = (event, field) => {
    event.preventDefault();
    event.stopPropagation();
    setColumnWidths((current) => ({ ...current, [field.key]: defaultEmployeeColumnWidth(field) }));
  };

  const ensureSubCompanies = async (companyId) => {
    if (!companyId || subCompanies[companyId]) return subCompanies[companyId] || [];
    const response = await api.get(`/companies/${companyId}/sb-classes`);
    const rows = payload(response).filter((row) => row.isActive !== false);
    setSubCompanies((current) => ({ ...current, [companyId]: rows }));
    return rows;
  };

  const setRowStatus = (key, status) => setSaveStates((current) => ({ ...current, [key]: status }));

  const reorderEmployees = (rows) => {
    const ids = rows.filter((row) => !row._draft).map((row) => row._id);
    const operation = orderQueueRef.current.catch(() => {}).then(async () => {
      if (!ids.length) return;
      await api.put('/employees/reorder', { ids });
      setRows((current) => current.map((row) => {
        const index = ids.indexOf(row._id);
        return index >= 0 ? { ...row, sortOrder: index } : row;
      }));
    });
    orderQueueRef.current = operation;
    return operation;
  };

  const persistEmployee = async (key) => {
    if (savingRef.current.has(key)) return;
    const row = employeesRef.current.find((employee) => keyOf(employee) === key);
    if (!row) return;
    if (!rowCanSave(row)) { setRowStatus(key, row._draft ? 'draft' : 'incomplete'); return; }
    savingRef.current.add(key);
    setRowStatus(key, 'saving');
    let values;
    try {
      values = employeePayload(row);
      const response = row._draft ? await api.post('/employees', values) : await api.put(`/employees/${row._id}`, values);
      if (row._draft) {
        const saved = payload(response);
        const next = setRows((current) => current.map((item) => keyOf(item) === key
          ? { ...saved, ...item, _id: saved._id, _draft: false, draftId: undefined, sortOrder: saved.sortOrder }
          : item));
        clearTimeout(timerRef.current.get(key)); timerRef.current.delete(key);
        setSaveStates((current) => { const result = { ...current }; delete result[key]; result[saved._id] = 'saved'; return result; });
        try { await reorderEmployees(next); }
        catch (error) { toast.error(`Employee saved, but row position could not be saved: ${error.userMessage}`); setRefreshKey((value) => value + 1); }
      } else {
        setRowStatus(key, 'saved');
      }
    } catch (error) {
      setRowStatus(key, 'error');
      toast.error(error.userMessage);
    } finally {
      savingRef.current.delete(key);
      const latest = employeesRef.current.find((employee) => keyOf(employee) === key);
      if (values && latest && JSON.stringify(employeePayload(latest)) !== JSON.stringify(values)) scheduleSave(latest);
    }
  };

  const scheduleSave = (row) => {
    const key = keyOf(row);
    clearTimeout(timerRef.current.get(key));
    if (!rowCanSave(row)) {
      setRowStatus(key, row._draft ? 'draft' : 'incomplete');
      return;
    }
    setRowStatus(key, 'pending');
    timerRef.current.set(key, setTimeout(() => {
      timerRef.current.delete(key);
      persistEmployee(key);
    }, 650));
  };

  const updateRow = (key, fields) => {
    let changed;
    setRows((current) => current.map((row) => {
      if (keyOf(row) !== key) return row;
      changed = { ...row, ...fields };
      return changed;
    }));
    if (changed) scheduleSave(changed);
  };

  const insertRowsAt = (index, count = 1) => {
    const drafts = Array.from({ length: count }, (_, offset) => ({
      ...blankEmployee(), _draft: true,
      draftId: `draft-${Date.now()}-${offset}-${Math.random().toString(36).slice(2)}`,
      sortOrder: index + offset
    }));
    setRows((current) => {
      const next = [...current];
      next.splice(Math.max(0, Math.min(index, next.length)), 0, ...drafts);
      return next;
    });
    drafts.forEach((draft) => setRowStatus(keyOf(draft), 'draft'));
    setActiveRowKey(keyOf(drafts[0]));
  };

  const insertRelativeToActive = (direction) => {
    const activeIndex = employeesRef.current.findIndex((row) => keyOf(row) === activeRowKey);
    const index = activeIndex < 0 ? employeesRef.current.length : activeIndex + (direction === 'below' ? 1 : 0);
    setSearch('');
    setUnassignedOnly(false);
    insertRowsAt(index);
  };

  const removeActiveDraft = () => {
    const row = employeesRef.current.find((employee) => keyOf(employee) === activeRowKey);
    if (!row?._draft) return;
    const key = keyOf(row);
    clearTimeout(timerRef.current.get(key)); timerRef.current.delete(key);
    setRows((current) => current.filter((employee) => keyOf(employee) !== key));
    setSaveStates((current) => { const next = { ...current }; delete next[key]; return next; });
    setActiveRowKey('');
  };

  const selectAllVisible = () => setSelected((current) => {
    const visibleIds = visibleEmployees.filter((row) => !row._draft).map((row) => row._id);
    if (visibleIds.length && visibleIds.every((id) => current.includes(id))) return current.filter((id) => !visibleIds.includes(id));
    const next = [...new Set([...current, ...visibleIds])];
    if (next.length > 100) { toast.error('Assign no more than 100 employees at a time.'); return current; }
    return next;
  });

  const assignSelected = async () => {
    if (!selected.length || !bulkCompany || !bulkSubCompany) return toast.error('Choose a company and sub-company for the selected employees.');
    setAssigning(true);
    try {
      const response = await api.put('/employees/bulk-assignment', { ids: selected, company: bulkCompany, sbClass: bulkSubCompany });
      toast.success(`${payload(response).updated} employee assignments updated.`);
      setRows((current) => current.map((row) => selected.includes(row._id) ? { ...row, company: bulkCompany, sbClass: bulkSubCompany } : row));
      setSelected([]); setBulkCompany(''); setBulkSubCompany('');
    } catch (error) { toast.error(error.userMessage); }
    finally { setAssigning(false); }
  };

  const deleteEmployee = async (employee) => {
    const key = keyOf(employee);
    if (employee._draft) {
      clearTimeout(timerRef.current.get(key)); timerRef.current.delete(key);
      setRows((current) => current.filter((row) => keyOf(row) !== key));
      setSaveStates((current) => { const next = { ...current }; delete next[key]; return next; });
      if (activeRowKey === key) setActiveRowKey('');
      return;
    }
    if (!window.confirm(`Delete ${employee.name} from the employee register? Existing salary entries will stay in the P&L.`)) return;
    clearTimeout(timerRef.current.get(key)); timerRef.current.delete(key);
    setDeletingEmployee(employee._id);
    try {
      await api.delete(`/employees/${employee._id}`);
      const next = employeesRef.current.filter((row) => row._id !== employee._id);
      setRows(next);
      setSelected((current) => current.filter((id) => id !== employee._id));
      if (activeRowKey === key) setActiveRowKey('');
      setSaveStates((current) => { const result = { ...current }; delete result[key]; return result; });
      await reorderEmployees(next);
      toast.success('Employee deleted.');
    } catch (error) { toast.error(error.userMessage); }
    finally { setDeletingEmployee(''); }
  };

  const previewEmployeeFile = async () => {
    if (!employeeFile) return toast.error('Choose the employee Excel file first.');
    if (employeesRef.current.some((row) => row._draft)) return toast.error('Finish or remove the inserted draft rows before importing a roster.');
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

  const changeCompany = (row, value) => {
    updateRow(keyOf(row), { company: value, sbClass: '' });
    ensureSubCompanies(value).catch((error) => toast.error(error.userMessage));
  };

  const cellClass = 'h-9 w-full rounded-none border-0 bg-white px-2 text-xs text-slate-900 outline-none focus:bg-blue-50 focus:ring-2 focus:ring-inset focus:ring-blue-500 disabled:opacity-70';
  const companyOptions = companies.map((company) => ({ value: company._id, label: company.name }));

  return <>
    <input id="employee-excel-file" type="file" accept=".xls,.xlsx" className="hidden" onChange={(event) => { setEmployeeFile(event.target.files?.[0] || null); setEmployeePreview(null); event.target.value = ''; }}/>
    <Panel className="mb-4 p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-end"><SearchBox value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search employees..."/><label className="flex h-10 items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={unassignedOnly} onChange={(event) => setUnassignedOnly(event.target.checked)} className="rounded border-slate-300 text-blue-600"/>Show employees without a sub-company</label></div>
        <div className="flex flex-wrap items-center gap-2">{employeeFile && <span className="max-w-56 truncate text-xs text-slate-500">{employeeFile.name}</span>}<Button variant="outline" onClick={() => document.getElementById('employee-excel-file')?.click()}><FileUp size={15}/>{employeeFile ? 'Change roster file' : 'Select Excel roster'}</Button><Button onClick={previewEmployeeFile} disabled={!employeeFile || previewingEmployees}>{previewingEmployees ? 'Reading...' : 'Preview import'}</Button></div>
      </div>
      <p className="mt-2 text-xs text-slate-400">Drag a column header's right edge to resize it; double-click the edge to reset. The column after BRA 2 and department totals calculate automatically. Edits to other cells save automatically. Salary uploads still post separately to the P&amp;L.</p>
    </Panel>

    {selected.length > 0 && <Panel className="mb-4 p-4"><div className="grid grid-cols-1 gap-3 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-end"><div className="pb-2 text-sm font-medium text-slate-700">{selected.length} selected</div><Select label="Company" value={bulkCompany} onChange={(event) => { setBulkCompany(event.target.value); setBulkSubCompany(''); ensureSubCompanies(event.target.value).catch((error) => toast.error(error.userMessage)); }} options={companyOptions} placeholder="Choose company"/><Select label="Sub-company" value={bulkSubCompany} onChange={(event) => setBulkSubCompany(event.target.value)} options={(subCompanies[bulkCompany] || []).map((row) => ({ value: row._id, label: row.name }))} placeholder={bulkCompany ? 'Choose sub-company' : 'Choose company first'} disabled={!bulkCompany}/><Button onClick={assignSelected} disabled={assigning || !bulkCompany || !bulkSubCompany}>{assigning ? 'Assigning...' : 'Assign selected'}</Button></div></Panel>}

    <Panel className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><div><h2 className="text-sm font-semibold text-ink">Employee register</h2><p className="mt-0.5 text-xs text-slate-400">{visibleEmployees.length} shown · changes save automatically</p></div><Button variant="outline" onClick={() => setRefreshKey((value) => value + 1)} disabled={hasUnfinishedChanges}>Refresh</Button></div>
      {loading ? <Loading label="Loading employees"/> : <div className="overflow-x-auto bg-white">
        <table className="table-fixed border-collapse bg-white text-left text-sm" style={{ width: `${employeeTableWidth}px`, minWidth: `${employeeTableWidth}px`, backgroundColor: '#fff', color: '#111827', borderCollapse: 'collapse', borderSpacing: 0 }}>
          <thead className="bg-white text-[10px] uppercase tracking-wide text-slate-900" style={{ backgroundColor: '#fff', color: '#111827' }}>
            <tr className="h-10">
              <th className="w-10 border border-slate-300 px-2 py-2"><input type="checkbox" aria-label="Select all visible employees" checked={visibleEmployees.filter((row) => !row._draft).length > 0 && visibleEmployees.filter((row) => !row._draft).every((row) => selected.includes(row._id))} onChange={selectAllVisible} className="rounded border-slate-300 text-blue-600"/></th>
              {employeeRegisterColumns.map((field) => <th key={field.key} style={{ width: columnWidths[field.key] || defaultEmployeeColumnWidth(field), minWidth: columnWidths[field.key] || defaultEmployeeColumnWidth(field) }} className="relative whitespace-normal break-words border border-slate-300 px-2 py-2 pr-3 text-left font-semibold">
                {field.label}
                <span role="separator" aria-orientation="vertical" aria-valuemin={56} aria-valuemax={800} aria-valuenow={columnWidths[field.key] || defaultEmployeeColumnWidth(field)} aria-label={`Resize ${field.label || 'calculated amount'} column`} tabIndex={0} title="Drag to resize. Double-click to reset." onPointerDown={(event) => startColumnResize(event, field)} onKeyDown={(event) => resizeColumnWithKeyboard(event, field)} onDoubleClick={(event) => resetColumnWidth(event, field)} className="absolute inset-y-0 right-0 z-10 w-2 cursor-col-resize touch-none select-none hover:bg-blue-400/70 focus:bg-blue-400/70"/>
              </th>)}
              <th className="w-16 border border-slate-300 px-2 py-2 text-center font-semibold">Delete</th>
            </tr>
          </thead>
          <tbody>
            {visibleEmployees.map((employee) => {
              const rowId = keyOf(employee);
              const disabled = saveStates[rowId] === 'saving' || deletingEmployee === employee._id;
              const sheetCellStyle = { backgroundColor: activeRowKey === rowId ? '#eff6ff' : '#fff', color: '#111827' };
              const update = (field) => (event) => updateRow(rowId, { [field]: event.target.value });
              return <tr key={rowId} onClick={() => setActiveRowKey(rowId)} onFocusCapture={() => setActiveRowKey(rowId)} className={`${activeRowKey === rowId ? 'bg-blue-50' : 'bg-white'} h-10`}>
                <td className="border border-slate-300 px-2 py-1 text-center"><input type="checkbox" checked={selected.includes(employee._id)} disabled={employee._draft} onChange={() => setSelected((current) => current.includes(employee._id) ? current.filter((id) => id !== employee._id) : current.length < 100 ? [...current, employee._id] : (toast.error('Assign no more than 100 employees at a time.'), current))} aria-label={`Select ${employee.name || 'new employee row'}`} className="rounded border-slate-300 text-blue-600"/></td>
                {employeeRegisterColumns.map((field) => <td key={field.key} className="border border-slate-300 p-0">
                  {field.kind === 'calculatedAmount' ? <div aria-label={field.label} title={field.label} style={sheetCellStyle} className="flex h-9 w-full items-center justify-end bg-slate-50 px-2 text-xs tabular-nums text-slate-600">{displayTotal(basicBraTotal(employee), 'amount')}</div>
                    : field.kind === 'company' ? <select aria-label={field.label} title={employee.company?.name || ''} style={sheetCellStyle} className={cellClass} value={idOf(employee.company)} onChange={(event) => changeCompany(employee, event.target.value)} disabled={disabled}><option value="">Not assigned</option>{companyOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
                    : field.kind === 'subCompany' ? <select aria-label={field.label} title={employee.sbClass?.name || ''} style={sheetCellStyle} className={cellClass} value={idOf(employee.sbClass)} onChange={update('sbClass')} disabled={disabled || !idOf(employee.company)}><option value="">Not assigned</option>{idOf(employee.sbClass) && !(subCompanies[idOf(employee.company)] || []).some((row) => row._id === idOf(employee.sbClass)) && <option value={idOf(employee.sbClass)}>{employee.sbClass?.name || 'Assigned sub-company'}</option>}{(subCompanies[idOf(employee.company)] || []).map((row) => <option key={row._id} value={row._id}>{row.name}</option>)}</select>
                    : <input aria-label={field.label} title={String(valueOf(employee[field.key]) || '')} style={sheetCellStyle} type="text" inputMode={field.kind === 'amount' || field.kind === 'quantity' ? 'decimal' : undefined} className={`${cellClass} ${field.key === 'name' ? 'font-medium' : ''}`} value={valueOf(employee[field.key])} onChange={update(field.key)} placeholder={field.key === 'name' ? 'Employee name' : ''} disabled={disabled}/>}</td>)}
                <td className="border border-slate-300 px-2 py-1 text-center"><button title={employee._draft ? 'Remove draft row' : 'Delete employee'} aria-label={employee._draft ? 'Remove draft row' : 'Delete employee'} disabled={disabled} onClick={() => deleteEmployee(employee)} className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"><Trash2 size={14}/></button></td>
              </tr>;
            })}
            {visibleEmployees.length === 0 && <tr><td colSpan={employeeRegisterColumns.length + 2} className="border border-black px-4 py-8 text-center text-sm text-slate-500">{search || unassignedOnly ? 'No employees match this view.' : 'No employees yet. Add a row below or import the roster spreadsheet.'}</td></tr>}
          </tbody>
          {!loading && <tfoot className="bg-slate-100 font-semibold text-slate-700">
            {departmentTotals.map(({ department, rows }) => <tr key={`department-total-${department}`}>
              <td className="border border-slate-300 px-2 py-2"/>
              {employeeRegisterColumns.map((field) => <td key={`department-${department}-${field.key}`} className="border border-slate-300 px-2 py-2 text-right tabular-nums">
                {field.key === 'name' ? `${department} total` : field.key === 'department' ? department : isSummableField(field) ? displayTotal(sumField(rows, field), field.kind) : ''}
              </td>)}
              <td className="border border-slate-300 px-2 py-2"/>
            </tr>)}
            <tr className="border-t-2 border-slate-400">
              <td className="border border-slate-300 px-2 py-2"/>
              {employeeRegisterColumns.map((field) => <td key={`all-employees-total-${field.key}`} className="border border-slate-300 px-2 py-2 text-right tabular-nums">
                {field.key === 'name' ? 'All employees total' : isSummableField(field) ? displayTotal(sumField(employees, field), field.kind) : ''}
              </td>)}
              <td className="border border-slate-300 px-2 py-2"/>
            </tr>
          </tfoot>}
        </table>
      </div>}
      {!loading && <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50 p-3">
        <Button variant="outline" onClick={() => { setSearch(''); setUnassignedOnly(false); insertRowsAt(employeesRef.current.length); }}><Plus size={15}/>Add row</Button>
        <Button variant="outline" onClick={() => { setSearch(''); setUnassignedOnly(false); insertRowsAt(employeesRef.current.length, 5); }}><Plus size={15}/>Add 5 rows</Button>
        <Button variant="outline" onClick={() => insertRelativeToActive('above')}><Plus size={15}/>Insert above</Button>
        <Button variant="outline" onClick={() => insertRelativeToActive('below')}><Plus size={15}/>Insert below</Button>
        <Button variant="outline" onClick={removeActiveDraft} disabled={!employees.find((row) => keyOf(row) === activeRowKey)?._draft}><Trash2 size={15}/>Remove draft</Button>
        <span className="ml-auto text-xs text-slate-500">{activeRowKey ? 'Selected row: use Insert above or Insert below' : 'Click a row to choose where to insert'}</span>
      </div>}
    </Panel>

    {employeePreview && <Modal title="Review employee roster" onClose={() => { setEmployeePreview(null); setEmployeeFile(null); }} wide>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-medium text-slate-700">{employeePreview.fileName} · {employeePreview.rowCount} employee rows</span><span className="text-xs text-slate-500">{readyEmployeeRows.length} new · {employeePreview.rowCount - readyEmployeeRows.length} duplicate rows skipped</span></div>
      <p className="mb-3 rounded-lg bg-blue-50 px-3 py-2 text-xs leading-5 text-blue-800">Preview includes the worksheet fields, salary breakdowns and bank details. Company and sub-company are assigned in the app after import. Monthly salary uploads remain separate for posting to P&amp;L.</p>
      <div className="max-h-[58vh] overflow-auto rounded-lg border border-slate-100"><table className="w-full min-w-[7400px] table-fixed text-left text-xs"><thead className="sticky top-0 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400"><tr>{employeePreviewColumns.map((field) => <th key={field.key} style={{ width: field.width || 124 }} className="px-2.5 py-2">{field.label}</th>)}<th className="w-36 px-2.5 py-2">Import</th></tr></thead><tbody className="divide-y divide-slate-100">{employeePreview.rows.map((row, index) => <tr key={`${row.epfNo}-${index}`} className={row.duplicate ? 'bg-amber-50/50 text-slate-400' : 'text-slate-600'}>{employeePreviewColumns.map((field) => <td key={field.key} className="truncate px-2.5 py-2" title={String(field.kind === 'calculatedAmount' ? basicBraTotal(row) : valueOf(row[field.key]) || '')}>{field.kind === 'calculatedAmount' ? displayTotal(basicBraTotal(row), 'amount') : valueOf(row[field.key]) || '—'}</td>)}<td className="px-2.5 py-2">{row.duplicate ? 'Skip duplicate' : 'New'}</td></tr>)}</tbody></table></div>
      <div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={() => { setEmployeePreview(null); setEmployeeFile(null); }}>Cancel</Button><Button onClick={importEmployees} disabled={!readyEmployeeRows.length || importingEmployees}><Check size={15}/>{importingEmployees ? 'Importing...' : `Import ${readyEmployeeRows.length} employees`}</Button></div>
    </Modal>}
  </>;
}

function SalaryUploads() {
  const [salaryPeriod, setSalaryPeriod] = useState(() => ({ financialYear: String(new Date().getFullYear()), month: String(new Date().getMonth() + 1) }));
  const [salaryType, setSalaryType] = useState('actual');
  const [salaryFile, setSalaryFile] = useState(null);
  const [salaryPreview, setSalaryPreview] = useState(null);
  const [previewingSalary, setPreviewingSalary] = useState(false);
  const [importingSalary, setImportingSalary] = useState(false);
  const [salaryBatches, setSalaryBatches] = useState([]);
  const [deletingBatch, setDeletingBatch] = useState('');
  const readySalaryRows = useMemo(() => salaryPreview?.rows?.filter((row) => row.status === 'ready') || [], [salaryPreview]);

  const loadSalaryBatches = () => api.get('/employees/salaries/batches?limit=100').then((response) => setSalaryBatches(payload(response))).catch((error) => toast.error(error.userMessage));
  useEffect(() => { loadSalaryBatches(); }, []);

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
      setSalaryPreview(null); setSalaryFile(null); await loadSalaryBatches();
    } catch (error) { toast.error(error.userMessage); }
    finally { setImportingSalary(false); }
  };

  const removeSalaryBatch = async (batch) => {
    const typeLabel = batch.type === 'accrual' ? 'Predicted' : 'Actual';
    if (!window.confirm(`Remove the ${typeLabel} salary upload for ${months[batch.month - 1]} ${batch.financialYear}? This also removes its P&L entries.`)) return;
    setDeletingBatch(batch._id);
    try { await api.delete(`/employees/salaries/batches/${batch._id}`); toast.success('Salary upload removed.'); await loadSalaryBatches(); }
    catch (error) { toast.error(error.userMessage); }
    finally { setDeletingBatch(''); }
  };

  return <>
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
  </>;
}
