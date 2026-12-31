// routes/areaAlertRoutes.js
//
// /api/customers/area-alerts: "tell me about new homes in Bandra". Mounted in
// customerRoutes.js behind protectCustomer; every query is limited to that customer.
import express from 'express';
import mongoose from 'mongoose';
import AreaAlert from '../models/AreaAlert.js';
import { MAX_ALERTS, alertKey } from '../services/areaAlertService.js';
import { areaAlertSchema } from '../validators/requestValidators.js';

const router = express.Router();
const FIELDS = 'city area rent';

router.get('/', async (req, res) => {
  const alerts = await AreaAlert.find({ customerId: req.customer._id }).select(FIELDS).sort({ createdAt: -1 }).limit(MAX_ALERTS).lean();
  res.json({ alerts });
});

router.post('/', async (req, res) => {
  const parsed = areaAlertSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ message: 'Choose a city or an area' });
  const customerId = req.customer._id;
  const key = { customerId, ...alertKey(parsed.data) };

  if (!(await AreaAlert.exists(key)) && await AreaAlert.countDocuments({ customerId }) >= MAX_ALERTS) {
    return res.status(400).json({ message: `You can have ${MAX_ALERTS} area alerts. Remove one in Settings first.` });
  }
  const { city, area } = parsed.data;
  // Asking twice keeps the one alert
  const alert = await AreaAlert.findOneAndUpdate(key, { $setOnInsert: { city, area } }, { upsert: true, returnDocument: 'after' })
    .select(FIELDS).lean();
  return res.json({ alert });
});

router.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Alert not found' });
  await AreaAlert.deleteOne({ _id: req.params.id, customerId: req.customer._id });
  return res.json({ success: true });
});

export default router;
