import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import Company from './models/Company.js';
import SBClass from './models/SBClass.js';
import Account from './models/Account.js';
import AccountCategory from './models/AccountCategory.js';
import CommonExpenseAllocation from './models/CommonExpenseAllocation.js';
import CommonExpenseRule from './models/CommonExpenseRule.js';
import Employee from './models/Employee.js';
import AccrualEntry from './models/AccrualEntry.js';
import ActualEntry from './models/ActualEntry.js';
import { crudRouter } from './routes/crud.js';
import companiesRouter from './routes/companies.js';
import { accrualEntryRouter, actualEntryRouter } from './routes/entries.js';
import financialRouter, { dashboardRouter, reportsRouter } from './routes/financial.js';
import settingsRouter, { periodRouter } from './routes/settings.js';
import importsRouter from './routes/imports.js';
import exportsRouter from './routes/exports.js';
import commonExpensesRouter from './routes/commonExpenses.js';
import employeesRouter from './routes/employees.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { optionalUserContext } from './middleware/auth.js';
import { ok } from './utils/api.js';

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));
app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'P&L API is running successfully'
  });
});
app.use('/api', optionalUserContext);
app.get('/api/health', (_req, res) => ok(res, { status: 'ok', database: 'connected' }));
app.use('/api/companies', companiesRouter);
app.use('/api/sb-classes', crudRouter(SBClass, { populate: 'company', searchFields: ['code', 'name'], filterFields: ['company'], sort: 'name', beforeDelete: async (sbClass) => {
  const exists = await Promise.all([
    AccrualEntry.exists({ sbClass: sbClass._id }),
    ActualEntry.exists({ sbClass: sbClass._id }),
    CommonExpenseRule.exists({ 'rows.sbClass': sbClass._id }),
    CommonExpenseAllocation.exists({ 'rows.sbClass': sbClass._id }),
    Employee.exists({ sbClass: sbClass._id })
  ]);
  if (exists.some(Boolean)) { const error = new Error('This sub-company is referenced by financial records or allocation rules. Deactivate it instead.'); error.status = 409; throw error; }
} }));
app.use('/api/account-categories', crudRouter(AccountCategory, { populate: 'parent', searchFields: ['code', 'name'], sort: 'sortOrder name', beforeDelete: async (category) => {
  const exists = await Promise.all([Account.exists({ category: category._id }), AccountCategory.exists({ parent: category._id }), AccrualEntry.exists({ accountCategory: category._id }), ActualEntry.exists({ accountCategory: category._id }), CommonExpenseAllocation.exists({ accountCategory: category._id })]);
  if (exists.some(Boolean)) { const error = new Error('This category is referenced by accounts, subcategories or financial records. Deactivate it instead.'); error.status = 409; throw error; }
} }));
app.use('/api/accounts', crudRouter(Account, { populate: 'category company', searchFields: ['code', 'description'], filterFields: ['company', 'category'], sort: 'code description', beforeDelete: async (account) => {
  const exists = await Promise.all([AccrualEntry.exists({ account: account._id }), ActualEntry.exists({ account: account._id })]);
  if (exists.some(Boolean)) { const error = new Error('This account is referenced by financial records. Deactivate it instead.'); error.status = 409; throw error; }
} }));
app.use('/api/accruals', accrualEntryRouter);
app.use('/api/actuals', actualEntryRouter);
app.use('/api/financial-periods', periodRouter);
app.use('/api/pnl', financialRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/import', importsRouter);
app.use('/api/export', exportsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/common-expenses', commonExpensesRouter);
app.use('/api/employees', employeesRouter);
app.use(notFound);
app.use(errorHandler);

export default app;
