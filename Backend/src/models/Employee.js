import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  employeeNo: { type: String, trim: true, maxlength: 40, default: '' },
  epfNo: { type: String, trim: true, maxlength: 40, default: '' },
  name: { type: String, required: true, trim: true, maxlength: 180 },
  department: { type: String, trim: true, maxlength: 120, default: '' },
  location: { type: String, trim: true, maxlength: 120, default: '' },
  costCentre: { type: String, trim: true, maxlength: 120, default: '' },
  designation: { type: String, trim: true, maxlength: 180, default: '' },
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
  sbClass: { type: mongoose.Schema.Types.ObjectId, ref: 'SBClass', default: null },
  identityKey: { type: String, required: true, select: false },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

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
