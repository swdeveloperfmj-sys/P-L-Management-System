import mongoose from 'mongoose';

const companySchema = new mongoose.Schema({
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
  name: { type: String, required: true, trim: true, maxlength: 180 },
  legalName: { type: String, trim: true, maxlength: 180 },
  email: { type: String, trim: true, lowercase: true },
  phone: { type: String, trim: true },
  address: { type: String, trim: true },
  currency: { type: String, default: 'LKR', uppercase: true, minlength: 3, maxlength: 3 },
  isActive: { type: Boolean, default: true }
}, { timestamps: true, toJSON: { virtuals: true } });
companySchema.index({ code: 1 }, { unique: true });
companySchema.index({ name: 'text', code: 'text' });
export default mongoose.model('Company', companySchema);
