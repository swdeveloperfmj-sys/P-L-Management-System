import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  code: { type: String, trim: true, uppercase: true, maxlength: 60 },
  description: { type: String, required: true, trim: true, maxlength: 220 },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountCategory', required: true },
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });
schema.index({ company: 1, code: 1 }, { unique: true, partialFilterExpression: { code: { $type: 'string' } } });
schema.index({ description: 'text', code: 'text' });
export default mongoose.model('Account', schema);
