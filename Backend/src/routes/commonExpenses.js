import express from 'express';
import mongoose from 'mongoose';
import CommonExpenseAllocation from '../models/CommonExpenseAllocation.js';
import CommonExpenseRule from '../models/CommonExpenseRule.js';
import AccountCategory from '../models/AccountCategory.js';
import Company from '../models/Company.js';
import SBClass from '../models/SBClass.js';
import AccrualEntry from '../models/AccrualEntry.js';
import ActualEntry from '../models/ActualEntry.js';
import FinancialPeriod from '../models/FinancialPeriod.js';
import { asyncRoute, fail, ok, pagination } from '../utils/api.js';

const router = express.Router();
const amountPattern = /^-?\d{1,14}(?:\.\d{1,2})?$/;
const allowedExpenseCategoryNames = new Set([
  'Audit Expenses', 'Cleaning & Janitorial Expenses', 'Electricity', 'Computer Maintenance',
  'Office Equipment Repair & Maint', 'Office Equipmentt Maintenance', 'Office /Shoroom Maintenance',
  'Rent Expenses', 'Security Charges', 'Water Charges', 'Subscription and Renewal Fees',
  'Legal Fees & Stamp Duty', 'Audit expenses', 'Consultancy Fees', 'Advertisement - Recrruitment',
  'Training &  Accommodation', 'Secratarial Charges', 'Bank Commission & Charges',
  'Advertisement & Sales Promotion', 'Packing Materials', 'Vehicle License & Insurance',
  'Vehicle Maintenance - Fuel', 'Vehicle Maintenance - Services', 'Sales Expenses', 'Transport'
].map(normalizeCategoryName));

router.get('/categories', asyncRoute(async (_req, res) => {
  const categories = await AccountCategory.find({
    isActive: true,
    statementGroup: { $in: ['operating_expense', 'other_expense'] }
  }).select('name code statementGroup sortOrder').sort('sortOrder name').lean();
  const uniqueCategories = new Map();
  for (const category of categories) {
    const key = normalizeCategoryName(category.name);
    if (allowedExpenseCategoryNames.has(key) && !uniqueCategories.has(key)) uniqueCategories.set(key, category);
  }
  return ok(res, [...uniqueCategories.values()]);
}));

router.get('/rules', asyncRoute(async (_req, res) => {
  const rules = await CommonExpenseRule.find().populate('rows.company rows.sbClass').sort('mainLocation').lean();
  return ok(res, rules);
}));

router.put('/rules/:location', asyncRoute(async (req, res) => {
  const mainLocation = normalizeLocation(req.params.location);
  const rows = validateRuleRows(req.body.rows);
  const basisPoints = rows.map((row) => percentageBasisPoints(row.percentage));
  if (basisPoints.reduce((total, value) => total + value, 0) !== 10000) {
    throw fail(400, 'Allocation percentages for this main location must total exactly 100%.');
  }
  const targetKeys = new Set(rows.map((row) => `${row.company}:${row.sbClass || 'company-wide'}`));
  if (targetKeys.size !== rows.length) throw fail(400, 'Each company or sub-company target can appear only once in a main location.');
  await Promise.all(rows.map(async (row) => {
    const [company, sbClass] = await Promise.all([
      Company.findById(row.company).select('isActive'),
      row.sbClass ? SBClass.findOne({ _id: row.sbClass, company: row.company }).select('isActive') : Promise.resolve(null)
    ]);
    if (!company || !company.isActive) throw fail(400, 'Every allocation must use an active company.');
    if (row.sbClass && (!sbClass || !sbClass.isActive)) throw fail(400, 'Every sub-company must be active and belong to its selected company.');
  }));
  const rule = await CommonExpenseRule.findOneAndUpdate(
    { mainLocation },
    { $set: { mainLocation, rows } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  ).populate('rows.company rows.sbClass');
  return ok(res, rule);
}));

router.get('/allocations', asyncRoute(async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const where = {};
  if (req.query.mainLocation) where.mainLocation = normalizeLocation(req.query.mainLocation);
  if (req.query.financialYear) where.financialYear = req.query.financialYear;
  if (req.query.month) where.month = Number(req.query.month);
  const [rows, total] = await Promise.all([
    CommonExpenseAllocation.find(where).populate('accountCategory rows.company rows.sbClass').sort('-createdAt').skip(skip).limit(limit),
    CommonExpenseAllocation.countDocuments(where)
  ]);
  return ok(res, rows, { page, limit, total, pages: Math.ceil(total / limit) });
}));

