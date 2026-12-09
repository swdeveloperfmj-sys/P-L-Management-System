import express from 'express';
import multer from 'multer';
import XLSX from 'xlsx';
import mongoose from 'mongoose';
import Employee, { employeeIdentityKey } from '../models/Employee.js';
import EmployeeSalary from '../models/EmployeeSalary.js';
import SalaryBatch from '../models/SalaryBatch.js';
import Company from '../models/Company.js';
import SBClass from '../models/SBClass.js';
import AccountCategory from '../models/AccountCategory.js';
import ActualEntry from '../models/ActualEntry.js';
import AccrualEntry from '../models/AccrualEntry.js';
import FinancialPeriod from '../models/FinancialPeriod.js';
import { employeeAmountFields, employeeQuantityFields, employeeRosterFields, employeeTextFields } from '../utils/employeeFields.js';
import { overlayEmployeeSalaryPeriod, salaryFieldKeys } from '../utils/employeeSalaryPeriod.js';
import { asyncRoute, fail, ok, pagination } from '../utils/api.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024 } });

router.get('/', asyncRoute(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100));
  const skip = (page - 1) * limit;
  const where = { isActive: true };
  if (req.query.company) where.company = req.query.company;
  if (req.query.sbClass === 'unassigned') where.sbClass = null;
  if (req.query.search) {
    const search = new RegExp(escapeRegex(String(req.query.search).trim().slice(0, 100)), 'i');
    where.$or = ['name', 'epfNo', 'employeeNo', 'department', 'location', 'costCentre', 'designation'].map((field) => ({ [field]: search }));
  }
  const [rows, total] = await Promise.all([
    Employee.find(where).populate('company sbClass', 'name code').sort({ sortOrder: 1, name: 1 }).skip(skip).limit(limit),
    Employee.countDocuments(where)
  ]);
  return ok(res, rows, { page, limit, total, pages: Math.ceil(total / limit) });
}));

router.get('/payroll', asyncRoute(async (req, res) => {
  const period = validateEmployeeSalaryPeriod(req.query);
  const type = validateEmployeeSalaryType(req.query.type);
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100));
  const where = { isActive: true };
  if (req.query.company) where.company = req.query.company;
  if (req.query.sbClass === 'unassigned') where.sbClass = null;
  if (req.query.search) {
    const search = new RegExp(escapeRegex(String(req.query.search).trim().slice(0, 100)), 'i');
    where.$or = ['name', 'epfNo', 'employeeNo', 'department', 'location', 'costCentre', 'designation'].map((field) => ({ [field]: search }));
  }
  const [employees, total] = await Promise.all([
    Employee.find(where).populate('company sbClass', 'name code').sort({ sortOrder: 1, name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Employee.countDocuments(where)
  ]);
  const rows = await overlayEmployeeSalaryPeriod(employees, period.year, period.month, type);
  return ok(res, rows, { page, limit, total, pages: Math.ceil(total / limit), financialYear: String(period.year), month: period.month });
}));

router.get('/pnl-summary', asyncRoute(async (req, res) => {
  const period = validateEmployeeSalaryPeriod(req.query);
  const type = validateEmployeeSalaryType(req.query.type);
  const companyId = String(req.query.company || '');
  if (!mongooseId(companyId)) throw fail(400, 'Choose a valid company for the employee salary summary.');
  const company = await Company.findById(companyId).select('isActive');
  if (!company || !company.isActive) throw fail(400, 'Choose an active company for the employee salary summary.');

  const where = { isActive: true, company: company._id };
  const sbClassId = String(req.query.sbClass || '');
  if (sbClassId && sbClassId !== 'none') {
    if (!mongooseId(sbClassId)) throw fail(400, 'Choose a valid sub-company for the employee salary summary.');
    const sbClass = await SBClass.findOne({ _id: sbClassId, company: company._id, isActive: true }).select('_id');
    if (!sbClass) throw fail(400, 'The selected sub-company must belong to the chosen active company.');
    where.sbClass = sbClass._id;
  }

  const employees = await Employee.find(where).lean();
  const periodEmployees = await overlayEmployeeSalaryPeriod(employees, period.year, period.month, type);
  const cents = (value) => {
    const raw = String(value?.toString?.() ?? value ?? '').trim();
    const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(raw);
    if (!match) return 0n;
    const magnitude = BigInt(match[2]) * 100n + BigInt(((match[3] || '') + '00').slice(0, 2));
    return match[1] ? -magnitude : magnitude;
  };
  const money = (value) => {
    const sign = value < 0n ? '-' : '';
    const absolute = value < 0n ? -value : value;
    return `${sign}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`;
  };
  const total = (key) => periodEmployees.reduce((sum, employee) => sum + cents(employee[key]), 0n);
  const formulaFields = new Set([
    'total', 'totalForEpf', 'grossPay', 'epf8', 'totalDeductions', 'balancePay',
    'etf3', 'epf12', 'epf20', 'totalAllowances', 'bankTransferAmount'
  ]);
  const salaryInputKeys = salaryFieldKeys.filter((key) => !formulaFields.has(key));
  const employeesWithSalary = periodEmployees.filter((employee) => salaryInputKeys.some((key) => employee[key] != null && String(employee[key]).trim() !== '')).length;
  const values = {
    epf12: money(total('epf12')),
    etf3: money(total('etf3')),
    overtime: money(total('normalOtAmount') + total('doubleOtAmount')),
    staffAllowance: money(total('totalAllowances'))
  };
  return ok(res, { ...period, financialYear: String(period.year), company: company._id, sbClass: sbClassId || 'none', employees: periodEmployees.length, employeesWithSalary, hasPayrollData: employeesWithSalary > 0, values });
}));

