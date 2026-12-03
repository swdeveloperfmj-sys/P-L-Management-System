import express from 'express';
import AccrualEntry from '../models/AccrualEntry.js';
import ActualEntry from '../models/ActualEntry.js';
import Company from '../models/Company.js';
import SBClass from '../models/SBClass.js';
import AccountCategory from '../models/AccountCategory.js';
import FinancialPeriod from '../models/FinancialPeriod.js';
import mongoose from 'mongoose';
import { asyncRoute, fail, ok } from '../utils/api.js';
import { buildPnlRows } from '../utils/pnl-template.js';
import { financialMonthMatch, financialPeriodMatch, financialYearMatch } from '../utils/financial-year.js';

const router = express.Router();
const dashboardRouter = express.Router();
const reportsRouter = express.Router();
const GROUPS = ['revenue', 'cost_of_sales', 'operating_expense', 'other_income', 'other_expense'];
const zero = () => Object.fromEntries(GROUPS.map((key) => [key, '0.00']));
const money = (v) => {
  const raw = v == null ? '0' : String(v);
  const [whole = '0', fraction = ''] = raw.split('.');
  const sign = whole.startsWith('-') ? '-' : '';
  return `${sign}${(whole.replace('-', '') || '0')}.${(fraction + '00').slice(0, 2)}`;
};

async function totals(Model, match) {
  const rows = await Model.aggregate([
    { $match: { ...match, status: 'posted' } },
    { $lookup: { from: 'accountcategories', localField: 'accountCategory', foreignField: '_id', as: 'category' } },
    { $unwind: '$category' },
    { $group: { _id: { group: '$category.statementGroup', category: '$category.name', categoryCode: '$category.code', categoryId: '$category._id', sortOrder: '$category.sortOrder' }, amount: { $sum: '$amount' } } },
    { $sort: { '_id.sortOrder': 1, '_id.category': 1 } }
  ]);
  const result = { totals: zero(), categories: [] };
  for (const row of rows) {
    const amount = row.amount?.toString?.() || '0';
    result.totals[row._id.group] = decimalAdd(result.totals[row._id.group], amount);
    result.categories.push({ id: row._id.categoryId, code: row._id.categoryCode, name: row._id.category, group: row._id.group, amount: money(amount) });
  }
  return result;
}

function decimalAdd(a, b) {
  const cents = (x) => { const [whole, frac = ''] = String(x).split('.'); const sign = whole.startsWith('-') ? -1n : 1n; return BigInt(whole || 0) * 100n + sign * BigInt((frac + '00').slice(0, 2)); };
  const value = cents(a) + cents(b); const sign = value < 0n ? '-' : ''; const n = value < 0n ? -value : value;
  return `${sign}${n / 100n}.${String(n % 100n).padStart(2, '0')}`;
}
function sum(values) { return values.reduce(decimalAdd, '0.00'); }
export function calculate(t) {
  const grossProfit = decimalAdd(t.revenue, negate(t.cost_of_sales));
  const operatingProfit = decimalAdd(grossProfit, negate(t.operating_expense));
  const netProfit = sum([t.revenue, negate(t.cost_of_sales), negate(t.operating_expense), t.other_income, negate(t.other_expense)]);
  return { ...t, totalRevenue: t.revenue, totalCostOfSales: t.cost_of_sales, totalOperatingExpenses: t.operating_expense, totalOtherIncome: t.other_income, totalOtherExpenses: t.other_expense, totalExpenses: sum([t.cost_of_sales, t.operating_expense, t.other_expense]), grossProfit, operatingProfit, netProfit };
}
function negate(value) { return value.startsWith('-') ? value.slice(1) : `-${value}`; }
async function matchFrom(query) {
  const match = {};
  for (const field of ['company', 'sbClass']) if (query[field]) {
    if (field === 'sbClass' && query[field] === 'none') match.sbClass = null;
    else {
      if (!mongoose.isValidObjectId(query[field])) throw fail(400, `Invalid ${field} filter.`);
      match[field] = new mongoose.Types.ObjectId(query[field]);
    }
  }
  const periodMatch = financialPeriodMatch(query);
  if (periodMatch) Object.assign(match, periodMatch);
  else Object.assign(match, financialYearMatch(query) || {}, financialMonthMatch(query) || {});
  if (!match.company) {
    const consolidationIds = await Company.find({ name: { $regex: /^\s*(?:COSOLIDATE|CONSOLIDATE)\s*$/i } }).distinct('_id');
    if (consolidationIds.length) match.company = { $nin: consolidationIds };
  }
  return match;
}

