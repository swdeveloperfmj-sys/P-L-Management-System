import mongoose from 'mongoose';

const rowSchema = new mongoose.Schema({
  employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
  employeeName: { type: String, trim: true, maxlength: 180, default: '' },
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  sbClass: { type: mongoose.Schema.Types.ObjectId, ref: 'SBClass', default: null },
  amount: { type: mongoose.Schema.Types.Decimal128, required: true }
}, { _id: false });

const schema = new mongoose.Schema({
  financialYear: { type: String, required: true, trim: true },
  month: { type: Number, required: true, min: 1, max: 12 },
  type: { type: String, required: true, enum: ['accrual', 'actual'] },
  totalAmount: { type: mongoose.Schema.Types.Decimal128, required: true },
  sourceFileName: { type: String, trim: true, maxlength: 180 },
  rows: { type: [rowSchema], required: true }
}, { timestamps: true, toJSON: { transform(_doc, ret) {
  if (ret.totalAmount != null) ret.totalAmount = ret.totalAmount.toString();
  for (const row of ret.rows || []) if (row.amount != null) row.amount = row.amount.toString();
  return ret;
} } });

schema.index({ financialYear: 1, month: 1, type: 1 }, { unique: true });
export default mongoose.model('SalaryBatch', schema);