router.post('/', asyncRoute(async (req, res) => {
  const values = await employeeValues(req.body);
  try {
    const employee = await Employee.create(values);
    return ok(res.status(201), await Employee.findById(employee._id).populate('company sbClass', 'name code'));
  } catch (error) {
    if (error.code === 11000) throw fail(409, 'An employee with the same EPF number or identifying details already exists.');
    throw error;
  }
}));

router.put('/bulk-assignment', asyncRoute(async (req, res) => {
  const ids = req.body.ids;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 100 || ids.some((id) => !mongooseId(id))) {
    throw fail(400, 'Select between 1 and 100 valid employees.');
  }
  const assignment = await validateAssignment(req.body.company, req.body.sbClass);
  const result = await Employee.updateMany(
    { _id: { $in: ids }, isActive: true },
    { $set: assignment }
  );
  return ok(res, { updated: result.modifiedCount, requested: ids.length });
}));

router.put('/clear-values', asyncRoute(async (req, res) => {
  const period = validateEmployeeSalaryPeriod(req.body);
  const type = validateEmployeeSalaryType(req.body.type);
  const formulaFields = new Set([
    'total', 'totalForEpf', 'grossPay', 'epf8', 'totalDeductions', 'balancePay',
    'etf3', 'epf12', 'epf20', 'totalAllowances', 'bankTransferAmount'
  ]);
  const reset = Object.fromEntries([
    ...employeeAmountFields.map(({ key }) => [key, formulaFields.has(key) ? '0.00' : null]),
    ...employeeQuantityFields.map(({ key }) => [key, null])
  ].map(([key, value]) => [type === 'accrual' ? `accrual.${key}` : key, value]));
  const employees = await Employee.find({ isActive: true }).select(`_id ${salaryFieldKeys.join(' ')}`).lean();
  if (employees.length) {
    await EmployeeSalary.bulkWrite(employees.map((employee) => ({
      updateOne: {
        filter: { employee: employee._id, year: period.year, month: period.month },
        update: {
          $set: reset,
          ...(type === 'accrual' ? { $setOnInsert: initialActualSalaryValues(employee, period) } : {})
        },
        upsert: true
      }
    })), { ordered: true });
  }
  return ok(res, { cleared: employees.length, financialYear: String(period.year), month: period.month });
}));

router.put('/reorder', asyncRoute(async (req, res) => {
  const ids = req.body.ids;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 500 || ids.some((id) => !mongooseId(id)) || new Set(ids).size !== ids.length) {
    throw fail(400, 'Provide up to 500 unique employee ids in the requested order.');
  }
  const employees = await Employee.find({ _id: { $in: ids }, isActive: true }).select('_id').lean();
  if (employees.length !== ids.length) throw fail(409, 'The employee list changed. Refresh it and try again.');
  await Employee.bulkWrite(ids.map((id, index) => ({
    updateOne: { filter: { _id: id, isActive: true }, update: { $set: { sortOrder: index } } }
  })));
  return ok(res, { reordered: ids.length });
}));

