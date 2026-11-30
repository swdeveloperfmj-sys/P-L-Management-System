import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  statementGroup: { type: String, required: true, enum: ['revenue', 'cost_of_sales', 'operating_expense', 'other_income', 'other_expense'] },
  sortOrder: { type: Number, default: 0 },
  parent: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountCategory', default: null },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });
schema.index({ code: 1 }, { unique: true });
export default mongoose.model('AccountCategory', schema);
