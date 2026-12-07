import Company from '../models/Company.js';
import SBClass from '../models/SBClass.js';
import Account from '../models/Account.js';
import AccrualEntry from '../models/AccrualEntry.js';
import ActualEntry from '../models/ActualEntry.js';
import Employee from '../models/Employee.js';
import { crudRouter } from './crud.js';
import { asyncRoute, fail, ok } from '../utils/api.js';
import express from 'express';

const rejectConsolidationName = (body) => {
  if (/^(?:COSOLIDATE|CONSOLIDATE)$/i.test(String(body.name || '').trim())) throw fail(400, 'Consolidate is a reporting page, not a company.');
};
const router = crudRouter(Company, { searchFields: ['code', 'name', 'legalName'], sort: 'name', baseFilter: { name: { $not: /^\s*(?:COSOLIDATE|CONSOLIDATE)\s*$/i } }, beforeCreate: rejectConsolidationName, beforeUpdate: rejectConsolidationName, beforeDelete: async (company) => {
  const dependencies = await Promise.all([SBClass.exists({ company: company._id }), Account.exists({ company: company._id }), AccrualEntry.exists({ company: company._id }), ActualEntry.exists({ company: company._id }), Employee.exists({ company: company._id })]);
  if (dependencies.some(Boolean)) throw fail(409, 'This company is still referenced by sub-companies, employees, accounts or financial records. Deactivate it instead.');
} });
router.get('/:id/sb-classes', asyncRoute(async (req, res) => {
  if (!await Company.exists({ _id: req.params.id })) throw fail(404, 'Company not found.');
  return ok(res, await SBClass.find({ company: req.params.id }).sort('name').lean());
}));
export default router;