router.put('/payroll/:id', asyncRoute(async (req, res) => {
  if (!mongooseId(req.params.id)) throw fail(400, 'Invalid employee id.');
  const period = validateEmployeeSalaryPeriod(req.body);
  const type = validateEmployeeSalaryType(req.body.type);
  const employee = await Employee.findOne({ _id: req.params.id, isActive: true }).select(salaryFieldKeys.join(' ')).lean();
  if (!employee) throw fail(404, 'Active employee not found.');
  const formulaValues = withEmployeeFormulaValues(req.body);
  const values = Object.fromEntries(employeeAmountFields.map(({ key, label }) => [key, decimalValue(formulaValues[key], label)]));
  for (const { key, label } of employeeQuantityFields) values[key] = quantityValue(req.body[key], label);
  const salaryValues = Object.fromEntries(Object.entries(values).map(([key, value]) => [type === 'accrual' ? `accrual.${key}` : key, value]));
  const salary = await EmployeeSalary.findOneAndUpdate(
    { employee: req.params.id, year: period.year, month: period.month },
    { $set: salaryValues, ...(type === 'accrual' ? { $setOnInsert: initialActualSalaryValues(employee, period) } : {}) },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
  return ok(res, salary);
}));

router.put('/:id', asyncRoute(async (req, res) => {
  if (!mongooseId(req.params.id)) throw fail(400, 'Invalid employee id.');
  const employee = await Employee.findById(req.params.id);
  if (!employee) throw fail(404, 'Employee not found.');
  const values = await employeeValues({ ...employee.toObject(), ...req.body });
  employee.set(values);
  try { await employee.save(); }
  catch (error) {
    if (error.code === 11000) throw fail(409, 'An employee with the same EPF number or identifying details already exists.');
    throw error;
  }
  return ok(res, await Employee.findById(employee._id).populate('company sbClass', 'name code'));
}));

router.delete('/:id', asyncRoute(async (req, res) => {
  if (!mongooseId(req.params.id)) throw fail(400, 'Invalid employee id.');
  const employee = await Employee.findById(req.params.id);
  if (!employee) throw fail(404, 'Employee not found.');
  await SalaryBatch.updateMany(
    { 'rows.employee': employee._id },
    { $set: { 'rows.$[employeeRow].employee': null, 'rows.$[employeeRow].employeeName': employee.name } },
    { arrayFilters: [{ 'employeeRow.employee': employee._id }] }
  );
  await Employee.deleteOne({ _id: employee._id });
  return ok(res, { id: req.params.id, deleted: true });
}));

router.get('/salaries/batches', asyncRoute(async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const [rows, total] = await Promise.all([
    SalaryBatch.find().sort('-createdAt').skip(skip).limit(limit),
    SalaryBatch.countDocuments()
  ]);
  return ok(res, rows, { page, limit, total, pages: Math.ceil(total / limit) });
}));

router.delete('/salaries/batches/:id', asyncRoute(async (req, res) => {
  if (!mongooseId(req.params.id)) throw fail(400, 'Invalid salary batch id.');
  const batch = await SalaryBatch.findById(req.params.id);
  if (!batch) throw fail(404, 'Salary import not found.');
  if (await FinancialPeriod.exists({ financialYear: batch.financialYear, month: batch.month, isClosed: true })) {
    throw fail(409, 'This financial period is closed. Reopen it before removing the salary import.');
  }
  const Model = batch.type === 'accrual' ? AccrualEntry : ActualEntry;
  await Model.deleteMany({ salaryBatch: batch._id });
  await SalaryBatch.deleteOne({ _id: batch._id });
  return ok(res, { id: req.params.id, deleted: true });
}));

router.post('/salaries/preview', upload.single('file'), asyncRoute(async (req, res) => {
  const period = validateSalaryPeriod(req.body);
  if (!req.file) throw fail(400, 'Choose a salary Excel file first.');
  if (!/\.(xlsx|xls)$/i.test(req.file.originalname)) throw fail(400, 'Only .xls and .xlsx files are supported.');
  if (await FinancialPeriod.exists({ financialYear: period.financialYear, month: period.month, isClosed: true })) {
    throw fail(409, 'This financial period is closed. Reopen it before importing salaries.');
  }
  const [batchExists, salaryCategory] = await Promise.all([
    SalaryBatch.exists(period),
    AccountCategory.findOne({ name: /^Salaries$/i, statementGroup: 'operating_expense', isActive: true }).select('_id')
  ]);
  if (batchExists) throw fail(409, 'A salary import already exists for this period and type. Remove it before importing a replacement.');
  if (!salaryCategory) throw fail(409, 'The Salaries P&L category is missing. Run the Backend seed command first.');
  let workbook;
  try {
    workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellDates: true, cellFormula: false, cellHTML: false, sheetRows: 1002 });
  } catch {
    throw fail(400, 'The workbook could not be read. Check that it is valid and not password-protected.');
  }
  const rows = parseSalarySheet(workbook.Sheets[workbook.SheetNames[0]]);
  const employees = await Employee.find({ isActive: true })
    .populate('company', 'name code isActive')
    .populate('sbClass', 'name code isActive company')
    .lean();
  const byEpf = new Map();
  const byName = new Map();
  for (const employee of employees) {
    const epf = normalizeIdentifier(employee.epfNo);
    if (epf) byEpf.set(epf, [...(byEpf.get(epf) || []), employee]);
    const name = normalizePersonName(employee.name);
    byName.set(name, [...(byName.get(name) || []), employee]);
  }
  const seen = new Set();
  const preview = rows.map((row) => {
    const epf = normalizeIdentifier(row.epfNo);
    const name = normalizePersonName(row.name);
    const matches = epf ? (byEpf.get(epf) || []) : (byName.get(name) || []);
    const employee = matches.length === 1 ? matches[0] : null;
    const identity = epf ? `epf:${epf}` : `name:${name}`;
    let status = 'ready';
    let message = '';
    if (seen.has(identity)) { status = 'duplicate'; message = 'This employee appears more than once in the salary file.'; }
    else if (!matches.length) { status = 'unmatched'; message = 'No employee matched this EPF number or name.'; }
    else if (matches.length > 1) { status = 'ambiguous'; message = 'More than one employee has this name. Add the EPF No to the salary file.'; }
    else if (!employee.company || !employee.sbClass) { status = 'unassigned'; message = 'Assign this employee to a company and sub-company before importing salary.'; }
    else if (!employee.company.isActive || !employee.sbClass.isActive || String(employee.sbClass.company) !== String(employee.company._id)) { status = 'inactive'; message = 'This employee needs an active, matching company and sub-company assignment.'; }
    else if (!row.salaryAmount) { status = 'invalid'; message = 'Salary amount is missing or invalid.'; }
    seen.add(identity);
    return {
      rowNumber: row.rowNumber,
      epfNo: row.epfNo,
      name: row.name,
      salaryAmount: row.salaryAmount,
      employeeId: employee?._id || '',
      company: employee?.company?.name || '',
      sbClass: employee?.sbClass?.name || '',
      status,
      message
    };
  });
  return ok(res, {
    fileName: req.file.originalname,
    financialYear: period.financialYear,
    month: period.month,
    type: period.type,
    rows: preview,
    readyCount: preview.filter((row) => row.status === 'ready').length,
    blockedCount: preview.filter((row) => row.status !== 'ready').length
  });
}));

