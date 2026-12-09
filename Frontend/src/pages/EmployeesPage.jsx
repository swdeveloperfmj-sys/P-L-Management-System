import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Download, Eraser, FileSpreadsheet, Plus, Trash2, Unlink } from 'lucide-react';
import { toast } from 'sonner';
import { api, downloadFile, payload } from '../lib/api.js';
import { Button, EmptyState, Loading, Modal, Panel, SearchBox, Select } from '../components/Ui.jsx';
import ReportingMonthPicker from '../components/ReportingMonthPicker.jsx';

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
    // The workbook calculates E.P.F 20% as E.P.F 8% + E.P.F 12%.
    epf20: epf8 + epf12,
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
const formatAmountInput = (value) => {
  const raw = String(valueOf(value) ?? '').replace(/[ ,]/g, '').trim();
  if (!raw) return '';
  const number = Number(raw);
  return Number.isFinite(number) ? displayTotal(number, 'amount') : String(valueOf(value));
};

function employeeProfilePayload(employee) {
  return {
    ...Object.fromEntries(employeeDataColumns.filter(({ kind }) => kind === 'text').map(({ key }) => [key, valueOf(employee[key])])),
    company: idOf(employee.company), sbClass: idOf(employee.sbClass),
    sortOrder: Number(employee.sortOrder) || 0
  };
}

function employeeSalaryPayload(employee) {
  const derivedFields = calculateEmployeeDerivedFields(employee);
  return Object.fromEntries(employeeDataColumns
    .filter(({ kind }) => kind === 'amount' || kind === 'quantity')
    .map(({ key }) => [key, derivedFields[key] ?? valueOf(employee[key])]));
}

