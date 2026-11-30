import express from 'express';
import multer from 'multer';
import XLSX from 'xlsx';
import Company from '../models/Company.js';
import SBClass from '../models/SBClass.js';
import Account from '../models/Account.js';
import AccountCategory from '../models/AccountCategory.js';
import AccrualEntry from '../models/AccrualEntry.js';
import ActualEntry from '../models/ActualEntry.js';
import FinancialPeriod from '../models/FinancialPeriod.js';
import { buildLineKey } from '../models/entryFactory.js';
import { asyncRoute, fail, ok } from '../utils/api.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024 } });
const kinds = new Set(['companies', 'sb-classes', 'accounts', 'accruals', 'actuals']);

router.post('/preview', upload.single('file'), asyncRoute(async (req, res) => {
  if (!req.file) throw fail(400, 'Choose an Excel file first.');
  if (!/\.(xlsx|xls)$/i.test(req.file.originalname)) throw fail(400, 'Only .xls and .xlsx files are supported.');
  let workbook;
  try { workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellDates: true, cellFormula: false, cellHTML: false, sheetRows: 502 }); }
  catch { throw fail(400, 'The workbook could not be read. Check that the file is valid and not password-protected.'); }
  const sheetNames = workbook.SheetNames;
  const selected = req.body.sheet || sheetNames[0];
  if (!sheetNames.includes(selected)) throw fail(400, 'Selected worksheet was not found.');
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[selected], { defval: '', raw: false });
  return ok(res, { fileName: req.file.originalname, worksheets: sheetNames, selectedSheet: selected, headers: rows.length ? Object.keys(rows[0]) : [], preview: rows.slice(0, 12), rowCount: rows.length, rows });
}));

router.post('/confirm', asyncRoute(async (req, res) => {
  const { kind, rows } = req.body;
  if (!kinds.has(kind) || !Array.isArray(rows) || !rows.length || rows.length > 500) throw fail(400, 'Choose a supported data type and provide 1–500 mapped rows.');
  try {
    if (kind === 'companies') {
      const docs = rows.map((r) => ({ code: required(r.code, 'Company code').toUpperCase(), name: required(r.name, 'Company name'), legalName: r.legalName || undefined, email: r.email || undefined, phone: r.phone || undefined, currency: r.currency || 'LKR' }));
      await assertUniqueBatch(docs.map((d) => d.code), 'company codes');
      if (await Company.exists({ code: { $in: docs.map((d) => d.code) } })) throw fail(409, 'One or more company codes already exist.');
      return ok(res.status(201), await Company.insertMany(docs, { ordered: false }), { count: docs.length });
    }
    if (kind === 'sb-classes') {
      const docs = await Promise.all(rows.map(async (r) => ({ code: required(r.code, 'SB Class code').toUpperCase(), name: required(r.name, 'SB Class name'), company: await companyByCode(r.companyCode) })));
      await assertUniqueBatch(docs.map((d) => `${d.company}:${d.code}`), 'SB Class company/code pairs');
      if (await SBClass.exists({ $or: docs.map(({ company, code }) => ({ company, code })) })) throw fail(409, 'One or more SB Classes already exist for their company.');
      return ok(res.status(201), await SBClass.insertMany(docs, { ordered: false }), { count: docs.length });
    }
    if (kind === 'accounts') {
      const docs = await Promise.all(rows.map(async (r) => ({ code: r.code ? String(r.code).toUpperCase() : undefined, description: required(r.description, 'Account description'), category: await categoryByCode(r.categoryCode), company: r.companyCode ? await companyByCode(r.companyCode) : null })));
      const keyed = docs.filter((d) => d.code).map((d) => `${d.company || 'global'}:${d.code}`);
      await assertUniqueBatch(keyed, 'account codes');
      if (await Account.exists({ $or: docs.filter((d) => d.code).map(({ company, code }) => ({ company, code })) })) throw fail(409, 'One or more account codes already exist in that company.');
      return ok(res.status(201), await Account.insertMany(docs, { ordered: false }), { count: docs.length });
    }
    const Model = kind === 'accruals' ? AccrualEntry : ActualEntry;
    const docs = await Promise.all(rows.map(async (r) => {
      const doc = { company: await companyByCode(r.companyCode), sbClass: r.sbClassCode ? await sbClassByCode(r.sbClassCode, r.companyCode) : null, accountCategory: await categoryByCode(r.categoryCode), accountCode: r.accountCode || undefined, accountDescription: required(r.accountDescription, 'Account description'), financialYear: required(r.financialYear, 'Financial year'), month: Number(r.month), amount: String(r.amount), remarks: r.remarks || '', status: 'posted' };
      if (!/^(?:\d{4}|\d{4}[-/]\d{2,4})$/.test(doc.financialYear)) throw fail(400, `Invalid financial year: ${doc.financialYear}.`);
      if (r.accountCode) { const account = await Account.findOne({ code: String(r.accountCode).toUpperCase(), $or: [{ company: doc.company }, { company: null }] }); if (account) doc.account = account._id; }
      doc.lineKey = buildLineKey(doc);
      if (!Number.isInteger(doc.month) || doc.month < 1 || doc.month > 12 || !/^-?\d{1,14}(?:\.\d{1,2})?$/.test(doc.amount)) throw fail(400, 'A financial row has an invalid month or amount.');
      return doc;
    }));
    const unique = new Set(docs.map((d) => `${d.company}:${d.sbClass || ''}:${d.financialYear}:${d.month}:${d.lineKey}`));
    if (unique.size !== docs.length) throw fail(409, 'The import contains duplicate account lines.');
    const closed = await FinancialPeriod.findOne({ isClosed: true, $or: docs.map((d) => ({ financialYear: d.financialYear, month: d.month })) });
    if (closed) throw fail(409, 'At least one imported row belongs to a closed financial period.');
    const existing = await Model.exists({ $or: docs.map(({ company, sbClass, financialYear, month, lineKey }) => ({ company, sbClass, financialYear, month, lineKey })) });
    if (existing) throw fail(409, 'One or more account lines already exist. Existing records were not changed.');
    const inserted = await Model.insertMany(docs, { ordered: false });
    return ok(res.status(201), { imported: inserted.length }, { count: inserted.length });
  } catch (error) {
    if (error.code === 11000 || error.writeErrors) throw fail(409, 'Some imported records already exist. Nothing should be re-imported until duplicates are resolved.', { message: error.message });
    throw error;
  }
async function assertUniqueBatch(values, label) { if (new Set(values).size !== values.length) throw fail(409, `The workbook contains duplicate ${label}.`); }
}));

function required(value, label) { if (value === undefined || String(value).trim() === '') throw fail(400, `${label} is required in every imported row.`); return String(value).trim(); }
async function companyByCode(code) { const company = await Company.findOne({ code: required(code, 'Company code').toUpperCase() }); if (!company) throw fail(400, `Company code ${code} was not found.`); return company._id; }
async function categoryByCode(code) { const category = await AccountCategory.findOne({ code: required(code, 'Category code').toUpperCase() }); if (!category) throw fail(400, `Category code ${code} was not found.`); return category._id; }
async function sbClassByCode(code, companyCode) { const company = await companyByCode(companyCode); const sb = await SBClass.findOne({ code: String(code).toUpperCase(), company }); if (!sb) throw fail(400, `SB Class ${code} is not assigned to company ${companyCode}.`); return sb._id; }
export default router;