router.post('/salaries/confirm', asyncRoute(async (req, res) => {
  const period = validateSalaryPeriod(req.body);
  const rows = req.body.rows;
  const fileName = text(req.body.fileName, 'File name', 180);
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 500) throw fail(400, 'Choose between 1 and 500 salary rows to import.');
  if (await FinancialPeriod.exists({ financialYear: period.financialYear, month: period.month, isClosed: true })) {
    throw fail(409, 'This financial period is closed. Reopen it before importing salaries.');
  }
  if (await SalaryBatch.exists(period)) throw fail(409, 'A salary import already exists for this period and type. Remove it before importing a replacement.');
  const salaryCategory = await AccountCategory.findOne({ name: /^Salaries$/i, statementGroup: 'operating_expense', isActive: true }).select('_id code name');
  if (!salaryCategory) throw fail(409, 'The Salaries P&L category is missing. Run the Backend seed command first.');
  const seenEmployees = new Set();
  const preparedRows = rows.map((row) => {
    const employeeId = String(row.employeeId || '');
    if (!mongooseId(employeeId)) throw fail(400, 'A salary row has an invalid employee.');
    if (seenEmployees.has(employeeId)) throw fail(409, 'The salary file contains the same employee more than once.');
    seenEmployees.add(employeeId);
    const amount = String(row.salaryAmount ?? '').replace(/[ ,]/g, '').trim();
    if (!/^\d{1,14}(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) throw fail(400, 'Salary amounts must be positive and have up to two decimal places.');
    return { employeeId, amount };
  });
  const employeeIds = preparedRows.map((row) => row.employeeId);
  const employees = await Employee.find({ _id: { $in: employeeIds }, isActive: true })
    .populate('company', 'name code isActive')
    .populate('sbClass', 'name code isActive company');
  const employeesById = new Map(employees.map((employee) => [employee._id.toString(), employee]));
  const salaryRows = preparedRows.map(({ employeeId, amount }) => {
    const employee = employeesById.get(employeeId);
    if (!employee || !employee.company || !employee.sbClass) throw fail(409, 'Every salary row must match an active employee assigned to a company and sub-company.');
    if (!employee.company.isActive || !employee.sbClass.isActive) throw fail(409, 'Every salary row must use an active company and sub-company.');
    if (String(employee.sbClass.company) !== String(employee.company._id)) throw fail(409, 'An employee sub-company must belong to the assigned company.');
    return { employee, amount };
  });
  const totalCents = salaryRows.reduce((sum, row) => sum + centsFromAmount(row.amount), 0n);
  const Model = period.type === 'accrual' ? AccrualEntry : ActualEntry;
  let batch;
  try {
    batch = await SalaryBatch.create({
      ...period,
      totalAmount: mongoose.Types.Decimal128.fromString(amountFromCents(totalCents)),
      sourceFileName: fileName,
      rows: salaryRows.map(({ employee, amount }) => ({
        employee: employee._id,
        employeeName: employee.name,
        company: employee.company._id,
        sbClass: employee.sbClass._id,
        amount: mongoose.Types.Decimal128.fromString(amount)
      }))
    });
    await Model.insertMany(salaryRows.map(({ employee, amount }, index) => ({
      company: employee.company._id,
      sbClass: employee.sbClass._id,
      accountCategory: salaryCategory._id,
      accountCode: salaryCategory.code,
      accountDescription: employee.name,
      lineKey: `salary:${batch._id}:${index + 1}`,
      financialYear: period.financialYear,
      month: period.month,
      amount: mongoose.Types.Decimal128.fromString(amount),
      remarks: 'Imported employee salary',
      status: 'posted',
      salaryBatch: batch._id
    })), { ordered: true });
  } catch (error) {
    if (batch) await Promise.all([
      AccrualEntry.deleteMany({ salaryBatch: batch._id }),
      ActualEntry.deleteMany({ salaryBatch: batch._id }),
      SalaryBatch.deleteOne({ _id: batch._id })
    ]);
    if (error.code === 11000) throw fail(409, 'A salary import already exists for this period and type.');
    throw error;
  }
  return ok(res.status(201), { imported: salaryRows.length, totalAmount: amountFromCents(totalCents), batchId: batch._id });
}));

