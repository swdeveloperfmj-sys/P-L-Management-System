import express from 'express';
import XLSX from 'xlsx';
import AccrualEntry from '../models/AccrualEntry.js';
import ActualEntry from '../models/ActualEntry.js';
import Company from '../models/Company.js';
import SBClass from '../models/SBClass.js';
import Account from '../models/Account.js';
import AccountCategory from '../models/AccountCategory.js';
import Employee from '../models/Employee.js';
import { overlayEmployeeSalaryPeriod } from '../utils/employeeSalaryPeriod.js';
import { employeeRosterFields } from '../utils/employeeFields.js';
import mongoose from 'mongoose';
import { asyncRoute, fail, ok } from '../utils/api.js';
import { buildPnlRows } from '../utils/pnl-template.js';
import { financialMonthMatch, financialPeriodMatch, financialYearLabel, financialYearMatch } from '../utils/financial-year.js';
import { getComparisonReport } from './financial.js';

const router = express.Router();
const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const templates = {
  companies: ['code', 'name', 'legalName', 'email', 'phone', 'currency'],
  'sb-classes': ['code', 'name', 'companyCode'],
  accounts: ['code', 'description', 'categoryCode', 'companyCode'],
  accruals: ['companyCode', 'sbClassCode', 'categoryCode', 'accountCode', 'accountDescription', 'financialYear', 'month', 'amount', 'remarks'],
  actuals: ['companyCode', 'sbClassCode', 'categoryCode', 'accountCode', 'accountDescription', 'financialYear', 'month', 'amount', 'remarks']
};
router.get('/template/:kind', asyncRoute(async (req, res) => {
  const kind = req.params.kind;
  if (!templates[kind]) return ok(res.status(404), null);
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.aoa_to_sheet([templates[kind]]);
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Import');
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${kind}-template.xlsx"`);
  return res.send(buffer);
}));
router.get('/employees', asyncRoute(async (req, res) => {
  const type = String(req.query.type || 'actual');
  if (!['accrual', 'actual'].includes(type)) throw fail(400, 'Choose Predicted or Actual.');
  const employees = await Employee.find({ isActive: true })
    .populate('company sbClass', 'name')
    .sort({ sortOrder: 1, name: 1 })
    .lean();
  const year = String(req.query.financialYear || '');
  const month = Number(req.query.month);
  const periodEmployees = /^\d{4}$/.test(year) && Number.isInteger(month) && month >= 1 && month <= 12
    ? await overlayEmployeeSalaryPeriod(employees, Number(year), month, type)
    : employees;
  const fields = employeeRosterFields.flatMap((field) => field.key === 'name'
    ? [field, { key: 'department', label: 'Department', type: 'text' }]
    : field.key === 'bra2'
      ? [field, { key: 'basicBraTotal', label: 'Basic + BRA 1 + BRA 2', type: 'amount' }]
      : [field]);
  fields.push(
    { key: 'company', label: 'Company', type: 'text' },
    { key: 'sbClass', label: 'Sub-company', type: 'text' }
  );
  const worksheet = XLSX.utils.aoa_to_sheet([
    fields.map((field) => field.label),
    ...periodEmployees.map((employee) => fields.map((field) => {
      const value = field.key === 'basicBraTotal'
        ? ['basicSalary', 'bra1', 'bra2'].reduce((total, key) => total + (Number(employee[key]?.toString?.() ?? employee[key]) || 0), 0)
        : field.key === 'company' ? employee.company?.name
          : field.key === 'sbClass' ? employee.sbClass?.name
            : employee[field.key];
      if (value == null || value === '') return '';
      if (field.type === 'amount' || field.type === 'quantity') return Number(value.toString?.() ?? value);
      return String(value);
    }))
  ]);
  worksheet['!cols'] = fields.map((field) => ({ wch: Math.min(32, Math.max(14, field.label.length + 3)) }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Employees');
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="employee-register-${type}.xlsx"`);
  return res.send(buffer);
}));
router.get('/pnl-comparison', asyncRoute(async (req, res) => {
  const report = await getComparisonReport(req.query);
  const view = report.view;
  const series = view === 'variation' ? 'both' : (req.query.series || 'both');
  if (!['accrual', 'actual', 'both'].includes(series)) throw fail(400, 'Choose Predicted, Actual or Both for the comparison export.');

  const typeNames = { accrual: 'PRED', actual: 'ACT' };
  const types = series === 'both' ? ['accrual', 'actual'] : [series];
  const currentRows = types.flatMap((type) => report.current[type].pnlRows);
  const comparisonRows = report.comparison ? types.flatMap((type) => report.comparison[type].pnlRows) : [];
  const rowsByKey = new Map();
  for (const row of [...currentRows, ...comparisonRows]) if (!rowsByKey.has(row.key)) rowsByKey.set(row.key, row);

  const requestedItemIds = req.query.accountCategories ? [...new Set(String(req.query.accountCategories).split(',').map((id) => id.trim()).filter(Boolean))] : [];
  if (requestedItemIds.length > 100 || requestedItemIds.some((id) => !mongoose.isValidObjectId(id))) throw fail(400, 'Select up to 100 valid P&L items.');
  const selectedItems = requestedItemIds.length ? await AccountCategory.find({ _id: { $in: requestedItemIds } }).select('name').lean() : [];
  if (selectedItems.length !== requestedItemIds.length) throw fail(400, 'One or more selected P&L items are unavailable.');
  let pnlRows = [...rowsByKey.values()];
  if (requestedItemIds.length) {
    const selectedIds = new Set(requestedItemIds);
    const filteredRows = [];
    let pendingSection = null;
    let sectionAdded = false;
    for (const row of pnlRows) {
      if (row.kind === 'section') { pendingSection = row; sectionAdded = false; continue; }
      if (!row.categoryIds?.some((id) => selectedIds.has(String(id)))) continue;
      if (pendingSection && !sectionAdded) { filteredRows.push(pendingSection); sectionAdded = true; }
      filteredRows.push(row);
    }
    pnlRows = filteredRows;
  }

  const labelPeriod = (period) => {
    if (!period) return '';
    if (period.range) {
      const format = (part) => part ? `${monthNames[part.month - 1]} ${part.financialYear}` : '';
      const from = format(period.range.from);
      const to = format(period.range.to);
      if (from && to) return `${from} to ${to}`;
      if (from) return `${from} onward`;
      if (to) return `Through ${to}`;
    }
    if (period.annual) return String(period.financialYear);
    const endMonth = monthNames[period.month - 1];
    return period.accumulated ? `January to ${endMonth} ${period.financialYear}` : `${endMonth} ${period.financialYear}`;
  };
  const headers = view === 'variation'
    ? ['Description', 'Predicted', 'Actual', 'Variation (ACT - PRED)', 'Variation %']
    : ['Description', ...types.flatMap((type) => [
      `${typeNames[type]} ${view === 'mom' ? 'Month 1' : view === 'yoy' ? 'Year 1' : 'current'}`,
      `${typeNames[type]} ${view === 'mom' ? 'Month 2' : view === 'yoy' ? 'Year 2' : 'comparison'}`,
      `${typeNames[type]} Variation (${view === 'mom' ? 'Month 2 - Month 1' : view === 'yoy' ? 'Year 2 - Year 1' : 'current - comparison'})`
    ])];
  const rowFor = (result, type, key) => result?.[type]?.pnlRows.find((row) => row.key === key)?.amount || '0.00';
  const cents = (value) => {
    const [whole = '0', fraction = ''] = String(value ?? '0').split('.');
    const sign = whole.startsWith('-') ? -1n : 1n;
    return BigInt(whole || 0) * 100n + sign * BigInt((fraction + '00').slice(0, 2));
  };
  const money = (value) => {
    const sign = value < 0n ? '-' : '';
    const absolute = value < 0n ? -value : value;
    return `${sign}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`;
  };
  const percentChange = (current, baseline) => {
    const base = cents(baseline);
    if (base === 0n) return '';
    const difference = cents(current) - base;
    const top = (difference < 0n ? -difference : difference) * 10000n;
    const bottom = base < 0n ? -base : base;
    const rounded = (top + bottom / 2n) / bottom;
    const sign = (difference < 0n) !== (base < 0n) ? '-' : '';
    return `${sign}${rounded / 100n}.${String(rounded % 100n).padStart(2, '0')}`;
  };
  const values = pnlRows.map((row) => {
    if (row.kind === 'section') return [row.label, ...headers.slice(1).map(() => '')];
    if (view === 'variation') {
      const accrual = rowFor(report.current, 'accrual', row.key);
      const actual = rowFor(report.current, 'actual', row.key);
      const difference = money(cents(actual) - cents(accrual));
      const currentAccrual = Number(accrual) / (row.kind === 'percentage' ? 100 : 1);
      const currentActual = Number(actual) / (row.kind === 'percentage' ? 100 : 1);
      const changePct = row.kind === 'percentage' ? '' : percentChange(actual, accrual);
      return [row.label, currentAccrual, currentActual, Number(difference), changePct === '' ? '' : Number(changePct) / 100];
    }
    const output = [row.label];
    for (const type of types) {
      const current = rowFor(report.current, type, row.key);
      const previous = rowFor(report.comparison, type, row.key);
      const difference = money(view === 'mom' || view === 'yoy' ? cents(previous) - cents(current) : cents(current) - cents(previous));
      const divisor = row.kind === 'percentage' ? 100 : 1;
      output.push(Number(current) / divisor, Number(previous) / divisor, Number(difference));
    }
    return output;
  });

  const selectedCompany = req.query.company ? await Company.findById(req.query.company).select('name').lean() : null;
  const selectedSBClass = req.query.sbClass && req.query.sbClass !== 'none' ? await SBClass.findById(req.query.sbClass).select('name').lean() : null;
  const scopeRows = [
    ['Profit and Loss Comparison Report'],
    [`View: ${view === 'mom' ? 'Month over Month' : view === 'yoy' ? 'Year over Year' : view === 'accumulated' ? 'Accumulated' : 'Predicted vs Actual Variation'}`],
    [`Current period: ${labelPeriod(report.currentPeriod)}`],
    ...(report.comparisonPeriod ? [[`Comparison period: ${labelPeriod(report.comparisonPeriod)}`]] : []),
    ...(selectedCompany ? [[`Company: ${selectedCompany.name}`]] : []),
    ...(req.query.sbClass === 'none' ? [['Sub-company: Company-wide (no sub-company)']] : selectedSBClass ? [[`Sub-company: ${selectedSBClass.name}`]] : []),
    ...(selectedItems.length ? [[`P&L items: ${selectedItems.map((item) => item.name).join(', ')}`]] : []),
    []
  ];
  const headerRow = scopeRows.length;
  const worksheet = XLSX.utils.aoa_to_sheet([...scopeRows, headers, ...values]);
  worksheet['!cols'] = [{ wch: 42 }, ...headers.slice(1).map(() => ({ wch: 19 }))];
  for (let index = 0; index < pnlRows.length; index++) {
    const row = pnlRows[index];
    if (row.kind === 'section') continue;
    const excelRow = headerRow + index + 1;
    for (let column = 1; column < headers.length; column++) {
      const cell = worksheet[XLSX.utils.encode_cell({ r: excelRow, c: column })];
      if (!cell) continue;
      if (view === 'variation') {
        if (row.kind === 'percentage') cell.z = column <= 2 ? '0.00%' : column === 3 ? '0.00 "pp"' : '@';
        else if (column === 4) cell.z = '0.00%';
        else cell.z = '#,##0.00;[Red](#,##0.00);-';
      } else if (row.kind === 'percentage') {
        if ((column - 1) % 3 === 0 || (column - 1) % 3 === 1) cell.z = '0.00%';
        else cell.z = '[Green]+0.00 "pp";[Red]-0.00 "pp";0.00 "pp"';
      } else if ((column - 1) % 3 === 2) cell.z = '[Green]+#,##0.00;[Red]-#,##0.00;-';
      else cell.z = '#,##0.00;[Red](#,##0.00);-';
    }
  }
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'P&L Comparison');
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  const yearFilePart = report.currentPeriod.financialYear.replace(/[^a-zA-Z0-9_-]/g, '-');
  const filename = view === 'mom' || view === 'yoy'
    ? view === 'yoy'
      ? `pnl-yoy-${yearFilePart}-vs-${report.comparisonPeriod.financialYear}.xlsx`
      : `pnl-mom-${yearFilePart}-${report.currentPeriod.month}-vs-${report.comparisonPeriod.financialYear}-${report.comparisonPeriod.month}.xlsx`
    : `pnl-${view}-${yearFilePart}-${report.currentPeriod.month}.xlsx`;
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.send(buffer);
}));
router.get('/pnl', asyncRoute(async (req, res) => {
  const match = {};
  let selectedCompanyNames = null;
  if (req.query.company && req.query.companies) throw fail(400, 'Choose one company filter format.');
  if (req.query.companies) {
    const requestedIds = [...new Set(String(req.query.companies).split(',').map((id) => id.trim()).filter(Boolean))];
    if (!requestedIds.length || requestedIds.length > 100 || requestedIds.some((id) => !mongoose.isValidObjectId(id))) throw fail(400, 'Select up to 100 valid companies.');
    const selectedCompanies = await Company.find({ _id: { $in: requestedIds }, name: { $not: /^\s*(?:COSOLIDATE|CONSOLIDATE)\s*$/i } }).select('name').lean();
    if (selectedCompanies.length !== requestedIds.length) throw fail(400, 'One or more selected companies are unavailable.');
    selectedCompanyNames = selectedCompanies.map((company) => company.name);
    match.company = { $in: selectedCompanies.map((company) => company._id) };
  }
  for (const field of ['company', 'sbClass']) if (req.query[field]) {
    if (req.query[field] === 'none' && field === 'sbClass') match[field] = null;
    else if (!mongoose.isValidObjectId(req.query[field])) throw fail(400, `Invalid ${field} filter.`);
    else match[field] = new mongoose.Types.ObjectId(req.query[field]);
  }
  if (!match.company) {
    const consolidationIds = await Company.find({ name: { $regex: /^\s*(?:COSOLIDATE|CONSOLIDATE)\s*$/i } }).distinct('_id');
    if (consolidationIds.length) match.company = { $nin: consolidationIds };
  }
  const periodMatch = financialPeriodMatch(req.query);
  if (periodMatch) Object.assign(match, periodMatch);
  else Object.assign(match, financialYearMatch(req.query) || {}, financialMonthMatch(req.query) || {});
  if (!selectedCompanyNames && match.company && !Array.isArray(match.company)) {
    const selectedCompany = await Company.findById(match.company).select('name').lean();
    selectedCompanyNames = selectedCompany ? [selectedCompany.name] : [];
  }
  let selectedSBClassName = null;
  if (req.query.sbClass === 'none') selectedSBClassName = 'Company-wide (no sub-company)';
  else if (match.sbClass) {
    const selectedSBClass = await SBClass.findById(match.sbClass).select('name').lean();
    selectedSBClassName = selectedSBClass?.name || null;
  }
  const mode = req.query.mode || 'both';
  if (!['accrual', 'actual', 'both'].includes(mode)) throw fail(400, 'Mode must be Predicted, Actual or Both.');
  const [accrual, actual] = await Promise.all([
    mode === 'actual' ? [] : AccrualEntry.find({ ...match, status: 'posted' }).populate('accountCategory').lean(),
    mode === 'accrual' ? [] : ActualEntry.find({ ...match, status: 'posted' }).populate('accountCategory').lean()
  ]);
  const cents = (value) => { const [whole, frac = ''] = String(value || '0').split('.'); const sign = whole.startsWith('-') ? -1n : 1n; return BigInt(whole || 0) * 100n + sign * BigInt((frac + '00').slice(0, 2)); };
  const money = (value) => { const sign = value < 0n ? '-' : ''; const n = value < 0n ? -value : value; return `${sign}${n / 100n}.${String(n % 100n).padStart(2, '0')}`; };
  const summarize = (entries) => {
    const byCategory = new Map(); let operatingExpenses = 0n;
    for (const entry of entries) {
      const category = entry.accountCategory; if (!category) continue;
      const id = String(category._id);
      const current = byCategory.get(id) || { id, code: category.code, name: category.name, group: category.statementGroup, amount: 0n };
      const amount = cents(entry.amount); current.amount += amount; byCategory.set(id, current);
      if (category.statementGroup === 'operating_expense') operatingExpenses += amount;
    }
    const categories = [...byCategory.values()].map((category) => ({ ...category, amount: money(category.amount) }));
    const totals = { operating_expense: money(operatingExpenses) };
    return { rows: buildPnlRows(categories, totals), categories, totals };
  };
  const acc = mode === 'actual' ? null : summarize(accrual);
  const act = mode === 'accrual' ? null : summarize(actual);
  const summaries = [acc, act].filter(Boolean);
  const rowsByKey = new Map();
  for (const summary of summaries) for (const row of summary.rows) if (!rowsByKey.has(row.key)) rowsByKey.set(row.key, row);
  const requestedItemIds = req.query.accountCategories ? [...new Set(String(req.query.accountCategories).split(',').map((id) => id.trim()).filter(Boolean))] : [];
  if (requestedItemIds.length > 100 || requestedItemIds.some((id) => !mongoose.isValidObjectId(id))) throw fail(400, 'Select up to 100 valid P&L items.');
  const selectedItems = requestedItemIds.length
    ? await AccountCategory.find({ _id: { $in: requestedItemIds } }).select('name').lean()
    : [];
  if (selectedItems.length !== requestedItemIds.length) throw fail(400, 'One or more selected P&L items are unavailable.');
  let pnlRows = [...rowsByKey.values()];
  if (requestedItemIds.length) {
    const selectedIds = new Set(requestedItemIds);
    const filteredRows = [];
    let pendingSection = null;
    let sectionAdded = false;
    for (const row of pnlRows) {
      if (row.kind === 'section') { pendingSection = row; sectionAdded = false; continue; }
      if (!row.categoryIds?.some((id) => selectedIds.has(String(id)))) continue;
      if (pendingSection && !sectionAdded) { filteredRows.push(pendingSection); sectionAdded = true; }
      filteredRows.push(row);
    }
    pnlRows = filteredRows;
  }
  const headers = ['Description', ...(mode === 'actual' ? ['ACT'] : mode === 'accrual' ? ['PRED'] : ['PRED', 'ACT'])];
  const valueFor = (summary, key) => summary?.rows.find((row) => row.key === key)?.amount ?? '';
  const rows = pnlRows.map((row) => {
    const values = summaries.map((summary) => {
      const value = valueFor(summary, row.key);
      if (row.kind === 'section') return '';
      if (value === '') return 0;
      return row.kind === 'percentage' ? Number(value) / 100 : Number(value);
    });
    return [row.label, ...values];
  });
  const workbook = XLSX.utils.book_new();
  const hasPeriodFilter = Boolean(req.query.financialYear || req.query.financialYearFrom || req.query.financialYearTo || req.query.month || req.query.monthFrom || req.query.monthTo || req.query.periodFromYear || req.query.periodToYear);
  const periodName = (year, month) => `${monthNames[Number(month) - 1] || month} ${year}`;
  const selectedMonthLabel = req.query.periodFromYear || req.query.periodToYear
    ? req.query.periodFromYear && req.query.periodToYear
      ? `${periodName(req.query.periodFromYear, req.query.periodFromMonth)} to ${periodName(req.query.periodToYear, req.query.periodToMonth)}`
      : req.query.periodFromYear
        ? `${periodName(req.query.periodFromYear, req.query.periodFromMonth)} onward`
        : `Through ${periodName(req.query.periodToYear, req.query.periodToMonth)}`
    : req.query.month
      ? monthNames[Number(req.query.month) - 1] || req.query.month
      : req.query.monthFrom || req.query.monthTo
        ? `${req.query.monthFrom ? monthNames[Number(req.query.monthFrom) - 1] : 'January'} to ${req.query.monthTo ? monthNames[Number(req.query.monthTo) - 1] : 'December'}`
        : 'All months';
  const scopeRows = selectedCompanyNames || selectedSBClassName || hasPeriodFilter || selectedItems.length ? [
    ['Profit and Loss Report'],
    ...(selectedCompanyNames ? [[`Companies: ${selectedCompanyNames.join(', ')}`]] : []),
    ...(selectedSBClassName ? [[`Sub-company: ${selectedSBClassName}`]] : []),
    ...(selectedItems.length ? [[`P&L items: ${selectedItems.map((item) => item.name).join(', ')}`]] : []),
    [`Financial year: ${financialYearLabel(req.query)}`],
    [`Month: ${selectedMonthLabel}`],
    []
  ] : [];
  const headerRow = scopeRows.length;
  const worksheet = XLSX.utils.aoa_to_sheet([...scopeRows, headers, ...rows]);
  worksheet['!cols'] = [{ wch: 42 }, ...headers.slice(1).map(() => ({ wch: 18 }))];
  for (let index = 0; index < rows.length; index++) {
    const r = headerRow + index + 1;
    const row = pnlRows[index];
    if (row?.kind === 'section') continue;
    for (let c = 1; c < headers.length; c++) {
      const cell = worksheet[XLSX.utils.encode_cell({ r, c })];
      if (!cell) continue;
      if (row?.kind === 'percentage') cell.z = '0.00%';
      else cell.z = '#,##0.00;[Red](#,##0.00);-';
    }
  }
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Profit and Loss');
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="profit-and-loss.xlsx"');
  return res.send(buffer);
}));
router.get('/:kind', asyncRoute(async (req, res) => {
  const kind = req.params.kind;
  let Model; let query = {};
  if (kind === 'companies') Model = Company;
  else if (kind === 'sb-classes') Model = SBClass;
  else if (kind === 'accounts') Model = Account;
  else if (kind === 'accruals') Model = AccrualEntry;
  else if (kind === 'actuals') Model = ActualEntry;
  else return ok(res.status(404), null);
  if (kind === 'companies') query.name = { $not: /^\s*(?:COSOLIDATE|CONSOLIDATE)\s*$/i };
  for (const f of ['company', 'sbClass', 'financialYear', 'month', 'status']) if (req.query[f]) query[f] = req.query[f];
  const rows = await Model.find(query).populate(kind === 'sb-classes' ? 'company' : kind === 'accounts' ? 'company category' : ['accruals', 'actuals'].includes(kind) ? 'company sbClass accountCategory' : '').lean();
  const normalized = rows.map((r) => ({ ...r, id: r._id.toString(), amount: r.amount == null ? '' : Number(r.amount?.toString?.() || r.amount), company: r.company?.name || r.company || '', sbClass: r.sbClass?.name || r.sbClass || '', accountCategory: r.accountCategory?.name || r.accountCategory || '', category: r.category?.name || r.category || '', account: r.account?.description || r.account || '', companyCode: r.company?.code || '', sbClassCode: r.sbClass?.code || '', categoryCode: r.category?.code || r.accountCategory?.code || '', accountCategoryName: r.accountCategory?.name || '' }));
  const workbook = XLSX.utils.book_new();
  const exportName = kind === 'accruals' ? 'Predicted' : kind;
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(normalized), exportName.slice(0, 31));
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${exportName.toLowerCase()}-export.xlsx"`);
  return res.send(buffer);
}));
export default router;
