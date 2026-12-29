// models/SupportMessage.js
import mongoose from 'mongoose';
import { SUPPORT_TOPICS } from '../validators/requestValidators.js';

// A message from the support form in the developer dashboard.
const supportMessageSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    email: { type: String, required: true },
    topic: { type: String, enum: SUPPORT_TOPICS },
    message: { type: String, required: true },
    status: { type: String, enum: ['open', 'resolved'], default: 'open' },
  },
  { timestamps: true }
);

supportMessageSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('SupportMessage', supportMessageSchema);
