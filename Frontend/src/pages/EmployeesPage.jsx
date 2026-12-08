import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, payload } from '../lib/api.js';
import { Button, EmptyState, Loading, Panel, SearchBox, Select } from '../components/Ui.jsx';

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
  { key: 'total', label: 'Total', kind: 'calculatedAmount' },
  { key: 'noPayDays', label: 'No Pay Days', kind: 'quantity' },
  { key: 'noPayDeductions', label: 'No Pay Deductions', kind: 'amount' },
  { key: 'lateMinute', label: 'Late Minute', kind: 'quantity' },
  { key: 'late', label: 'Late', kind: 'amount' },
  { key: 'totalForEpf', label: 'Total For E.P.F', kind: 'calculatedAmount' },
  { key: 'normalOtHours', label: 'Normal OT Hours', kind: 'quantity' },
  { key: 'normalOtAmount', label: 'Normal O.T Amount', kind: 'amount' },
  { key: 'doubleOtHours', label: 'Double OT Hours', kind: 'quantity' },
  { key: 'doubleOtAmount', label: 'Double O.T Amount', kind: 'amount' },
  { key: 'grossPay', label: 'Gross Pay', kind: 'calculatedAmount' },
  { key: 'epf8', label: 'E.P.F 8%', kind: 'calculatedAmount' },
  { key: 'salaryAdvance', label: 'Salary Advance', kind: 'amount' },
  { key: 'festivalAdvance', label: 'Festival Advance', kind: 'amount' },
  { key: 'payeTax', label: 'Paye Tax', kind: 'amount' },
  { key: 'phoneBill', label: 'Phone Bill', kind: 'amount' },
  { key: 'deathDonation', label: 'Death Donation', kind: 'amount' },
  { key: 'stampDuty', label: 'Stamp Duty', kind: 'amount' },
  { key: 'personalLoan', label: 'Personal Loan', kind: 'amount' },
  { key: 'otherDeduction', label: 'Other Deduction (Meal) / Staff Purchasing', kind: 'amount', width: 300 },
  { key: 'totalDeductions', label: 'Total Deductions', kind: 'calculatedAmount' },
  { key: 'balancePay', label: 'Balance Pay', kind: 'calculatedAmount' },
  { key: 'etf3', label: 'E.T.F 3%', kind: 'calculatedAmount' },
  { key: 'epf12', label: 'E.P.F 12%', kind: 'calculatedAmount' },
  { key: 'epf20', label: 'E.P.F 20%', kind: 'calculatedAmount' },
  { key: 'attendance', label: 'Attendance', kind: 'amount' },
  { key: 'grooming', label: 'Grooming', kind: 'amount' },
  { key: 'holidayExtraHr', label: 'Holiday / Extra Hr', kind: 'amount' },
  { key: 'meal', label: 'Meal', kind: 'amount' },
  { key: 'travelling', label: 'Travelling', kind: 'amount' },
  { key: 'fuelAllowance', label: 'Fuel Allowance', kind: 'amount' },
  { key: 'special', label: 'Special', kind: 'amount' },
  { key: 'nightAllowance', label: 'Night Allowance', kind: 'amount' },
  { key: 'totalAllowances', label: 'Total Allowances', kind: 'calculatedAmount' },
  { key: 'bankTransferAmount', label: 'Bank Transfer Amount', kind: 'calculatedAmount' },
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
const employeeRegisterColumnsInSourceOrder = employeeColumns
  .filter((field) => field.key !== 'employeeNo')
  .flatMap((field) => field.key === 'bra2' ? [field, basicBraTotalColumn] : [field]);
