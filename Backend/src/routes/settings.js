import express from 'express';
import Setting from '../models/Setting.js';
import FinancialPeriod from '../models/FinancialPeriod.js';
import AccrualEntry from '../models/AccrualEntry.js';
import ActualEntry from '../models/ActualEntry.js';
import { crudRouter } from './crud.js';
import { asyncRoute, fail, ok } from '../utils/api.js';

const router = express.Router();
router.get('/', asyncRoute(async (_req, res) => ok(res, await Setting.find().sort('key').lean())));
router.put('/:key', asyncRoute(async (req, res) => {
  const setting = await Setting.findOneAndUpdate({ key: req.params.key }, { key: req.params.key, value: req.body.value, description: req.body.description }, { upsert: true, new: true, runValidators: true });
  return ok(res, setting);
}));
export const periodRouter = crudRouter(FinancialPeriod, { sort: '-financialYear month', beforeDelete: async (period) => {
  const exists = await Promise.all([
    AccrualEntry.exists({ financialYear: period.financialYear, month: period.month }),
    ActualEntry.exists({ financialYear: period.financialYear, month: period.month })
  ]);
  if (exists.some(Boolean)) throw fail(409, 'This financial period contains records and cannot be deleted.');
} });
export default router;
