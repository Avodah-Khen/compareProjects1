// models/AreaAlert.js
import mongoose from 'mongoose';

// "Tell me about new homes in Bandra": a customer's own choice. No area: the whole city.
const areaAlertSchema = new mongoose.Schema(
  {
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
    city: { type: String, required: true },
    area: { type: String, default: '' },
    rent: { type: Boolean, default: false }, // homes to rent instead of to buy
    // What new listings are matched on (nearbyAreaService.cityKeyOf, lower case)
    cityKey: { type: String, required: true },
    areaKey: { type: String, default: '' },
    lastSentAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

areaAlertSchema.index({ customerId: 1, cityKey: 1, areaKey: 1, rent: 1 }, { unique: true });
areaAlertSchema.index({ cityKey: 1, rent: 1 });

export default mongoose.model('AreaAlert', areaAlertSchema);