router.post('/import/preview', upload.single('file'), asyncRoute(async (req, res) => {
  if (!req.file) throw fail(400, 'Choose an Excel file first.');
  if (!/\.(xlsx|xls)$/i.test(req.file.originalname)) throw fail(400, 'Only .xls and .xlsx files are supported.');
  let workbook;
  try {
    workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellDates: true, cellFormula: false, cellHTML: false, sheetRows: 1002 });
  } catch {
    throw fail(400, 'The workbook could not be read. Check that it is valid and not password-protected.');
  }
  const sheetName = req.body.sheet || workbook.SheetNames[0];
  if (!workbook.SheetNames.includes(sheetName)) throw fail(400, 'Selected worksheet was not found.');
  const parsed = parseEmployeeSheet(workbook.Sheets[sheetName]);
  const keys = parsed.map(employeeIdentityKey);
  const existing = await Employee.find({ identityKey: { $in: keys } }).select('+identityKey').lean();
  const seen = new Set(existing.map((row) => row.identityKey));
  const rows = parsed.map((employee) => {
    const identityKey = employeeIdentityKey(employee);
    const duplicate = seen.has(identityKey);
    seen.add(identityKey);
    return { ...employee, duplicate, duplicateReason: duplicate ? 'This employee is already in the list or appears earlier in this file.' : '' };
  });
  return ok(res, { fileName: req.file.originalname, sheetName, rowCount: rows.length, rows });
}));

router.post('/import/confirm', asyncRoute(async (req, res) => {
  const rows = req.body.rows;
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 500) throw fail(400, 'Choose between 1 and 500 employees to import.');
  const values = await Promise.all(rows.map((row) => employeeValues({ ...row, company: '', sbClass: '' })));
  const keys = values.map(employeeIdentityKey);
  if (new Set(keys).size !== keys.length) throw fail(409, 'The selected rows contain duplicate employees.');
  if (await Employee.exists({ identityKey: { $in: keys } })) throw fail(409, 'One or more employees are already in the list. Review the preview and try again.');
  try {
    const inserted = await Employee.insertMany(values, { ordered: true });
    return ok(res.status(201), { imported: inserted.length, unassigned: inserted.length });
  } catch (error) {
    if (error.code === 11000) throw fail(409, 'An employee with the same EPF number or employee details already exists.');
    throw error;
  }
}));