const pnlHandler = asyncRoute(async (req, res) => {
  const mode = req.query.mode || 'both';
  if (!['accrual', 'actual', 'both'].includes(mode)) throw fail(400, 'Mode must be Predicted, Actual or Both.');
  const match = await matchFrom(req.query);
  const [acc, act] = await Promise.all([mode !== 'actual' ? totals(AccrualEntry, match) : null, mode !== 'accrual' ? totals(ActualEntry, match) : null]);
  const normalize = (result) => result && ({ ...result, calculated: calculate(result.totals), pnlRows: buildPnlRows(result.categories, result.totals) });
  return ok(res, { filters: match, accrual: normalize(acc), actual: normalize(act) });
});
router.get('/', pnlHandler);
router.get('/pnl', pnlHandler);

const pnlEntryHandler = asyncRoute(async (req, res) => {
  const { company, financialYear, month } = req.body;
  const requestedSBClass = req.body.sbClass && req.body.sbClass !== 'none' ? String(req.body.sbClass) : null;
  if (!mongoose.isValidObjectId(company)) throw fail(400, 'Choose a valid company.');
  if (requestedSBClass && !mongoose.isValidObjectId(requestedSBClass)) throw fail(400, 'Choose a valid sub-company.');
  if (!/^(?:\d{4}|\d{4}[-/]\d{2,4})$/.test(String(financialYear || ''))) throw fail(400, 'Financial year format must be YYYY or YYYY-YY.');
  if (!Number.isInteger(Number(month)) || Number(month) < 1 || Number(month) > 12) throw fail(400, 'Month must be between 1 and 12.');
  const companyRecord = await Company.findById(company).select('isActive');
  if (!companyRecord) throw fail(400, 'Selected company does not exist.');
  if (!companyRecord.isActive) throw fail(400, 'Activate the selected company before entering records.');
  const sbClassRecord = requestedSBClass
    ? await SBClass.findOne({ _id: requestedSBClass, company: companyRecord._id, isActive: true }).select('_id')
    : null;
  if (requestedSBClass && !sbClassRecord) throw fail(400, 'Selected sub-company must be active and belong to the selected company.');
  if (await FinancialPeriod.exists({ financialYear, month: Number(month), isClosed: true })) throw fail(409, 'This financial period is closed. Reopen it before changing entries.');

  const batches = ['accrual', 'actual'].map((type) => {
    const rows = req.body[type];
    if (!Array.isArray(rows) || rows.length > 500) throw fail(400, `Provide up to 500 ${type} P&L lines.`);
    const seen = new Set();
    return { type, Model: type === 'accrual' ? AccrualEntry : ActualEntry, rows: rows.map((row) => {
      const categoryId = String(row.accountCategory || '');
      if (!mongoose.isValidObjectId(categoryId)) throw fail(400, 'Every P&L line must have a valid account category.');
      if (seen.has(categoryId)) throw fail(400, 'Each account category can appear only once per entry type.');
      seen.add(categoryId);
      const amount = row.amount == null || String(row.amount).trim() === '' ? '0' : String(row.amount).trim();
      if (!/^-?\d{1,14}(?:\.\d{1,2})?$/.test(amount)) throw fail(400, 'Amounts must have up to two decimal places.');
      return { categoryId: new mongoose.Types.ObjectId(categoryId), amount };
    }) };
  });
  const categoryIds = [...new Set(batches.flatMap((batch) => batch.rows.map((row) => row.categoryId.toString())))].map((id) => new mongoose.Types.ObjectId(id));
  const categories = await AccountCategory.find({ _id: { $in: categoryIds }, isActive: true }).select('name');
  if (categories.length !== categoryIds.length) throw fail(400, 'One or more P&L account categories are missing or inactive.');

  const centsOf = (value) => {
    const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(value));
    const magnitude = BigInt(match[2]) * 100n + BigInt(((match[3] || '') + '00').slice(0, 2));
    return match[1] ? -magnitude : magnitude;
  };
  const moneyOf = (cents) => {
    const sign = cents < 0n ? '-' : '';
    const value = cents < 0n ? -cents : cents;
    return `${sign}${value / 100n}.${String(value % 100n).padStart(2, '0')}`;
  };
  const period = { company: companyRecord._id, sbClass: sbClassRecord?._id || null, financialYear, month: Number(month) };
  for (const { Model, rows } of batches) {
    if (!rows.length) continue;
    const ids = rows.map((row) => row.categoryId);
    const existing = await Model.find({ ...period, accountCategory: { $in: ids } }).select('+lineKey accountCategory amount sbClass').lean();
    const byCategory = new Map();
    for (const entry of existing) {
      const key = entry.accountCategory.toString();
      byCategory.set(key, [...(byCategory.get(key) || []), entry]);
    }
    const operations = [];
    for (const row of rows) {
      const categoryId = row.categoryId.toString();
      const lineKey = `pnl:${categoryId}`;
      const related = byCategory.get(categoryId) || [];
      const statementLine = related.find((entry) => entry.lineKey === lineKey && !entry.sbClass);
      const otherTotal = related.filter((entry) => entry.status === 'posted' && entry._id.toString() !== statementLine?._id.toString()).reduce((sum, entry) => sum + centsOf(entry.amount), 0n);
      const adjustment = centsOf(row.amount) - otherTotal;
      if (statementLine) {
        operations.push({ updateOne: { filter: { _id: statementLine._id }, update: { $set: { amount: mongoose.Types.Decimal128.fromString(moneyOf(adjustment)), status: 'posted' } } } });
      } else if (adjustment !== 0n) {
        operations.push({ updateOne: {
          filter: { ...period, sbClass: null, lineKey },
          update: {
            $set: { accountCategory: row.categoryId, accountDescription: 'P&L Statement entry', amount: mongoose.Types.Decimal128.fromString(moneyOf(adjustment)), status: 'posted', remarks: 'Entered on P&L Statement' },
            $setOnInsert: { ...period, sbClass: null, lineKey }
          },
          upsert: true
        } });
      }
    }
    if (operations.length) await Model.bulkWrite(operations, { ordered: true });
  }
  return ok(res, { saved: true, company: companyRecord._id, sbClass: sbClassRecord?._id || null, financialYear, month: Number(month) });
});
router.post('/entries', pnlEntryHandler);

