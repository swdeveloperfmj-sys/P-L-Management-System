import mongoose from 'mongoose';

const allocationRowSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  sbClass: { type: mongoose.Schema.Types.ObjectId, ref: 'SBClass', default: null },
  companyWide: { type: Boolean, default: false },
  percentage: { type: Number, required: true, min: 0, max: 100, validate: {
    validator: (value) => Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-7,
    message: 'Allocation percentages can have at most two decimal places.'
  } }
}, { _id: false });

const schema = new mongoose.Schema({
  mainLocation: { type: String, required: true, trim: true, uppercase: true, maxlength: 60 },
  rows: { type: [allocationRowSchema], default: [] }
}, { timestamps: true });

schema.index({ mainLocation: 1 }, { unique: true });
export default mongoose.model('CommonExpenseRule', schema);
