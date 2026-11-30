import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  financialYear: { type: String, required: true, trim: true, match: /^(?:\d{4}|\d{4}[-/]\d{2,4})$/ },
  month: { type: Number, required: true, min: 1, max: 12 },
  startsAt: { type: Date },
  endsAt: { type: Date },
  isClosed: { type: Boolean, default: false }
}, { timestamps: true });
schema.index({ financialYear: 1, month: 1 }, { unique: true });
export default mongoose.model('FinancialPeriod', schema);