const dashboardHandler = asyncRoute(async (req, res) => {
  const match = await matchFrom(req.query);
  const mode = req.query.type === 'actual' ? 'actual' : 'accrual';
  const Model = mode === 'actual' ? ActualEntry : AccrualEntry;
  const [acc, act, chartRows] = await Promise.all([
    totals(AccrualEntry, match), totals(ActualEntry, match),
    Model.aggregate([
      { $match: { ...match, status: 'posted' } },
      { $lookup: { from: 'accountcategories', localField: 'accountCategory', foreignField: '_id', as: 'category' } },
      { $unwind: '$category' },
      { $group: { _id: { month: '$month', group: '$category.statementGroup' }, amount: { $sum: '$amount' } } }
    ])
  ]);
  const charts = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, revenue: '0.00', expenses: '0.00', profit: '0.00' }));
  for (const row of chartRows) {
    const chart = charts[row._id.month - 1]; if (!chart) continue;
    const amount = row.amount.toString();
    if (row._id.group === 'revenue' || row._id.group === 'other_income') chart.revenue = decimalAdd(chart.revenue, amount);
    else chart.expenses = decimalAdd(chart.expenses, amount);
  }
  for (const chart of charts) chart.profit = decimalAdd(chart.revenue, negate(chart.expenses));
  return ok(res, {
    selectedType: mode,
    counts: { companies: await Company.countDocuments({ name: { $not: /^\s*(?:COSOLIDATE|CONSOLIDATE)\s*$/i } }), sbClasses: await SBClass.countDocuments() },
    totals: { accrual: calculate(acc.totals), actual: calculate(act.totals) },
    charts
  });
});
dashboardRouter.get('/', dashboardHandler);
dashboardRouter.get('/dashboard', dashboardHandler);