router.post('/allocate', asyncRoute(async (req, res) => {
  const mainLocation = normalizeLocation(req.body.mainLocation);
  const financialYear = String(req.body.financialYear || '').trim();
  const month = Number(req.body.month);
  const type = String(req.body.type || '');
  const amount = String(req.body.amount ?? '').trim();
  const accountCategoryId = String(req.body.accountCategory || '');
  const remarks = '';
  if (!/^(?:\d{4}|\d{4}[-/]\d{2,4})$/.test(financialYear)) throw fail(400, 'Financial year format must be YYYY or YYYY-YY.');
  if (!Number.isInteger(month) || month < 1 || month > 12) throw fail(400, 'Month must be between 1 and 12.');
  if (!['accrual', 'actual'].includes(type)) throw fail(400, 'Choose Predicted or Actual.');
  if (!amountPattern.test(amount)) throw fail(400, 'Amount must have up to two decimal places.');
  if (!mongoose.isValidObjectId(accountCategoryId)) throw fail(400, 'Choose a P&L expense category.');
  if (await FinancialPeriod.exists({ financialYear, month, isClosed: true })) throw fail(409, 'This financial period is closed. Reopen it before adding allocations.');

  const [rule, category] = await Promise.all([
    CommonExpenseRule.findOne({ mainLocation }).populate('rows.company rows.sbClass'),
    AccountCategory.findOne({
      _id: accountCategoryId,
      isActive: true,
      statementGroup: { $in: ['operating_expense', 'other_expense'] }
    }).select('name code statementGroup isActive')
  ]);
  if (!rule || !rule.rows.length) throw fail(400, `No allocation rules are configured for ${mainLocation}.`);
  if (!category || !allowedExpenseCategoryNames.has(normalizeCategoryName(category.name))) {
    throw fail(400, 'Choose an expense category from the P&L list.');
  }
  if (req.body.expectedRuleUpdatedAt && new Date(req.body.expectedRuleUpdatedAt).getTime() !== new Date(rule.updatedAt).getTime()) {
    throw fail(409, 'Allocation percentages changed after the preview. Review the latest percentages and try again.');
  }
  const ruleRows = rule.rows || [];
  if (!ruleRows.length || ruleRows.some((row) => !row.company?._id || (!row.sbClass?._id && !row.companyWide))) {
    throw fail(409, `Allocation rules for ${mainLocation} have targets that need to be selected before posting.`);
  }
  const percentTotal = ruleRows.reduce((sum, row) => sum + percentageBasisPoints(row.percentage), 0);
  if (percentTotal !== 10000) throw fail(409, 'Allocation rules must total 100% before this expense can be posted.');
  for (const row of ruleRows) {
    if (!row.company.isActive) throw fail(409, `The allocated company ${row.company.name || ''} is no longer active. Update the rules first.`);
    if (row.sbClass && (!row.sbClass.isActive || String(row.sbClass.company) !== String(row.company._id))) {
      throw fail(409, `The sub-company ${row.sbClass.name || ''} is no longer active or no longer belongs to its company. Update the rules first.`);
    }
  }

  const sourceCents = centsFromAmount(amount);
  const splitRows = splitAmount(sourceCents, ruleRows);
  const Model = type === 'accrual' ? AccrualEntry : ActualEntry;
  const allocation = await CommonExpenseAllocation.create({
    mainLocation,
    financialYear,
    month,
    type,
    accountCategory: category._id,
    totalAmount: mongoose.Types.Decimal128.fromString(amount),
    remarks,
    rows: splitRows.map(({ ruleRow, amount: rowAmount }) => ({
      company: ruleRow.company._id,
      sbClass: ruleRow.sbClass?._id || null,
      percentage: ruleRow.percentage,
      amount: mongoose.Types.Decimal128.fromString(rowAmount)
    }))
  });
  const entryRows = splitRows.map(({ ruleRow, amount: rowAmount }, index) => ({
    company: ruleRow.company._id,
    sbClass: ruleRow.sbClass?._id || null,
    accountCategory: category._id,
    accountCode: category.code,
    accountDescription: category.name,
    lineKey: `common-expense:${allocation._id}:${index + 1}`,
    financialYear,
    month,
    amount: mongoose.Types.Decimal128.fromString(rowAmount),
    remarks: [remarks, `${mainLocation} common expense - ${ruleRow.sbClass?.name || 'Company-wide (no sub-company)'} - ${formatPercentage(ruleRow.percentage)}%`].filter(Boolean).join(' | ').slice(0, 500),
    status: 'posted',
    commonExpenseAllocation: allocation._id
  }));
  try {
    await Model.insertMany(entryRows, { ordered: true });
  } catch (error) {
    await Promise.all([
      AccrualEntry.deleteMany({ commonExpenseAllocation: allocation._id }),
      ActualEntry.deleteMany({ commonExpenseAllocation: allocation._id }),
      CommonExpenseAllocation.deleteOne({ _id: allocation._id })
    ]);
    throw error;
  }
  const populated = await CommonExpenseAllocation.findById(allocation._id).populate('accountCategory rows.company rows.sbClass');
  return ok(res.status(201), populated);
}));

