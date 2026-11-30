import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 60 },
  name: { type: String, required: true, trim: true, maxlength: 180 },
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  description: { type: String, trim: true },
  isActive: { type: Boolean, default: true }
}, { timestamps: true, toJSON: { virtuals: true } });
schema.index({ company: 1, code: 1 }, { unique: true });
schema.index({ company: 1, name: 1 });
export default mongoose.model('SBClass', schema);