router.post('/sync-excel', upload.single('file'), asyncRoute(async (req, res) => {
  const period = validateEmployeeSalaryPeriod(req.body);
  const type = validateEmployeeSalaryType(req.body.type);
  if (!req.file) throw fail(400, 'Choose an Excel file first.');
  if (!/\.(xlsx|xls)$/i.test(req.file.originalname)) throw fail(400, 'Only .xls and .xlsx files are supported.');
  let workbook;
  try {
    workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellDates: true, cellFormula: false, cellHTML: false, sheetRows: 1002 });
  } catch {
    throw fail(400, 'The workbook could not be read. Check that it is valid and not password-protected.');
  }
  const sheetName = req.body.sheet || workbook.SheetNames[0];
  if (!workbook.SheetNames.includes(sheetName)) throw fail(400, 'Selected worksheet was not found.');
  const rows = parseEmployeeSheet(workbook.Sheets[sheetName]);
  const existing = await Employee.find({ isActive: true }).select('+identityKey').lean();
  const byIdentity = new Map(existing.map((employee) => [employee.identityKey, employee]));
  const byDetails = new Map();
  for (const employee of existing) {
    const key = employeeDetailsKey(employee);
    byDetails.set(key, [...(byDetails.get(key) || []), employee]);
  }

  const seen = new Set();
  let nextSortOrder = existing.reduce((highest, employee) => Math.max(highest, Number(employee.sortOrder) || 0), -1) + 1;
  const planned = [];
  for (const row of rows) {
    const identityKey = employeeIdentityKey(row);
    if (seen.has(identityKey)) throw fail(409, 'The Excel file contains the same employee more than once.');
    seen.add(identityKey);
    let match = byIdentity.get(identityKey) || null;
    if (!match && row.epfNo) {
      const detailsMatches = byDetails.get(employeeDetailsKey(row)) || [];
      if (detailsMatches.length > 1) throw fail(409, `More than one existing employee matches ${row.name}. Check the EPF number in Excel.`);
      if (detailsMatches.length === 1) match = detailsMatches[0];
    }
    const values = await employeeValues({
      ...row,
      sortOrder: match?.sortOrder ?? nextSortOrder
    });
    if (!match) nextSortOrder += 1;
    planned.push({ match, values, salaryValues: Object.fromEntries(salaryFieldKeys.map((key) => [type === 'accrual' ? `accrual.${key}` : key, values[key]])) });
  }

  const changingIds = new Set(planned.filter((item) => item.match).map((item) => String(item.match._id)));
  const finalIdentityOwners = new Map(existing
    .filter((employee) => !changingIds.has(String(employee._id)))
    .map((employee) => [employee.identityKey, String(employee._id)]));
  for (const { match, values } of planned) {
    const owner = finalIdentityOwners.get(values.identityKey);
    if (owner && owner !== String(match?._id || 'new')) {
      throw fail(409, `The Excel file would create a duplicate employee record for ${values.name}.`);
    }
    finalIdentityOwners.set(values.identityKey, String(match?._id || `new:${values.identityKey}`));
  }

  const operations = planned.map(({ match, values }) => {
    const profileValues = Object.fromEntries(Object.entries(values).filter(([key]) => !salaryFieldKeys.includes(key)));
    return match
    ? { updateOne: {
      filter: { _id: match._id, isActive: true },
      update: { $set: Object.fromEntries(Object.entries(profileValues).filter(([key]) => key !== 'company' && key !== 'sbClass')) }
    } }
    : { insertOne: { document: profileValues } };
  });
  try {
    await Employee.bulkWrite(operations, { ordered: true });
  } catch (error) {
    if (error.code === 11000) throw fail(409, 'An employee identity changed while syncing. Refresh and check the Excel rows for duplicates.');
    throw error;
  }
  const syncedEmployees = await Employee.find({ identityKey: { $in: planned.map(({ values }) => values.identityKey) } }).select('+identityKey').lean();
  const employeeIdByIdentity = new Map(syncedEmployees.map((employee) => [employee.identityKey, employee._id]));
  await EmployeeSalary.bulkWrite(planned.map(({ match, values, salaryValues }) => ({
    updateOne: {
      filter: { employee: employeeIdByIdentity.get(values.identityKey), year: period.year, month: period.month },
      update: {
        $set: salaryValues,
        ...(type === 'accrual' ? { $setOnInsert: initialActualSalaryValues(match || {}, period) } : {})
      },
      upsert: true
    }
  })), { ordered: true });
  const updated = planned.filter((item) => item.match).length;
  return ok(res, { added: planned.length - updated, updated, synced: planned.length, financialYear: String(period.year), month: period.month, fileName: req.file.originalname, sheetName });
}));

async function employeeValues(input = {}) {
  const source = withEmployeeFormulaValues(input);
  const name = text(source.name, 'Employee name', 180, true);
  const values = {
    employeeNo: text(source.employeeNo, 'Employee number', 40),
    epfNo: text(source.epfNo, 'EPF number', 40),
    name,
    department: text(source.department, 'Department', 120),
    location: text(source.location, 'Location', 120),
    costCentre: text(source.costCentre, 'Cost centre', 120),
    designation: text(source.designation, 'Designation', 180),
    sortOrder: Number.isFinite(Number(source.sortOrder)) && Number(source.sortOrder) >= 0 ? Number(source.sortOrder) : 0,
    ...(await validateAssignment(source.company, source.sbClass))
  };
  for (const field of employeeTextFields) values[field.key] = text(source[field.key], field.label, field.maxLength);
  for (const field of employeeAmountFields) values[field.key] = decimalValue(source[field.key], field.label);
  for (const field of employeeQuantityFields) values[field.key] = quantityValue(source[field.key], field.label);
  if (!values.epfNo && !values.location && !values.costCentre) {
    throw fail(400, 'Enter an EPF number, location or cost centre so this employee can be identified.');
  }
  values.identityKey = employeeIdentityKey(values);
  return values;
}