router.put('/allocations/:id', asyncRoute(async (req, res) => {
  const allocation = await CommonExpenseAllocation.findById(req.params.id);
  if (!allocation) throw fail(404, 'Common expense allocation not found.');
  if (await FinancialPeriod.exists({ financialYear: allocation.financialYear, month: allocation.month, isClosed: true })) {
    throw fail(409, 'This financial period is closed. Reopen it before updating the allocation.');
  }
  const amount = String(req.body.amount ?? '').trim();
  if (!amountPattern.test(amount)) throw fail(400, 'Amount must have up to two decimal places.');
  if (req.body.expectedUpdatedAt && new Date(req.body.expectedUpdatedAt).getTime() !== new Date(allocation.updatedAt).getTime()) {
    throw fail(409, 'This allocation changed after it was loaded. Refresh the list and try again.');
  }
  const percentageTotal = allocation.rows.reduce((sum, row) => sum + percentageBasisPoints(row.percentage), 0);
  if (!allocation.rows.length || percentageTotal !== 10000) throw fail(409, 'This allocation does not have a valid percentage snapshot and cannot be updated.');

  const splitRows = splitAmount(centsFromAmount(amount), allocation.rows);
  const Model = allocation.type === 'accrual' ? AccrualEntry : ActualEntry;
  const oldAmounts = allocation.rows.map((row) => row.amount.toString());
  let updatedEntryCount = 0;
  try {
    for (const [index, { amount: rowAmount }] of splitRows.entries()) {
      const result = await Model.updateOne(
        { commonExpenseAllocation: allocation._id, lineKey: `common-expense:${allocation._id}:${index + 1}` },
        { $set: { amount: mongoose.Types.Decimal128.fromString(rowAmount) } }
      );
      if (result.matchedCount !== 1) throw fail(409, 'An allocated P&L entry is missing. The allocation was not updated.');
      updatedEntryCount += 1;
    }

    allocation.totalAmount = mongoose.Types.Decimal128.fromString(amount);
    allocation.rows.forEach((row, index) => { row.amount = mongoose.Types.Decimal128.fromString(splitRows[index].amount); });
    await allocation.save();
  } catch (error) {
    await Promise.all(Array.from({ length: updatedEntryCount }, (_, index) => Model.updateOne(
      { commonExpenseAllocation: allocation._id, lineKey: `common-expense:${allocation._id}:${index + 1}` },
      { $set: { amount: mongoose.Types.Decimal128.fromString(oldAmounts[index]) } }
    )));
    throw error;
  }

  const populated = await CommonExpenseAllocation.findById(allocation._id).populate('accountCategory rows.company rows.sbClass');
  return ok(res, populated);
}));