const reportsHandler = asyncRoute(async (req, res) => {
  const match = await matchFrom(req.query);
  const [accrual, actual] = await Promise.all([totals(AccrualEntry, match), totals(ActualEntry, match)]);
  const normalize = (result) => ({ ...result, calculated: calculate(result.totals), pnlRows: buildPnlRows(result.categories, result.totals) });
  return ok(res, { accrual: normalize(accrual), actual: normalize(actual) });
});

function shiftFinancialYear(financialYear, offset) {
  const range = /^(\d{4})([-/])(\d{2,4})$/.exec(financialYear);
  if (!range) return String(Number(financialYear) + offset).padStart(4, '0');
  const start = String(Number(range[1]) + offset).padStart(4, '0');
  const end = range[3].length === 2
    ? String((Number(range[3]) + offset + 100) % 100).padStart(2, '0')
    : String(Number(range[3]) + offset).padStart(4, '0');
  return `${start}${range[2]}${end}`;
}

export async function getComparisonReport(query) {
  const view = String(query.view || '');
  if (!['mom', 'yoy', 'accumulated', 'variation'].includes(view)) throw fail(400, 'Choose a valid comparison report.');

  const hasAccumulatedRange = view === 'accumulated' && Boolean(query.periodFromYear || query.periodFromMonth || query.periodToYear || query.periodToMonth);
  if (hasAccumulatedRange && !financialPeriodMatch(query)) throw fail(400, 'Choose a From date and To date for the accumulated report.');
  const financialYear = String(query.financialYear || '');
  if (!hasAccumulatedRange && !/^(?:\d{4}|\d{4}[-/]\d{2,4})$/.test(financialYear)) throw fail(400, 'Choose a valid financial year.');
  const month = Number(query.month);
  if (!hasAccumulatedRange && (!Number.isInteger(month) || month < 1 || month > 12)) throw fail(400, 'Choose a month from January to December.');

  const annualComparison = view === 'yoy' && String(query.annual || '').toLowerCase() === 'true';
  const comparisonFinancialYear = String(query.comparisonFinancialYear || '');
  const comparisonMonthValue = String(query.comparisonMonth || '');
  if (annualComparison && !comparisonFinancialYear) throw fail(400, 'Choose both years for the comparison.');
  if (!annualComparison && Boolean(comparisonFinancialYear) !== Boolean(comparisonMonthValue)) throw fail(400, 'Choose both months for the comparison.');
  let selectedComparisonPeriod = null;
  if (annualComparison) {
    if (!/^(?:\d{4}|\d{4}[-/]\d{2,4})$/.test(comparisonFinancialYear)) throw fail(400, 'Choose a valid comparison financial year.');
    selectedComparisonPeriod = { financialYear: comparisonFinancialYear, month: 12, accumulated: true, annual: true };
  } else if (comparisonFinancialYear && comparisonMonthValue) {
    if (!/^(?:\d{4}|\d{4}[-/]\d{2,4})$/.test(comparisonFinancialYear)) throw fail(400, 'Choose a valid comparison financial year.');
    const comparisonMonth = Number(comparisonMonthValue);
    if (!Number.isInteger(comparisonMonth) || comparisonMonth < 1 || comparisonMonth > 12) throw fail(400, 'Choose a comparison month from January to December.');
    selectedComparisonPeriod = { financialYear: comparisonFinancialYear, month: comparisonMonth, accumulated: false };
  }

  const periodMatch = (period, accumulated = false) => matchFrom({
    company: query.company,
    sbClass: query.sbClass,
    financialYear: period.financialYear,
    ...(accumulated ? { monthTo: String(period.month) } : { month: String(period.month) })
  });
  const rangePart = (year, periodMonth) => year && periodMonth ? { financialYear: year, month: Number(periodMonth) } : null;
  const currentPeriod = hasAccumulatedRange
    ? { accumulated: true, range: {
      from: rangePart(query.periodFromYear, query.periodFromMonth),
      to: rangePart(query.periodToYear, query.periodToMonth)
    } }
    : { financialYear, month: annualComparison ? 12 : month, accumulated: view === 'accumulated' || annualComparison, annual: annualComparison };
  let comparisonPeriod = null;
  if (view === 'mom') {
    comparisonPeriod = selectedComparisonPeriod || (month === 1
      ? { financialYear: shiftFinancialYear(financialYear, -1), month: 12, accumulated: false }
      : { financialYear, month: month - 1, accumulated: false });
  } else if (view === 'yoy') {
    comparisonPeriod = selectedComparisonPeriod || { financialYear: shiftFinancialYear(financialYear, -1), month, accumulated: false };
  } else if (view === 'accumulated') {
    comparisonPeriod = hasAccumulatedRange
      ? { accumulated: true, range: {
        from: currentPeriod.range.from && { ...currentPeriod.range.from, financialYear: shiftFinancialYear(currentPeriod.range.from.financialYear, -1) },
        to: currentPeriod.range.to && { ...currentPeriod.range.to, financialYear: shiftFinancialYear(currentPeriod.range.to.financialYear, -1) }
      } }
      : { financialYear: shiftFinancialYear(financialYear, -1), month, accumulated: view === 'accumulated' };
  }

  const matchRange = (range) => matchFrom({
    company: query.company,
    sbClass: query.sbClass,
    ...(range.from ? { periodFromYear: range.from.financialYear, periodFromMonth: String(range.from.month) } : {}),
    ...(range.to ? { periodToYear: range.to.financialYear, periodToMonth: String(range.to.month) } : {})
  });
  const [currentMatch, comparisonMatch] = await Promise.all([
    hasAccumulatedRange ? matchRange(currentPeriod.range) : periodMatch(currentPeriod, currentPeriod.accumulated),
    comparisonPeriod ? hasAccumulatedRange ? matchRange(comparisonPeriod.range) : periodMatch(comparisonPeriod, comparisonPeriod.accumulated) : Promise.resolve(null)
  ]);
  const resultsFor = async (match) => {
    if (!match) return null;
    const [accrual, actual] = await Promise.all([totals(AccrualEntry, match), totals(ActualEntry, match)]);
    const normalize = (result) => ({ ...result, calculated: calculate(result.totals), pnlRows: buildPnlRows(result.categories, result.totals) });
    return { accrual: normalize(accrual), actual: normalize(actual) };
  };
  const [current, comparison] = await Promise.all([resultsFor(currentMatch), resultsFor(comparisonMatch)]);
  return { view, currentPeriod, comparisonPeriod, current, comparison };
}