function employeeDetailsKey(employee) {
  return [employee.name, employee.location, employee.costCentre]
    .map((value) => String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en'))
    .join('|');
}

function withEmployeeFormulaValues(employee) {
  const amount = (key) => Number(String(employee[key] ?? '').replace(/[ ,]/g, '')) || 0;
  const money = (value) => Number(value.toFixed(2)).toFixed(2);
  const total = amount('basicSalary') + amount('bra1') + amount('bra2') + amount('salaryArrears') + amount('balanceLeave');
  const totalForEpf = total - amount('noPayDeductions') - amount('late');
  const grossPay = totalForEpf + amount('normalOtAmount') + amount('doubleOtAmount');
  const epf8 = totalForEpf * 0.08;
  const totalDeductions = epf8 + amount('salaryAdvance') + amount('festivalAdvance') + amount('payeTax')
    + amount('phoneBill') + amount('deathDonation') + amount('stampDuty') + amount('personalLoan') + amount('otherDeduction');
  const balancePay = grossPay - totalDeductions;
  const etf3 = totalForEpf * 0.03;
  const epf12 = totalForEpf * 0.12;
  const totalAllowances = ['attendance', 'grooming', 'holidayExtraHr', 'meal', 'travelling', 'fuelAllowance', 'special', 'nightAllowance']
    .reduce((sum, key) => sum + amount(key), 0);
  return {
    ...employee,
    total: money(total),
    totalForEpf: money(totalForEpf),
    grossPay: money(grossPay),
    epf8: money(epf8),
    totalDeductions: money(totalDeductions),
    balancePay: money(balancePay),
    etf3: money(etf3),
    epf12: money(epf12),
    // The workbook's E.P.F 20% formula is E.P.F 8% + E.P.F 12%.
    epf20: money(epf8 + epf12),
    totalAllowances: money(totalAllowances),
    bankTransferAmount: money(balancePay + totalAllowances)
  };
}

async function validateAssignment(companyId, sbClassId) {
  const companyKey = String(companyId || '').trim();
  const sbClassKey = String(sbClassId || '').trim();
  if (companyKey && !mongooseId(companyKey)) throw fail(400, 'Choose a valid company.');
  if (sbClassKey && !mongooseId(sbClassKey)) throw fail(400, 'Choose a valid sub-company.');
  const company = companyKey ? await Company.findById(companyKey).select('isActive') : null;
  if (companyKey && (!company || !company.isActive)) throw fail(400, 'Choose an active company.');
  if (sbClassKey && !company) throw fail(400, 'Choose a company before assigning a sub-company.');
  if (sbClassKey) {
    const sbClass = await SBClass.findOne({ _id: sbClassKey, company: company._id, isActive: true }).select('_id');
    if (!sbClass) throw fail(400, 'The selected sub-company must belong to the selected active company.');
  }
  return { company: company?._id || null, sbClass: sbClassKey || null };
}

function parseEmployeeSheet(sheet) {
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false, blankrows: false });
  const headerRowIndex = rows.findIndex((row) => {
    const headers = row.map(normalizeHeader);
    return headers.includes('name') && headers.includes('location') && headers.includes('designation')
      && headers.includes('epfno') && (headers.includes('costcentre') || headers.includes('costcenter'));
  });
  if (headerRowIndex < 0) throw fail(400, 'Could not find the employee columns Name, EPF No, Location, Cost Centre and Designation.');
  const headers = rows[headerRowIndex].map(normalizeHeader);
  const indexOf = (...names) => headers.findIndex((header) => names.includes(header));
  const fieldIndexes = Object.fromEntries(employeeRosterFields.map((field) => [field.key, field.headers.reduce((found, alias) => found >= 0 ? found : indexOf(alias), -1)]));
  const employeeNoIndex = fieldIndexes.employeeNo;
  const nameIndex = fieldIndexes.name;
  const departmentIndex = indexOf('department');
  const employees = [];
  let department = '';
  for (let rowIndex = headerRowIndex + 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex];
    const name = text(row[nameIndex], 'Employee name', 180);
    if (!name) {
      const nonEmpty = row.map((value) => String(value ?? '').trim()).filter(Boolean);
      if (nonEmpty.length === 1 && employeeNoIndex >= 0) department = String(row[employeeNoIndex]).trim();
      continue;
    }
    const employee = { name, department: departmentIndex >= 0 ? String(row[departmentIndex] ?? '').trim() : department };
    for (const field of employeeRosterFields) {
      if (field.key === 'name') continue;
      const index = fieldIndexes[field.key];
      const value = index >= 0 ? String(row[index] ?? '').trim() : '';
      employee[field.key] = field.type === 'amount'
        ? sourceDecimalValue(value, field.label, rowIndex + 1)
        : field.type === 'quantity'
          ? sourceQuantityValue(value, field.label, rowIndex + 1)
          : text(value, field.label, field.maxLength);
    }
    employees.push(employee);
  }
  if (!employees.length) throw fail(400, 'No employee rows were found in the worksheet.');
  if (employees.length > 500) throw fail(400, 'Import no more than 500 employees at a time.');
  if (employees.some((employee) => !employee.epfNo && !employee.location && !employee.costCentre)) {
    throw fail(400, 'Every employee needs an EPF number, location or cost centre.');
  }
  return employees;
}

function decimalValue(value, label) {
  const normalized = String(value ?? '').trim().replace(/[ ,]/g, '');
  if (!normalized) return null;
  if (!/^-?\d{1,14}(?:\.\d{1,2})?$/.test(normalized)) throw fail(400, `${label} must be a number with up to two decimal places.`);
  return mongoose.Types.Decimal128.fromString(normalized);
}

function quantityValue(value, label) {
  const normalized = String(value ?? '').trim().replace(/[ ,]/g, '');
  if (!normalized) return null;
  if (!/^\d{1,9}(?:\.\d{1,3})?$/.test(normalized)) throw fail(400, `${label} must be a positive number.`);
  return Number(normalized);
}

function sourceDecimalValue(value, label, rowNumber) {
  const normalized = String(value ?? '').trim().replace(/[ ,]/g, '');
  if (!normalized) return '';
  if (!/^-?\d{1,14}(?:\.\d{1,2})?$/.test(normalized)) throw fail(400, `Employee row ${rowNumber}: ${label} must be a number with up to two decimal places.`);
  return normalized;
}

