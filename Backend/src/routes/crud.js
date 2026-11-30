import express from 'express';
import { asyncRoute, fail, ok, pagination } from '../utils/api.js';

export function crudRouter(Model, { populate = '', searchFields = [], filterFields = [], sort = '-updatedAt', beforeCreate, beforeUpdate, beforeDelete, baseFilter = {} } = {}) {
  const router = express.Router();
  router.get('/', asyncRoute(async (req, res) => {
    const { page, limit, skip } = pagination(req.query);
    const where = { ...baseFilter };
    for (const field of filterFields) if (req.query[field] !== undefined) where[field] = req.query[field];
    if (req.query.isActive !== undefined) where.isActive = req.query.isActive === 'true';
    if (req.query.search && searchFields.length) where.$or = searchFields.map((field) => ({ [field]: { $regex: req.query.search, $options: 'i' } }));
    const [rows, total] = await Promise.all([Model.find(where).populate(populate).sort(req.query.sort || sort).skip(skip).limit(limit).lean(), Model.countDocuments(where)]);
    return ok(res, rows, { page, limit, total, pages: Math.ceil(total / limit) });
  }));
  router.get('/:id', asyncRoute(async (req, res) => {
    const row = await Model.findById(req.params.id).populate(populate);
    if (!row) throw fail(404, 'Record not found.');
    return ok(res, row);
  }));
  router.post('/', asyncRoute(async (req, res) => {
    if (beforeCreate) await beforeCreate(req.body);
    const row = await Model.create(req.body);
    return ok(res.status(201), row);
  }));
  router.put('/:id', asyncRoute(async (req, res) => {
    if (beforeUpdate) await beforeUpdate(req.body);
    const row = await Model.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true, context: 'query' }).populate(populate);
    if (!row) throw fail(404, 'Record not found.');
    return ok(res, row);
  }));
  router.delete('/:id', asyncRoute(async (req, res) => {
    const row = await Model.findById(req.params.id);
    if (!row) throw fail(404, 'Record not found.');
    if (beforeDelete) await beforeDelete(row);
    await Model.deleteOne({ _id: row._id });
    return ok(res, { id: req.params.id, deleted: true });
  }));
  return router;
}