reportsRouter.get('/financial-years', asyncRoute(async (_req, res) => {
  const [accrualYears, actualYears, configuredYears] = await Promise.all([
    AccrualEntry.distinct('financialYear', { status: 'posted' }),
    ActualEntry.distinct('financialYear', { status: 'posted' }),
    FinancialPeriod.distinct('financialYear')
  ]);
  const financialYears = [...new Set([...accrualYears, ...actualYears, ...configuredYears].map(String))]
    .sort((left, right) => right.localeCompare(left, undefined, { numeric: true }));
  return ok(res, financialYears);
}));
reportsRouter.get('/comparison', asyncRoute(async (req, res) => ok(res, await getComparisonReport(req.query))));
reportsRouter.get('/', reportsHandler);
reportsRouter.get('/reports', reportsHandler);

router.get('/details', asyncRoute(async (req, res) => {
  const Model = req.query.type === 'actual' ? ActualEntry : AccrualEntry;
  const match = await matchFrom(req.query);
  if (req.query.accountCategory) {
    if (!mongoose.isValidObjectId(req.query.accountCategory)) throw fail(400, 'Invalid account category filter.');
    match.accountCategory = new mongoose.Types.ObjectId(req.query.accountCategory);
  }
  const rows = await Model.find({ ...match, status: 'posted' }).populate('accountCategory').sort('accountCode accountDescription').lean();
  return ok(res, rows.map((row) => ({ ...row, amount: row.amount?.toString?.() || row.amount })));
}));
export default router;
export { dashboardRouter, reportsRouter };
