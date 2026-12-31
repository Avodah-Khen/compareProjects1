// models/HomePicks.js
import mongoose from 'mongoose';
import { HOME_SECTIONS } from '../constants/homeSections.js';

// What an admin chose for one Home row in one place. No area: the whole city.
const homePicksSchema = new mongoose.Schema(
  {
    section: { type: String, enum: Object.keys(HOME_SECTIONS), required: true },
    city: { type: String, required: true },
    area: { type: String, default: '' },
    // Lower case, one name per city (Bangalore = Bengaluru): what visitors are matched on
    cityKey: { type: String, required: true },
    areaKey: { type: String, default: '' },
    // In the order they show
    picks: [
      {
        _id: false,
        properties: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Property' }],
        startsAt: { type: Date, default: null },
        endsAt: { type: Date, default: null },
      },
    ],
    // Goes up on every save, so two admins can't overwrite each other
    version: { type: Number, default: 0 },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

homePicksSchema.index({ cityKey: 1, section: 1, areaKey: 1 }, { unique: true });

export default mongoose.model('HomePicks', homePicksSchema);
