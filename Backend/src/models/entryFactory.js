import mongoose from 'mongoose';

export function makeEntryModel(name, collection) {
  const schema = new mongoose.Schema({
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    sbClass: { type: mongoose.Schema.Types.ObjectId, ref: 'SBClass', default: null },
    account: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', default: null },
    accountCategory: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountCategory', required: true },
    commonExpenseAllocation: { type: mongoose.Schema.Types.ObjectId, ref: 'CommonExpenseAllocation', default: null },
    salaryBatch: { type: mongoose.Schema.Types.ObjectId, ref: 'SalaryBatch', default: null },
    accountCode: { type: String, trim: true, uppercase: true, maxlength: 60 },
    accountDescription: { type: String, required: true, trim: true, maxlength: 220 },
    lineKey: { type: String, required: true, select: false },
    financialYear: { type: String, required: true, trim: true, match: /^(?:\d{4}|\d{4}[-/]\d{2,4})$/ },
    month: { type: Number, required: true, min: 1, max: 12 },
    amount: { type: mongoose.Schema.Types.Decimal128, required: true, validate: {
      validator: (v) => v && /^-?\d{1,14}(?:\.\d{1,2})?$/.test(v.toString()),
      message: 'Amount must be a decimal with at most two fractional digits and 14 integer digits.'
    } },
    remarks: { type: String, trim: true, maxlength: 500 },
    status: { type: String, enum: ['draft', 'posted'], default: 'posted' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
  }, { timestamps: true, collection, toJSON: { transform(_doc, ret) { ret.id = ret._id.toString(); delete ret._id; delete ret.__v; if (ret.amount) ret.amount = ret.amount.toString(); return ret; } } });
  schema.index({ company: 1, sbClass: 1, financialYear: 1, month: 1 });
  schema.index({ company: 1, sbClass: 1, financialYear: 1, month: 1, lineKey: 1 }, { unique: true });
  return mongoose.model(name, schema);
}

export function buildLineKey(row) {
  const accountIdentity = row.account?.toString?.() || row.account || row.accountCode?.trim()?.toUpperCase() || `${row.accountCategory}:${row.accountDescription.trim().toLocaleLowerCase()}`;
  return String(accountIdentity).toLowerCase();
}
