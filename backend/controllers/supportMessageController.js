// controllers/supportMessageController.js
//
// Developers write from their dashboard's Support tab; admins read the messages
// in the Developers tab and answer by email or phone.
import mongoose from 'mongoose';
import asyncHandler from 'express-async-handler';
import SupportMessage from '../models/SupportMessage.js';
import { supportMessageSchema } from '../validators/requestValidators.js';
import logger from '../utils/logger.js';

const LIST_LIMIT = 50;

// POST /api/auth/support-messages
export const createSupportMessage = asyncHandler(async (req, res) => {
  const parsed = supportMessageSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const errors = {};
    for (const { path, message } of parsed.error.issues) errors[path[0] ?? 'body'] ??= message;
    return res.status(400).json({ success: false, message: Object.values(errors)[0], errors });
  }
  await SupportMessage.create({ ...parsed.data, userId: req.user._id });
  res.status(201).json({ success: true });
});

// GET /api/admin/support-messages — open ones, newest first
export const getSupportMessages = asyncHandler(async (req, res) => {
  const open = { status: 'open' };
  const [data, total] = await Promise.all([
    SupportMessage.find(open).select('name email topic message createdAt userId')
      .populate('userId', 'displayName username phone').sort({ createdAt: -1 }).limit(LIST_LIMIT).lean(),
    SupportMessage.countDocuments(open),
  ]);
  res.set('Cache-Control', 'no-store').json({
    success: true,
    data: data.map(({ userId, ...message }) => ({ ...message, developer: userId })),
    total,
  });
});

// PUT /api/admin/support-messages/:id/resolve
export const resolveSupportMessage = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400);
    throw new Error('Invalid message id');
  }
  const found = await SupportMessage.findByIdAndUpdate(req.params.id, { $set: { status: 'resolved' } }).select('_id').lean();
  if (!found) {
    res.status(404);
    throw new Error('Message not found');
  }
  logger.info('Support message resolved', { adminId: String(req.user._id), messageId: req.params.id });
  res.json({ success: true });
});