const employeeRegisterColumns = [
  ...employeeRegisterColumnsInSourceOrder.filter((field) => field.key === 'epfNo'),
  ...employeeRegisterColumnsInSourceOrder.filter((field) => field.key === 'name'),
  ...employeeRegisterColumnsInSourceOrder.filter((field) => !['epfNo', 'name'].includes(field.key))
];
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
const calculateEmployeeDerivedFields = (employee) => {
  const basicBraTotal = numericValue(employee.basicSalary) + numericValue(employee.bra1) + numericValue(employee.bra2);
  const total = basicBraTotal + numericValue(employee.salaryArrears) + numericValue(employee.balanceLeave);
  const totalForEpf = total - numericValue(employee.noPayDeductions) - numericValue(employee.late);
  const grossPay = totalForEpf + numericValue(employee.normalOtAmount) + numericValue(employee.doubleOtAmount);
  const epf8 = totalForEpf * 0.08;
  const totalDeductions = epf8 + numericValue(employee.salaryAdvance) + numericValue(employee.festivalAdvance)
    + numericValue(employee.payeTax) + numericValue(employee.phoneBill) + numericValue(employee.deathDonation)
    + numericValue(employee.stampDuty) + numericValue(employee.personalLoan) + numericValue(employee.otherDeduction);
  const balancePay = grossPay - totalDeductions;
  const etf3 = totalForEpf * 0.03;
  const epf12 = totalForEpf * 0.12;
  const totalAllowances = numericValue(employee.attendance) + numericValue(employee.grooming) + numericValue(employee.holidayExtraHr)
    + numericValue(employee.meal) + numericValue(employee.travelling) + numericValue(employee.fuelAllowance)
    + numericValue(employee.special) + numericValue(employee.nightAllowance);
  return {
    basicBraTotal,
    total,
    totalForEpf,
    grossPay,
    epf8,
    totalDeductions,
    balancePay,
    etf3,
    epf12,
    epf20: etf3 + epf12,
    totalAllowances,
    bankTransferAmount: balancePay + totalAllowances
  };
};
const isSummableField = (field) => ['amount', 'quantity', 'calculatedAmount'].includes(field.kind);
const sumField = (rows, field) => rows.reduce((sum, employee) => sum + (field.kind === 'calculatedAmount'
  ? numericValue(calculateEmployeeDerivedFields(employee)[field.key])
  : numericValue(employee[field.key])), 0);
const displayTotal = (value, kind) => Number(value).toLocaleString('en-LK', {
  minimumFractionDigits: kind === 'quantity' ? 0 : 2,
  maximumFractionDigits: 2
});

function employeePayload(employee) {
  const derivedFields = calculateEmployeeDerivedFields(employee);
  return {
    ...Object.fromEntries(employeeDataColumns.map(({ key }) => [key, derivedFields[key] ?? valueOf(employee[key])])),
    company: idOf(employee.company), sbClass: idOf(employee.sbClass),
    sortOrder: Number(employee.sortOrder) || 0
  };
}

function rowCanSave(employee) {
  return Boolean(employee.name?.trim() && (employee.epfNo?.trim() || employee.location?.trim() || employee.costCentre?.trim()));
}

export default function EmployeesPage() {
  const [companies, setCompanies] = useState([]);
  useEffect(() => {
    api.get('/companies?limit=100').then((response) => setCompanies(payload(response).filter((company) => company.isActive !== false))).catch((error) => toast.error(error.userMessage));
  }, []);

  return <EmployeeRegister companies={companies}/>;
}