function employeePayload(employee) {
  return { ...employeeProfilePayload(employee), ...employeeSalaryPayload(employee) };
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
  const today = new Date();
  const [registerType, setRegisterType] = useState('actual');
  const [salaryPeriod, setSalaryPeriod] = useState({ financialYear: String(today.getFullYear()), month: String(today.getMonth() + 1) });
  const salaryPeriodRef = useRef({ ...salaryPeriod, type: registerType });
  salaryPeriodRef.current = { ...salaryPeriod, type: registerType };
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
  const [editingAmountCell, setEditingAmountCell] = useState('');
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [selected, setSelected] = useState([]);
  const [activeRowKey, setActiveRowKey] = useState('');
  const [subCompanies, setSubCompanies] = useState({});
  const [bulkCompany, setBulkCompany] = useState('');
  const [bulkSubCompany, setBulkSubCompany] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [saveStates, setSaveStates] = useState({});
  const [deletingEmployee, setDeletingEmployee] = useState('');
  const [excelHandle, setExcelHandle] = useState(null);
  const [excelFileName, setExcelFileName] = useState('');
  const [excelSyncing, setExcelSyncing] = useState(false);
  const [excelSyncedAt, setExcelSyncedAt] = useState(null);
  const [excelSyncError, setExcelSyncError] = useState('');
  const [employeeSheetDownloaded, setEmployeeSheetDownloaded] = useState(false);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [showClearValues, setShowClearValues] = useState(false);
  const [clearingValues, setClearingValues] = useState(false);
  const excelSyncLockRef = useRef(false);
  const excelSignatureRef = useRef('');
  const excelAttemptedSignatureRef = useRef('');
  const syncExcelFileRef = useRef(null);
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
    api.get('/employees/payroll', { params: { limit: 500, ...salaryPeriod, type: registerType } })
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
  }, [refreshKey, salaryPeriod.financialYear, salaryPeriod.month, registerType]);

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

  const syncExcelFile = async (handle, { force = false, announce = false } = {}) => {
    if (!handle || excelSyncLockRef.current || hasUnfinishedChanges) return;
    excelSyncLockRef.current = true;
    try {
      const file = await handle.getFile();
      const signature = `${file.lastModified}:${file.size}`;
      if (!force && (signature === excelSignatureRef.current || signature === excelAttemptedSignatureRef.current)) return;
      excelAttemptedSignatureRef.current = signature;
      setExcelSyncing(true);
      const formData = new FormData();
      formData.append('file', file, file.name);
      formData.append('financialYear', salaryPeriodRef.current.financialYear);
      formData.append('month', salaryPeriodRef.current.month);
      formData.append('type', salaryPeriodRef.current.type);
      const response = await api.post('/employees/sync-excel', formData);
      const synced = payload(response);
      const employeesResponse = await api.get('/employees/payroll', { params: { limit: 500, ...salaryPeriodRef.current } });
      setRows(payload(employeesResponse));
      setSaveStates({});
      excelSignatureRef.current = signature;
      setExcelSyncError('');
      setExcelSyncedAt(new Date());
      if (announce) toast.success(`Excel connected · ${synced.updated} updated, ${synced.added} added.`);
    } catch (error) {
      setExcelSyncError(error.userMessage || 'Sync failed. Check the Excel file and try saving it again.');
      if (announce) toast.error(error.userMessage || 'Could not sync this Excel file.');
    } finally {
      excelSyncLockRef.current = false;
      setExcelSyncing(false);
    }
  };
  syncExcelFileRef.current = syncExcelFile;

  const connectExcel = async () => {
    if (!window.showOpenFilePicker) {
      toast.error('Excel auto-sync needs Chrome or Edge. Open this page in Chrome or Edge to connect a workbook.');
      return;
    }
    try {
      const [handle] = await window.showOpenFilePicker({
        multiple: false,
        types: [{ description: 'Excel workbook', accept: { 'application/vnd.ms-excel': ['.xls'], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] } }]
      });
      excelSignatureRef.current = '';
      excelAttemptedSignatureRef.current = '';
      setExcelHandle(handle);
      setExcelFileName(handle.name);
      setExcelSyncError('');
      setExcelSyncedAt(null);
      await syncExcelFile(handle, { force: true, announce: true });
    } catch (error) {
      if (error.name !== 'AbortError') toast.error(error.userMessage || 'Could not connect to that Excel file.');
    }
  };

  const downloadEmployeeSheet = async () => {
    setDownloadingExcel(true);
    try {
      const { financialYear, month } = salaryPeriodRef.current;
      await downloadFile('/export/employees', `employee-register-${salaryPeriodRef.current.type}-${financialYear}-${String(month).padStart(2, '0')}.xlsx`, salaryPeriodRef.current);
      setEmployeeSheetDownloaded(true);
      toast.success('Employee sheet downloaded. Select that file with Connect Excel.');
    } catch (error) {
      toast.error(error.userMessage || 'Could not download the employee sheet.');
    } finally {
      setDownloadingExcel(false);
    }
  };

  const disconnectExcel = () => {
    setExcelHandle(null);
    setExcelFileName('');
    setExcelSyncError('');
    setExcelSyncedAt(null);
    excelSignatureRef.current = '';
    excelAttemptedSignatureRef.current = '';
  };

  const clearEmployeeValues = async () => {
    if (hasUnfinishedChanges || excelHandle || excelSyncing || clearingValues) return;
    setClearingValues(true);
    try {
      const response = await api.put('/employees/clear-values', salaryPeriodRef.current);
      const result = payload(response);
      setSaveStates({});
      setShowClearValues(false);
      setRefreshKey((value) => value + 1);
      toast.success(`Salary values cleared for ${Number(result.cleared) || 0} employees.`);
    } catch (error) {
      toast.error(error.userMessage || 'Could not clear employee values.');
    } finally {
      setClearingValues(false);
    }
  };

  useEffect(() => {
    if (!excelHandle) return undefined;
    const interval = window.setInterval(() => syncExcelFileRef.current?.(excelHandle), 2500);
    return () => window.clearInterval(interval);
  }, [excelHandle]);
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
    let persistedKey = key;
    try {
      values = employeePayload(row);
      if (row._draft) {
        const response = await api.post('/employees', employeeProfilePayload(row));
        const saved = payload(response);
        const next = setRows((current) => current.map((item) => keyOf(item) === key
          ? { ...saved, ...item, _id: saved._id, _draft: false, draftId: undefined, sortOrder: saved.sortOrder }
          : item));
        persistedKey = saved._id;
        savingRef.current.delete(key);
        savingRef.current.add(persistedKey);
        clearTimeout(timerRef.current.get(key)); timerRef.current.delete(key);
        setSaveStates((current) => { const result = { ...current }; delete result[key]; result[persistedKey] = 'saving'; return result; });
        try { await reorderEmployees(next); }
        catch (error) { toast.error(`Employee saved, but row position could not be saved: ${error.userMessage}`); setRefreshKey((value) => value + 1); }
      } else await api.put(`/employees/${row._id}`, employeeProfilePayload(row));
      await api.put(`/employees/payroll/${persistedKey}`, {
        ...salaryPeriodRef.current,
        ...employeeSalaryPayload(row)
      });
      setRowStatus(persistedKey, 'saved');
    } catch (error) {
      setRowStatus(persistedKey, 'error');
      toast.error(error.userMessage);
    } finally {
      savingRef.current.delete(key);
      savingRef.current.delete(persistedKey);
      const latest = employeesRef.current.find((employee) => keyOf(employee) === key || (values && !employee._draft && employee._id === persistedKey));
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
  const registerLabel = registerType === 'accrual' ? 'Predicted' : 'Actual';
  const changeRegister = (type) => {
    if (type === registerType || hasUnfinishedChanges || excelSyncing || excelHandle) return;
    setEmployeeSheetDownloaded(false);
    setEditingAmountCell('');
    setRegisterType(type);
  };

  return <>
    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-lg font-semibold text-ink">Employees &amp; Salaries</h1>
        <p className="mt-1 text-xs text-slate-500">Keep predicted and actual payroll values separate; each register feeds its matching P&amp;L column.</p>
      </div>
      <div role="tablist" aria-label="Employee salary register" className="inline-flex w-fit rounded-lg border border-slate-200 bg-slate-100 p-1">
        {[{ value: 'accrual', label: 'Predicted Employee Salary' }, { value: 'actual', label: 'Actual Employee Salary' }].map((tab) => <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={registerType === tab.value}
          onClick={() => changeRegister(tab.value)}
          disabled={hasUnfinishedChanges || excelSyncing || Boolean(excelHandle)}
          className={`rounded-md px-3 py-2 text-xs font-semibold transition sm:text-sm ${registerType === tab.value ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'} disabled:cursor-not-allowed disabled:opacity-50`}
        >{tab.label}</button>)}
      </div>
    </div>
    {selected.length > 0 && <Panel className="mb-4 p-4"><div className="grid grid-cols-1 gap-3 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-end"><div className="pb-2 text-sm font-medium text-slate-700">{selected.length} selected</div><Select label="Company" value={bulkCompany} onChange={(event) => { setBulkCompany(event.target.value); setBulkSubCompany(''); ensureSubCompanies(event.target.value).catch((error) => toast.error(error.userMessage)); }} options={companyOptions} placeholder="Choose company"/><Select label="Sub-company" value={bulkSubCompany} onChange={(event) => setBulkSubCompany(event.target.value)} options={(subCompanies[bulkCompany] || []).map((row) => ({ value: row._id, label: row.name }))} placeholder={bulkCompany ? 'Choose sub-company' : 'Choose company first'} disabled={!bulkCompany}/><Button onClick={assignSelected} disabled={assigning || !bulkCompany || !bulkSubCompany}>{assigning ? 'Assigning...' : 'Assign selected'}</Button></div></Panel>}

    <Panel className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold text-ink">{registerLabel} Employee Salary</h2>
            <p className="mt-0.5 text-xs text-slate-400">{visibleEmployees.length} shown · changes save automatically{excelHandle && <span title={`${excelFileName}${excelSyncError ? ` · ${excelSyncError}` : ''}`}> · Excel {excelSyncing ? 'syncing…' : excelSyncError ? 'sync error' : excelSyncedAt ? `synced ${excelSyncedAt.toLocaleTimeString()}` : 'connected'}</span>}</p>
          </div>
          <div className="w-full sm:w-40">
            <ReportingMonthPicker label="Salary period" financialYear={salaryPeriod.financialYear} month={salaryPeriod.month} onChange={(period) => { setEmployeeSheetDownloaded(false); setSalaryPeriod(period); }} disabled={loading || hasUnfinishedChanges || excelSyncing || Boolean(excelHandle)}/>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by employee no. or name..."/>
          <Button variant="outline" onClick={() => setRefreshKey((value) => value + 1)} disabled={hasUnfinishedChanges || excelSyncing}>Refresh</Button>
          <Button variant="outline" onClick={downloadEmployeeSheet} disabled={excelSyncing || downloadingExcel} title="Download the employee sheet before connecting it"><Download size={15}/>{downloadingExcel ? 'Downloading…' : 'Download Excel'}</Button>
          <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
            <Button variant="outline" onClick={connectExcel} disabled={!employeeSheetDownloaded || hasUnfinishedChanges || excelSyncing} title={excelHandle ? `Connected to ${excelFileName}` : 'Download the employee sheet first, then connect that workbook'}><FileSpreadsheet size={15}/>{excelHandle ? 'Change Excel' : 'Connect Excel'}</Button>
            <Button variant="danger" onClick={() => setShowClearValues(true)} disabled={!employees.length || loading || hasUnfinishedChanges || excelSyncing || Boolean(excelHandle) || clearingValues} title={excelHandle ? 'Disconnect Excel before clearing values' : hasUnfinishedChanges ? 'Wait for employee changes to finish saving' : 'Clear salary values for the selected month'}><Eraser size={15}/>{clearingValues ? 'Clearing…' : 'Clear values'}</Button>
            {excelHandle && <Button variant="outline" className="px-2" onClick={disconnectExcel} disabled={excelSyncing} title="Disconnect Excel" aria-label="Disconnect Excel"><Unlink size={15}/></Button>}
          </div>
        </div>
      </div>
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
              const disabled = saveStates[rowId] === 'saving' || deletingEmployee === employee._id || excelSyncing;
              const derivedFields = calculateEmployeeDerivedFields(employee);
              const sheetCellStyle = { backgroundColor: activeRowKey === rowId ? '#eff6ff' : '#fff', color: '#111827' };
              const update = (field) => (event) => updateRow(rowId, { [field]: event.target.value });
              const amountBlur = (field) => {
                const currentValue = String(valueOf(employee[field.key]) ?? '').replace(/[ ,]/g, '').trim();
                const number = Number(currentValue);
                if (currentValue && Number.isFinite(number)) {
                  const formatted = number.toFixed(2);
                  if (formatted !== currentValue) updateRow(rowId, { [field.key]: formatted });
                }
                setEditingAmountCell('');
              };
              const navigateGrid = (event) => {
                const { key, currentTarget } = event;
                const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
                const vertical = key === 'ArrowUp' || key === 'ArrowDown' || key === 'Enter';
                if (!horizontal && !vertical) return;
                if (horizontal && currentTarget instanceof HTMLInputElement) {
                  const { selectionStart, selectionEnd, value } = currentTarget;
                  if (selectionStart !== selectionEnd) return;
                  if (key === 'ArrowLeft' && selectionStart > 0) return;
                  if (key === 'ArrowRight' && selectionEnd < value.length) return;
                }
                event.preventDefault();
                const direction = key === 'ArrowLeft' || key === 'ArrowUp' || (key === 'Enter' && event.shiftKey) ? -1 : 1;
                const cellRow = currentTarget.closest('tr');
                const table = currentTarget.closest('table');
                const gridRows = Array.from(table?.tBodies?.[0]?.rows || []).filter((row) => row.querySelector('[data-employee-grid-cell]'));
                if (horizontal) {
                  const cells = Array.from(cellRow.querySelectorAll('[data-employee-grid-cell]'));
                  const index = cells.indexOf(currentTarget);
                  for (let next = index + direction; next >= 0 && next < cells.length; next += direction) {
                    if (!cells[next].disabled) { cells[next].focus(); break; }
                  }
                  return;
                }
                const rowIndex = gridRows.indexOf(cellRow);
                const targetRow = gridRows[rowIndex + direction];
                if (!targetRow) return;
                const columnIndex = Number(currentTarget.dataset.gridIndex);
                const cells = Array.from(targetRow.querySelectorAll('[data-employee-grid-cell]')).filter((cell) => !cell.disabled);
                cells.sort((first, second) => Math.abs(Number(first.dataset.gridIndex) - columnIndex) - Math.abs(Number(second.dataset.gridIndex) - columnIndex));
                cells[0]?.focus();
              };
              return <tr key={rowId} onClick={() => setActiveRowKey(rowId)} onFocusCapture={() => setActiveRowKey(rowId)} className={`${activeRowKey === rowId ? 'bg-blue-50' : 'bg-white'} h-10`}>
                <td style={stickyCellStyle('selection', 20, activeRowKey === rowId ? '#eff6ff' : '#fff')} className="sticky left-0 z-20 border-r border-b border-slate-300 px-2 py-1 text-center"><input type="checkbox" checked={selected.includes(employee._id)} disabled={employee._draft} onChange={() => setSelected((current) => current.includes(employee._id) ? current.filter((id) => id !== employee._id) : current.length < 100 ? [...current, employee._id] : (toast.error('Assign no more than 100 employees at a time.'), current))} aria-label={`Select ${employee.name || 'new employee row'}`} className="rounded border-slate-300 text-blue-600"/></td>
                {employeeRegisterColumns.map((field) => <td key={field.key} style={stickyCellStyle(field.key, 20, activeRowKey === rowId ? '#eff6ff' : '#fff')} className={`border-r border-b border-slate-300 p-0 ${stickyColumnLeft[field.key] === undefined ? '' : 'z-20'}`}>
                  {field.kind === 'calculatedAmount' ? <div aria-label={field.label} title={field.label} style={sheetCellStyle} className="flex h-9 w-full items-center justify-end bg-slate-50 px-2 text-xs tabular-nums text-slate-600">{displayTotal(derivedFields[field.key], 'amount')}</div>
                    : field.kind === 'company' ? <select data-employee-grid-cell data-grid-index={employeeRegisterColumns.indexOf(field)} aria-label={field.label} title={employee.company?.name || ''} style={sheetCellStyle} className={cellClass} value={idOf(employee.company)} onChange={(event) => changeCompany(employee, event.target.value)} onKeyDown={navigateGrid} disabled={disabled}><option value="">Not assigned</option>{companyOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
                    : field.kind === 'subCompany' ? <select data-employee-grid-cell data-grid-index={employeeRegisterColumns.indexOf(field)} aria-label={field.label} title={employee.sbClass?.name || ''} style={sheetCellStyle} className={cellClass} value={idOf(employee.sbClass)} onChange={update('sbClass')} onKeyDown={navigateGrid} disabled={disabled || !idOf(employee.company)}><option value="">Not assigned</option>{idOf(employee.sbClass) && !(subCompanies[idOf(employee.company)] || []).some((row) => row._id === idOf(employee.sbClass)) && <option value={idOf(employee.sbClass)}>{employee.sbClass?.name || 'Assigned sub-company'}</option>}{(subCompanies[idOf(employee.company)] || []).map((row) => <option key={row._id} value={row._id}>{row.name}</option>)}</select>
                    : <input data-employee-grid-cell data-grid-index={employeeRegisterColumns.indexOf(field)} aria-label={field.label} title={String(valueOf(employee[field.key]) || '')} style={sheetCellStyle} type="text" inputMode={field.kind === 'amount' || field.kind === 'quantity' ? 'decimal' : undefined} className={`${cellClass} ${field.key === 'name' ? 'font-medium' : ''} ${field.kind === 'amount' ? 'text-right tabular-nums' : ''}`} value={field.kind === 'amount' && editingAmountCell !== `${rowId}:${field.key}` ? formatAmountInput(employee[field.key]) : valueOf(employee[field.key])} onFocus={() => { if (field.kind === 'amount') setEditingAmountCell(`${rowId}:${field.key}`); }} onChange={update(field.key)} onBlur={() => { if (field.kind === 'amount') amountBlur(field); }} onKeyDown={navigateGrid} placeholder={field.key === 'name' ? 'Employee name' : ''} disabled={disabled || Boolean(excelHandle)}/>}</td>)}
                <td className="border-r border-b border-slate-300 px-2 py-1 text-center"><button title={employee._draft ? 'Remove draft row' : 'Delete employee'} aria-label={employee._draft ? 'Remove draft row' : 'Delete employee'} disabled={disabled || Boolean(excelHandle)} onClick={() => deleteEmployee(employee)} className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"><Trash2 size={14}/></button></td>
              </tr>;
            })}
            {visibleEmployees.length === 0 && <tr><td colSpan={employeeRegisterColumns.length + 2} className="border-r border-b border-slate-300 px-4 py-8 text-center text-sm text-slate-500">{search || unassignedOnly ? 'No employees match this view.' : 'No employees yet. Add a row below.'}</td></tr>}
          </tbody>
          {!loading && <tfoot className="bg-slate-100 font-semibold text-slate-700">
            {[
              { key: 'all-employees', label: 'Total', rows: employees }
            ].map((totalRow) => <tr key={totalRow.key}>
              <td style={stickyCellStyle('selection', 20)} className="sticky left-0 z-20 border-r border-b border-slate-300 bg-slate-100 px-2 py-2"/>
              {employeeRegisterColumns.map((field) => <td key={`${totalRow.key}-${field.key}`} style={stickyCellStyle(field.key, 20)} className={`border-r border-b border-slate-300 bg-slate-100 px-2 py-2 text-right tabular-nums ${totalRow.key === 'all-employees' ? 'border-t-2 border-t-slate-400' : ''} ${stickyColumnLeft[field.key] === undefined ? '' : 'z-20'}`}>
                {field.key === 'name' ? totalRow.label : isSummableField(field) ? displayTotal(sumField(totalRow.rows, field), field.kind) : ''}
              </td>)}
              <td className={`border-r border-b border-slate-300 px-2 py-2 ${totalRow.key === 'all-employees' ? 'border-t-2 border-t-slate-400' : ''}`}/>
            </tr>)}
          </tfoot>}
        </table>
      </div>}
      {!loading && <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50 p-3 pb-5">
        <Button variant="outline" onClick={() => { setSearch(''); setUnassignedOnly(false); insertRowsAt(employeesRef.current.length); }} disabled={Boolean(excelHandle)}><Plus size={15}/>Add row</Button>
        <Button variant="outline" onClick={() => { setSearch(''); setUnassignedOnly(false); insertRowsAt(employeesRef.current.length, 5); }} disabled={Boolean(excelHandle)}><Plus size={15}/>Add 5 rows</Button>
        <Button variant="outline" onClick={() => insertRelativeToActive('above')} disabled={Boolean(excelHandle)}><Plus size={15}/>Insert above</Button>
        <Button variant="outline" onClick={() => insertRelativeToActive('below')} disabled={Boolean(excelHandle)}><Plus size={15}/>Insert below</Button>
        <Button variant="outline" onClick={removeActiveDraft} disabled={Boolean(excelHandle) || !employees.find((row) => keyOf(row) === activeRowKey)?._draft}><Trash2 size={15}/>Remove draft</Button>
        <span className="ml-auto text-xs text-slate-500">{excelHandle ? 'Save the connected workbook to sync changes. Disconnect Excel to edit employee data here.' : activeRowKey ? 'Selected row: use Insert above or Insert below · Download Excel first, then connect that file.' : 'Click a row to choose where to insert · Download Excel first, then connect that file.'}</span>
      </div>}
    </Panel>

    {showClearValues && <Modal title="Clear employee values?" onClose={() => { if (!clearingValues) setShowClearValues(false); }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="clear-values-title" className="space-y-5">
        <div className="flex items-start gap-3 rounded-2xl border border-rose-100 bg-rose-50 p-4">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-700"><Eraser size={21}/></div>
          <div>
            <h3 id="clear-values-title" className="text-sm font-semibold text-slate-900">Reset {registerLabel.toLowerCase()} salary values</h3>
            <p className="mt-1 text-sm leading-5 text-slate-600">This clears {registerLabel.toLowerCase()} salary values for all {employees.length} employees for {new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(new Date(Number(salaryPeriod.financialYear), Number(salaryPeriod.month) - 1, 1))}. The other register stays as it is. Formula columns will recalculate to 0.00.</p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Will be cleared</p>
            <p className="mt-1.5 text-sm leading-5 text-slate-700">Salary, BRA, arrears, leave amounts, no-pay and late deductions, OT, other deductions, allowances, and day/hour values.</p>
          </div>
          <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-3.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Will stay</p>
            <p className="mt-1.5 text-sm leading-5 text-slate-700">Employee numbers and details, sex, bank/branch/account details, and company assignments.</p>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
          <AlertTriangle size={17} className="mt-0.5 shrink-0"/>
          <p>This affects every active employee for the selected salary month and cannot be undone from this screen.</p>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setShowClearValues(false)} disabled={clearingValues}>Cancel</Button>
          <Button variant="danger" onClick={clearEmployeeValues} disabled={clearingValues || hasUnfinishedChanges || excelSyncing || Boolean(excelHandle)}><Eraser size={15}/>{clearingValues ? 'Clearing…' : 'Yes, clear values'}</Button>
        </div>
      </div>
    </Modal>}

    {bottomScrollBounds?.enabled && <div ref={bottomHorizontalScrollRef} onScroll={(event) => {
      const tableScroller = employeeTableScrollRef.current;
      if (tableScroller && tableScroller.scrollLeft !== event.currentTarget.scrollLeft) tableScroller.scrollLeft = event.currentTarget.scrollLeft;
    }} aria-label="Scroll employee columns" className="fixed bottom-0 z-40 h-4 overflow-x-auto overflow-y-hidden border-t border-slate-300 bg-slate-100 shadow-[0_-2px_8px_rgba(15,23,42,0.14)]" style={{ left: `${bottomScrollBounds.left}px`, width: `${bottomScrollBounds.width}px` }}>
      <div aria-hidden="true" style={{ width: `${employeeTableWidth}px`, height: '1px' }}/>
    </div>}

  </>;
}

