import mongoose from 'mongoose';
import { employeeAmountFields, employeeQuantityFields } from '../utils/employeeFields.js';

const schema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
  year: { type: Number, required: true, min: 1900, max: 9999 },
  month: { type: Number, required: true, min: 1, max: 12 }
}, { timestamps: true });

for (const { key } of employeeAmountFields) schema.add({ [key]: { type: mongoose.Schema.Types.Decimal128, default: null } });
for (const { key } of employeeQuantityFields) schema.add({ [key]: { type: Number, min: 0, default: null } });

schema.add({ accrual: Object.fromEntries([
  ...employeeAmountFields.map(({ key }) => [key, { type: mongoose.Schema.Types.Decimal128, default: null }]),
  ...employeeQuantityFields.map(({ key }) => [key, { type: Number, min: 0, default: null }])
]) });

schema.index({ employee: 1, year: 1, month: 1 }, { unique: true });
schema.index({ year: 1, month: 1 });

export default mongoose.model('EmployeeSalary', schema);