function EmployeeRegister({ companies }) {
  const [employees, setEmployees] = useState([]);
  const employeesRef = useRef([]);
  const employeeTableScrollRef = useRef(null);
  const bottomHorizontalScrollRef = useRef(null);
  const [columnWidths, setColumnWidths] = useState(readEmployeeColumnWidths);
  const [bottomScrollBounds, setBottomScrollBounds] = useState(null);
  const [nameColumnLocked, setNameColumnLocked] = useState(false);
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
      return [employee.employeeNo, employee.name]
        .some((value) => String(value || '').toLocaleLowerCase('en').includes(query));
    });
  }, [employees, search, unassignedOnly]);
  const hasUnfinishedChanges = employees.some((row) => row._draft)
    || Object.values(saveStates).some((status) => ['pending', 'saving', 'draft', 'incomplete', 'error'].includes(status));
  const employeeTableWidth = employeeRegisterColumns.reduce((sum, field) => sum + (columnWidths[field.key] || defaultEmployeeColumnWidth(field)), 104);
  const stickyColumnLeft = {
    selection: 0,
    epfNo: 40,
    name: 40 + (columnWidths.epfNo || defaultEmployeeColumnWidth(employeeRegisterColumns.find((field) => field.key === 'epfNo')))
  };
  const stickyCellStyle = (key, zIndex, backgroundColor) => stickyColumnLeft[key] === undefined
    ? undefined
    : {
      position: 'sticky',
      left: stickyColumnLeft[key],
      zIndex,
      backgroundColor,
      ...(key === 'name' && nameColumnLocked ? { boxShadow: '3px 0 6px -3px rgba(15, 23, 42, 0.42)' } : {})
    };

  useEffect(() => {
    const tableScroller = employeeTableScrollRef.current;
    if (loading || !tableScroller) {
      setBottomScrollBounds(null);
      return undefined;
    }

    const updateBounds = () => {
      const rect = tableScroller.getBoundingClientRect();
      const nextBounds = {
        left: Math.round(rect.left),
        width: Math.round(rect.width),
        enabled: tableScroller.scrollWidth > tableScroller.clientWidth + 1
      };
      setBottomScrollBounds((current) => current?.left === nextBounds.left
        && current?.width === nextBounds.width
        && current?.enabled === nextBounds.enabled ? current : nextBounds);
    };

    const resizeObserver = new ResizeObserver(updateBounds);
    resizeObserver.observe(tableScroller);
    const table = tableScroller.querySelector('table');
    if (table) resizeObserver.observe(table);
    window.addEventListener('resize', updateBounds);
    updateBounds();

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', updateBounds);
    };
  }, [employeeTableWidth, loading]);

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

  const changeCompany = (row, value) => {
    updateRow(keyOf(row), { company: value, sbClass: '' });
    ensureSubCompanies(value).catch((error) => toast.error(error.userMessage));
  };

  const cellClass = 'h-9 w-full rounded-none border-0 bg-white px-2 text-xs text-slate-900 outline-none focus:bg-blue-50 focus:ring-2 focus:ring-inset focus:ring-blue-500 disabled:opacity-70';
  const companyOptions = companies.map((company) => ({ value: company._id, label: company.name }));

  return <>
    {selected.length > 0 && <Panel className="mb-4 p-4"><div className="grid grid-cols-1 gap-3 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-end"><div className="pb-2 text-sm font-medium text-slate-700">{selected.length} selected</div><Select label="Company" value={bulkCompany} onChange={(event) => { setBulkCompany(event.target.value); setBulkSubCompany(''); ensureSubCompanies(event.target.value).catch((error) => toast.error(error.userMessage)); }} options={companyOptions} placeholder="Choose company"/><Select label="Sub-company" value={bulkSubCompany} onChange={(event) => setBulkSubCompany(event.target.value)} options={(subCompanies[bulkCompany] || []).map((row) => ({ value: row._id, label: row.name }))} placeholder={bulkCompany ? 'Choose sub-company' : 'Choose company first'} disabled={!bulkCompany}/><Button onClick={assignSelected} disabled={assigning || !bulkCompany || !bulkSubCompany}>{assigning ? 'Assigning...' : 'Assign selected'}</Button></div></Panel>}

    <Panel className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-sm font-semibold text-ink">Employee register</h2><p className="mt-0.5 text-xs text-slate-400">{visibleEmployees.length} shown · changes save automatically</p></div><div className="flex items-center gap-2"><SearchBox value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by employee no. or name..."/><Button variant="outline" onClick={() => setRefreshKey((value) => value + 1)} disabled={hasUnfinishedChanges}>Refresh</Button></div></div>
      {loading ? <Loading label="Loading employees"/> : <div ref={employeeTableScrollRef} onScroll={(event) => {
        setNameColumnLocked(event.currentTarget.scrollLeft > 0);
        const bottomScroller = bottomHorizontalScrollRef.current;
        if (bottomScroller && bottomScroller.scrollLeft !== event.currentTarget.scrollLeft) bottomScroller.scrollLeft = event.currentTarget.scrollLeft;
      }} className="employee-register-scroll-area overflow-x-auto bg-white">
        <table className="table-fixed border-separate border-spacing-0 border-l border-t border-slate-300 bg-white text-left text-sm" style={{ width: `${employeeTableWidth}px`, minWidth: `${employeeTableWidth}px`, backgroundColor: '#fff', color: '#111827', borderCollapse: 'separate', borderSpacing: 0 }}>
          <thead className="bg-white text-[10px] uppercase tracking-wide text-slate-900" style={{ backgroundColor: '#fff', color: '#111827' }}>
            <tr className="h-10">
              <th style={stickyCellStyle('selection', 30, '#fff')} className="sticky left-0 z-30 w-10 border-r border-b border-slate-300 bg-white px-2 py-2"><input type="checkbox" aria-label="Select all visible employees" checked={visibleEmployees.filter((row) => !row._draft).length > 0 && visibleEmployees.filter((row) => !row._draft).every((row) => selected.includes(row._id))} onChange={selectAllVisible} className="rounded border-slate-300 text-blue-600"/></th>
              {employeeRegisterColumns.map((field) => <th key={field.key} title={field.label} style={{ width: columnWidths[field.key] || defaultEmployeeColumnWidth(field), minWidth: columnWidths[field.key] || defaultEmployeeColumnWidth(field), backgroundColor: '#fff', color: '#111827', ...stickyCellStyle(field.key, 30, '#fff') }} className={`relative h-10 max-h-10 overflow-hidden text-ellipsis whitespace-nowrap border-r border-b border-slate-300 bg-white px-2 py-2 pr-3 text-left font-semibold ${stickyColumnLeft[field.key] === undefined ? '' : 'z-30'}`}>
                {field.label}
                <span role="separator" aria-orientation="vertical" aria-valuemin={56} aria-valuemax={800} aria-valuenow={columnWidths[field.key] || defaultEmployeeColumnWidth(field)} aria-label={`Resize ${field.label || 'calculated amount'} column`} tabIndex={0} title="Drag to resize. Double-click to reset." onPointerDown={(event) => startColumnResize(event, field)} onKeyDown={(event) => resizeColumnWithKeyboard(event, field)} onDoubleClick={(event) => resetColumnWidth(event, field)} className="absolute inset-y-0 right-0 z-10 w-2 cursor-col-resize touch-none select-none hover:bg-blue-400/70 focus:bg-blue-400/70"/>
              </th>)}
              <th style={{ backgroundColor: '#fff', color: '#111827' }} className="w-16 border-r border-b border-slate-300 bg-white px-2 py-2 text-center font-semibold">Delete</th>
            </tr>
          </thead>
          <tbody>
            {visibleEmployees.map((employee) => {
              const rowId = keyOf(employee);
              const disabled = saveStates[rowId] === 'saving' || deletingEmployee === employee._id;
              const derivedFields = calculateEmployeeDerivedFields(employee);
              const sheetCellStyle = { backgroundColor: activeRowKey === rowId ? '#eff6ff' : '#fff', color: '#111827' };
              const update = (field) => (event) => updateRow(rowId, { [field]: event.target.value });
              return <tr key={rowId} onClick={() => setActiveRowKey(rowId)} onFocusCapture={() => setActiveRowKey(rowId)} className={`${activeRowKey === rowId ? 'bg-blue-50' : 'bg-white'} h-10`}>
                <td style={stickyCellStyle('selection', 20, activeRowKey === rowId ? '#eff6ff' : '#fff')} className="sticky left-0 z-20 border-r border-b border-slate-300 px-2 py-1 text-center"><input type="checkbox" checked={selected.includes(employee._id)} disabled={employee._draft} onChange={() => setSelected((current) => current.includes(employee._id) ? current.filter((id) => id !== employee._id) : current.length < 100 ? [...current, employee._id] : (toast.error('Assign no more than 100 employees at a time.'), current))} aria-label={`Select ${employee.name || 'new employee row'}`} className="rounded border-slate-300 text-blue-600"/></td>
                {employeeRegisterColumns.map((field) => <td key={field.key} style={stickyCellStyle(field.key, 20, activeRowKey === rowId ? '#eff6ff' : '#fff')} className={`border-r border-b border-slate-300 p-0 ${stickyColumnLeft[field.key] === undefined ? '' : 'z-20'}`}>
                  {field.kind === 'calculatedAmount' ? <div aria-label={field.label} title={field.label} style={sheetCellStyle} className="flex h-9 w-full items-center justify-end bg-slate-50 px-2 text-xs tabular-nums text-slate-600">{displayTotal(derivedFields[field.key], 'amount')}</div>
                    : field.kind === 'company' ? <select aria-label={field.label} title={employee.company?.name || ''} style={sheetCellStyle} className={cellClass} value={idOf(employee.company)} onChange={(event) => changeCompany(employee, event.target.value)} disabled={disabled}><option value="">Not assigned</option>{companyOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
                    : field.kind === 'subCompany' ? <select aria-label={field.label} title={employee.sbClass?.name || ''} style={sheetCellStyle} className={cellClass} value={idOf(employee.sbClass)} onChange={update('sbClass')} disabled={disabled || !idOf(employee.company)}><option value="">Not assigned</option>{idOf(employee.sbClass) && !(subCompanies[idOf(employee.company)] || []).some((row) => row._id === idOf(employee.sbClass)) && <option value={idOf(employee.sbClass)}>{employee.sbClass?.name || 'Assigned sub-company'}</option>}{(subCompanies[idOf(employee.company)] || []).map((row) => <option key={row._id} value={row._id}>{row.name}</option>)}</select>
                    : <input aria-label={field.label} title={String(valueOf(employee[field.key]) || '')} style={sheetCellStyle} type="text" inputMode={field.kind === 'amount' || field.kind === 'quantity' ? 'decimal' : undefined} className={`${cellClass} ${field.key === 'name' ? 'font-medium' : ''}`} value={valueOf(employee[field.key])} onChange={update(field.key)} placeholder={field.key === 'name' ? 'Employee name' : ''} disabled={disabled}/>}</td>)}
                <td className="border-r border-b border-slate-300 px-2 py-1 text-center"><button title={employee._draft ? 'Remove draft row' : 'Delete employee'} aria-label={employee._draft ? 'Remove draft row' : 'Delete employee'} disabled={disabled} onClick={() => deleteEmployee(employee)} className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"><Trash2 size={14}/></button></td>
              </tr>;
            })}
            {visibleEmployees.length === 0 && <tr><td colSpan={employeeRegisterColumns.length + 2} className="border-r border-b border-slate-300 px-4 py-8 text-center text-sm text-slate-500">{search || unassignedOnly ? 'No employees match this view.' : 'No employees yet. Add a row below.'}</td></tr>}
          </tbody>
          {!loading && <tfoot className="bg-slate-100 font-semibold text-slate-700">
            <tr>
              <td style={stickyCellStyle('selection', 20)} className="sticky left-0 z-20 border-r border-b border-slate-300 border-t-2 border-t-slate-400 bg-slate-100 px-2 py-2"/>
              {employeeRegisterColumns.map((field) => <td key={`all-employees-total-${field.key}`} style={stickyCellStyle(field.key, 20)} className={`border-r border-b border-t-2 border-slate-300 border-t-slate-400 bg-slate-100 px-2 py-2 text-right tabular-nums ${stickyColumnLeft[field.key] === undefined ? '' : 'z-20'}`}>
                {field.key === 'name' ? 'Total' : isSummableField(field) ? displayTotal(sumField(employees, field), field.kind) : ''}
              </td>)}
              <td className="border-r border-b border-t-2 border-slate-300 border-t-slate-400 px-2 py-2"/>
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

    {bottomScrollBounds?.enabled && <div ref={bottomHorizontalScrollRef} onScroll={(event) => {
      const tableScroller = employeeTableScrollRef.current;
      if (tableScroller && tableScroller.scrollLeft !== event.currentTarget.scrollLeft) tableScroller.scrollLeft = event.currentTarget.scrollLeft;
    }} aria-label="Scroll employee columns" className="fixed bottom-0 z-40 h-4 overflow-x-auto overflow-y-hidden border-t border-slate-300 bg-slate-100 shadow-[0_-2px_8px_rgba(15,23,42,0.14)]" style={{ left: `${bottomScrollBounds.left}px`, width: `${bottomScrollBounds.width}px` }}>
      <div aria-hidden="true" style={{ width: `${employeeTableWidth}px`, height: '1px' }}/>
    </div>}

  </>;
}

