import mongoose from 'mongoose';
import { employeeAmountFields, employeeQuantityFields, employeeTextFields } from '../utils/employeeFields.js';

const schema = new mongoose.Schema({
  employeeNo: { type: String, trim: true, maxlength: 40, default: '' },
  epfNo: { type: String, trim: true, maxlength: 40, default: '' },
  name: { type: String, required: true, trim: true, maxlength: 180 },
  department: { type: String, trim: true, maxlength: 120, default: '' },
  location: { type: String, trim: true, maxlength: 120, default: '' },
  costCentre: { type: String, trim: true, maxlength: 120, default: '' },
  designation: { type: String, trim: true, maxlength: 180, default: '' },
  sortOrder: { type: Number, min: 0, default: 0 },
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
  sbClass: { type: mongoose.Schema.Types.ObjectId, ref: 'SBClass', default: null },
  identityKey: { type: String, required: true, select: false },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

for (const { key, maxLength } of employeeTextFields) schema.add({ [key]: { type: String, trim: true, maxlength: maxLength, default: '' } });
for (const { key } of employeeAmountFields) schema.add({ [key]: { type: mongoose.Schema.Types.Decimal128, default: null } });
for (const { key } of employeeQuantityFields) schema.add({ [key]: { type: Number, min: 0, default: null } });

schema.pre('validate', function () {
  this.identityKey = employeeIdentityKey(this);
});

schema.index({ identityKey: 1 }, { unique: true });
schema.index({ name: 1 });
schema.index({ company: 1, sbClass: 1 });

export function employeeIdentityKey(employee) {
  const epfNo = normalize(employee.epfNo);
  if (epfNo) return `epf:${epfNo}`;
  return `row:${normalize(employee.name)}|${normalize(employee.location)}|${normalize(employee.costCentre)}`;
}

function normalize(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
}

export default mongoose.model('Employee', schema);
