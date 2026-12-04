import mongoose from 'mongoose';

const allocationRowSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  sbClass: { type: mongoose.Schema.Types.ObjectId, ref: 'SBClass', default: null },
  percentage: { type: Number, required: true },
  amount: { type: mongoose.Schema.Types.Decimal128, required: true }
}, { _id: false });

const schema = new mongoose.Schema({
  mainLocation: { type: String, required: true, trim: true, uppercase: true },
  financialYear: { type: String, required: true },
  month: { type: Number, required: true, min: 1, max: 12 },
  type: { type: String, required: true, enum: ['accrual', 'actual'] },
  accountCategory: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountCategory', required: true },
  totalAmount: { type: mongoose.Schema.Types.Decimal128, required: true },
  remarks: { type: String, trim: true, maxlength: 500 },
  rows: { type: [allocationRowSchema], required: true }
}, { timestamps: true, toJSON: { transform(_doc, ret) {
  if (ret.totalAmount != null) ret.totalAmount = ret.totalAmount.toString();
  for (const row of ret.rows || []) if (row.amount != null) row.amount = row.amount.toString();
  return ret;
} } });

schema.index({ mainLocation: 1, financialYear: 1, month: 1 });
export default mongoose.model('CommonExpenseAllocation', schema);