function sourceQuantityValue(value, label, rowNumber) {
  const normalized = String(value ?? '').trim().replace(/[ ,]/g, '');
  if (!normalized) return '';
  if (!/^\d{1,9}(?:\.\d{1,3})?$/.test(normalized)) throw fail(400, `Employee row ${rowNumber}: ${label} must be a positive number.`);
  return normalized;
}

function validateSalaryPeriod(body = {}) {
  const financialYear = String(body.financialYear || '').trim();
  const month = Number(body.month);
  const type = String(body.type || '');
  if (!/^(?:\d{4}|\d{4}[-/]\d{2,4})$/.test(financialYear)) throw fail(400, 'Financial year format must be YYYY or YYYY-YY.');
  if (!Number.isInteger(month) || month < 1 || month > 12) throw fail(400, 'Month must be between 1 and 12.');
  if (!['accrual', 'actual'].includes(type)) throw fail(400, 'Choose Predicted or Actual.');
  return { financialYear, month, type };
}

function validateEmployeeSalaryPeriod(body = {}) {
  const financialYear = String(body.financialYear ?? body.year ?? '').trim();
  const month = Number(body.month);
  if (!/^\d{4}$/.test(financialYear) || Number(financialYear) < 1900) throw fail(400, 'Choose a calendar year in YYYY format.');
  if (!Number.isInteger(month) || month < 1 || month > 12) throw fail(400, 'Choose a month between 1 and 12.');
  return { year: Number(financialYear), month };
}

function validateEmployeeSalaryType(value) {
  const type = String(value || 'actual');
  if (!['accrual', 'actual'].includes(type)) throw fail(400, 'Choose Predicted or Actual.');
  return type;
}

function initialActualSalaryValues(employee = {}, period) {
  const now = new Date();
  const isCurrentPeriod = period.year === now.getFullYear() && period.month === now.getMonth() + 1;
  return Object.fromEntries(salaryFieldKeys.map((key) => [key, isCurrentPeriod ? (employee[key] ?? null) : null]));
}

function parseSalarySheet(sheet) {
  if (!sheet) throw fail(400, 'The salary workbook has no worksheet.');
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false, blankrows: false });
  const headerRowIndex = rows.findIndex((row) => {
    const headers = row.map(normalizeHeader);
    return (headers.includes('epfno') || headers.includes('name') || headers.includes('employeename'))
      && headers.some((header) => ['salary', 'salaryamount', 'amount', 'grosssalary', 'netsalary'].includes(header));
  });
  if (headerRowIndex < 0) throw fail(400, 'Salary file needs EPF No or Name, plus Salary Amount columns.');
  const headers = rows[headerRowIndex].map(normalizeHeader);
  const find = (...names) => headers.findIndex((header) => names.includes(header));
  const epfIndex = find('epfno');
  const nameIndex = find('name', 'employeename');
  const amountIndex = find('salary', 'salaryamount', 'amount', 'grosssalary', 'netsalary');
  if (epfIndex < 0 && nameIndex < 0) throw fail(400, 'Salary file needs an EPF No or Name column.');
  const result = [];
  for (let rowIndex = headerRowIndex + 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex];
    const epfNo = epfIndex >= 0 ? String(row[epfIndex] ?? '').trim() : '';
    const name = nameIndex >= 0 ? String(row[nameIndex] ?? '').trim() : '';
    const rawAmount = String(row[amountIndex] ?? '').replace(/[ ,]/g, '').trim();
    if (!epfNo && !name && !rawAmount) continue;
    if (!epfNo && !name) throw fail(400, `Salary row ${rowIndex + 1} needs an EPF No or Name.`);
    if (!rawAmount || !/^\d{1,14}(?:\.\d{1,2})?$/.test(rawAmount) || Number(rawAmount) <= 0) {
      result.push({ rowNumber: rowIndex + 1, epfNo, name, salaryAmount: '', invalidAmount: true });
      continue;
    }
    result.push({ rowNumber: rowIndex + 1, epfNo, name, salaryAmount: rawAmount });
  }
  if (!result.length) throw fail(400, 'No salary rows were found in the worksheet.');
  if (result.length > 500) throw fail(400, 'Import no more than 500 salary rows at a time.');
  return result;
}

function normalizeIdentifier(value) { return String(value ?? '').trim().replace(/\s+/g, '').toLowerCase(); }
function normalizePersonName(value) { return String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en'); }
function centsFromAmount(value) {
  const [whole, fraction = ''] = String(value).split('.');
  return BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
}
function amountFromCents(value) { return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`; }

function normalizeHeader(value) {
  return String(value ?? '').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
}

function text(value, label, maxLength, required = false) {
  const result = String(value ?? '').trim();
  if (required && !result) throw fail(400, `${label} is required.`);
  if (result.length > maxLength) throw fail(400, `${label} must be ${maxLength} characters or fewer.`);
  return result;
}

function mongooseId(value) { return /^[a-f\d]{24}$/i.test(String(value || '')); }
function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

export default router;