router.delete('/allocations/:id', asyncRoute(async (req, res) => {
  const allocation = await CommonExpenseAllocation.findById(req.params.id);
  if (!allocation) throw fail(404, 'Common expense allocation not found.');
  if (await FinancialPeriod.exists({ financialYear: allocation.financialYear, month: allocation.month, isClosed: true })) {
    throw fail(409, 'This financial period is closed. Reopen it before removing the allocation.');
  }
  await Promise.all([
    AccrualEntry.deleteMany({ commonExpenseAllocation: allocation._id }),
    ActualEntry.deleteMany({ commonExpenseAllocation: allocation._id }),
    CommonExpenseAllocation.deleteOne({ _id: allocation._id })
  ]);
  return ok(res, { id: req.params.id, deleted: true });
}));

function normalizeLocation(value) {
  const mainLocation = String(value || '').trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9 _/-]{0,59}$/.test(mainLocation)) throw fail(400, 'Enter a valid main location.');
  return mainLocation;
}

function normalizeCategoryName(value) {
  return String(value ?? '').replace(/[^A-Za-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ').toLowerCase();
}

function validateRuleRows(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 100) throw fail(400, 'Provide between 1 and 100 allocation rows.');
  return value.map((row) => {
    const company = String(row.company || '');
    const sbClass = String(row.sbClass || '');
    const companyWide = row.companyWide === true;
    const percentage = Number(row.percentage);
    if (!mongoose.isValidObjectId(company)) throw fail(400, 'Choose an allocated company for every row.');
    if (!sbClass && !companyWide) throw fail(400, 'Choose a sub-company or mark this allocation as company-wide.');
    if (sbClass && !mongoose.isValidObjectId(sbClass)) throw fail(400, 'Choose a valid sub-company.');
    if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100 || Math.abs(percentage * 100 - Math.round(percentage * 100)) > 1e-7) {
      throw fail(400, 'Percentages must be between 0 and 100 with at most two decimal places.');
    }
    return { company: new mongoose.Types.ObjectId(company), sbClass: sbClass ? new mongoose.Types.ObjectId(sbClass) : null, companyWide: !sbClass, percentage };
  });
}

function percentageBasisPoints(value) { return Math.round(Number(value) * 100); }
function formatPercentage(value) { return Number(value).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1'); }
function centsFromAmount(value) {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
  const magnitude = BigInt(match[2]) * 100n + BigInt(((match[3] || '') + '00').slice(0, 2));
  return match[1] ? -magnitude : magnitude;
}
function amountFromCents(value) {
  const sign = value < 0n ? '-' : '';
  const magnitude = value < 0n ? -value : value;
  return `${sign}${magnitude / 100n}.${String(magnitude % 100n).padStart(2, '0')}`;
}
function splitAmount(totalCents, rows) {
  const sign = totalCents < 0n ? -1n : 1n;
  const magnitude = totalCents < 0n ? -totalCents : totalCents;
  const shares = rows.map((ruleRow, index) => {
    const numerator = magnitude * BigInt(percentageBasisPoints(ruleRow.percentage));
    return { ruleRow, index, cents: numerator / 10000n, remainder: numerator % 10000n };
  });
  const allocated = shares.reduce((sum, row) => sum + row.cents, 0n);
  let remainderCents = magnitude - allocated;
  const order = [...shares].sort((left, right) => left.remainder === right.remainder ? left.index - right.index : left.remainder > right.remainder ? -1 : 1);
  for (let index = 0; remainderCents > 0n; index += 1, remainderCents -= 1n) order[index].cents += 1n;
  return shares.map((row) => ({ ruleRow: row.ruleRow, amount: amountFromCents(row.cents * sign) }));
}

export default router;
