import express from 'express';
import Company from '../models/Company.js';
import SBClass from '../models/SBClass.js';
import Account from '../models/Account.js';
import AccountCategory from '../models/AccountCategory.js';
import AccrualEntry from '../models/AccrualEntry.js';
import ActualEntry from '../models/ActualEntry.js';
import FinancialPeriod from '../models/FinancialPeriod.js';
import { buildLineKey } from '../models/entryFactory.js';
import { asyncRoute, fail, ok, pagination } from '../utils/api.js';

export function entryRouter(Model) {
  const router = express.Router();
  router.get('/', asyncRoute(async (req, res) => {
    const { page, limit, skip } = pagination(req.query);
    const where = {};
    for (const field of ['company', 'sbClass', 'financialYear', 'month', 'status', 'accountCategory']) if (req.query[field] !== undefined && req.query[field] !== '') where[field] = field === 'sbClass' && req.query[field] === 'none' ? null : req.query[field];
    if (req.query.search) where.$or = [{ accountDescription: { $regex: req.query.search, $options: 'i' } }, { accountCode: { $regex: req.query.search, $options: 'i' } }];
    const [rows, total] = await Promise.all([Model.find(where).populate('company sbClass account accountCategory').sort(req.query.sort || 'accountCode accountDescription').skip(skip).limit(limit), Model.countDocuments(where)]);
    return ok(res, rows, { page, limit, total, pages: Math.ceil(total / limit) });
  }));
  router.get('/:id', asyncRoute(async (req, res) => {
    const row = await Model.findById(req.params.id).populate('company sbClass account accountCategory');
    if (!row) throw fail(404, 'Entry not found.');
    return ok(res, row);
  }));
  router.post('/', asyncRoute(async (req, res) => {
    const row = { ...req.body };
    await validateEntry(row);
    row.lineKey = buildLineKey(row);
    return ok(res.status(201), await Model.create(row));
  }));
  router.post('/bulk', asyncRoute(async (req, res) => {
    if (!Array.isArray(req.body.rows) || req.body.rows.length < 1 || req.body.rows.length > 500) throw fail(400, 'Provide between 1 and 500 rows.');
    const rows = req.body.rows.map((row) => ({ ...row }));
    for (const row of rows) { await validateEntry(row); row.lineKey = buildLineKey(row); }
    const seen = new Set();
    for (const row of rows) {
      const key = [row.company, row.sbClass || '', row.financialYear, row.month, row.lineKey].join('|');
      if (seen.has(key)) throw fail(409, 'The submitted batch contains duplicate account lines.');
      seen.add(key);
    }
    const existing = await Model.find({ $or: rows.map(({ company, sbClass, financialYear, month, lineKey }) => ({ company, sbClass: sbClass || null, financialYear, month, lineKey })) }).select('accountDescription financialYear month');
    if (existing.length) throw fail(409, 'Some account lines already exist. Edit them individually to replace an amount.', { count: existing.length });
    const inserted = await Model.insertMany(rows, { ordered: true });
    return ok(res.status(201), inserted, { count: inserted.length });
  }));
  router.put('/:id', asyncRoute(async (req, res) => {
    const existing = await Model.findById(req.params.id).select('commonExpenseAllocation salaryBatch');
    if (!existing) throw fail(404, 'Entry not found.');
    if (existing.commonExpenseAllocation) throw fail(409, 'This line belongs to a common expense allocation. Remove the full allocation from Common Expenses and enter it again.');
    if (existing.salaryBatch) throw fail(409, 'This line belongs to a salary upload. Remove the full salary batch from Employees & Salaries and upload it again.');
    const row = { ...req.body };
    await validateEntry(row);
    row.lineKey = buildLineKey(row);
    const updated = await Model.findByIdAndUpdate(req.params.id, row, { new: true, runValidators: true }).populate('company sbClass account accountCategory');
    if (!updated) throw fail(404, 'Entry not found.');
    return ok(res, updated);
  }));
  router.delete('/:id', asyncRoute(async (req, res) => {
    const entry = await Model.findById(req.params.id);
    if (!entry) throw fail(404, 'Entry not found.');
    if (entry.commonExpenseAllocation) throw fail(409, 'Remove the full allocation from the Common Expenses page.');
    if (entry.salaryBatch) throw fail(409, 'Remove the full salary batch from Employees & Salaries.');
    if (await FinancialPeriod.exists({ financialYear: entry.financialYear, month: entry.month, isClosed: true })) throw fail(409, 'This financial period is closed. Reopen it before changing entries.');
    await Model.deleteOne({ _id: entry._id });
    return ok(res, { id: req.params.id, deleted: true });
  }));
  return router;
}

async function validateEntry(row) {
  delete row.salaryBatch;
  if (row.sbClass === 'none' || row.sbClass === '') row.sbClass = null;
  if (row.account === '') row.account = undefined;
  if (!row.company || !row.accountCategory || !row.financialYear || !row.month || !row.accountDescription || row.amount === undefined) throw fail(400, 'Company, category, year, month, account description and amount are required.');
  if (!/^(?:\d{4}|\d{4}[-/]\d{2,4})$/.test(String(row.financialYear))) throw fail(400, 'Financial year format must be YYYY or YYYY-YY.');
  if (!Number.isInteger(Number(row.month)) || Number(row.month) < 1 || Number(row.month) > 12) throw fail(400, 'Month must be between 1 and 12.');
  if (!/^-?\d{1,14}(?:\.\d{1,2})?$/.test(String(row.amount))) throw fail(400, 'Amount must be a decimal with up to two decimal places.');
  const company = await Company.findById(row.company).select('isActive');
  if (!company) throw fail(400, 'Selected company does not exist.');
  if (!company.isActive) throw fail(400, 'Activate the selected company before entering records.');
  const category = await AccountCategory.findById(row.accountCategory).select('isActive');
  if (!category) throw fail(400, 'Selected account category does not exist.');
  if (!category.isActive) throw fail(400, 'Activate the selected account category before entering records.');
  if (await FinancialPeriod.exists({ financialYear: row.financialYear, month: Number(row.month), isClosed: true })) throw fail(409, 'This financial period is closed. Reopen it before changing entries.');
  if (row.sbClass) {
    const sbClass = await SBClass.findOne({ _id: row.sbClass, company: row.company }).select('isActive');
    if (!sbClass) throw fail(400, 'SB Class must belong to the selected company.');
    if (!sbClass.isActive) throw fail(400, 'Activate the selected SB Class before entering records.');
  }
  if (row.account) {
    const account = await Account.findById(row.account).select('company category isActive');
    if (!account) throw fail(400, 'Selected account does not exist.');
    if (!account.isActive) throw fail(400, 'Activate the selected account before entering records.');
    if (account.company && account.company.toString() !== row.company.toString()) throw fail(400, 'Selected account belongs to a different company.');
    if (account.category.toString() !== row.accountCategory.toString()) throw fail(400, 'Selected account does not match the chosen category.');
  }
}

export const accrualEntryRouter = entryRouter(AccrualEntry);
export const actualEntryRouter = entryRouter(ActualEntry);
