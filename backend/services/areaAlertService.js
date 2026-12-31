// services/areaAlertService.js
//
// Tells customers about new homes in an area they asked about. At most one message
// per alert a day, however many homes are approved.
import AreaAlert from '../models/AreaAlert.js';
import { LISTING_TYPES } from '../constants/listingRules.js';
import { LISTING_STATUS, OWNER_MODEL } from '../constants/roles.js';
import logger from '../utils/logger.js';
import { safeErrorMeta } from '../utils/safeError.js';
import { areaPattern } from './locationSearchService.js';
import { cityKeyOf } from './nearbyAreaService.js';
import { notify } from './notificationService.js';

export const MAX_ALERTS = 20; // per customer
const MAX_MATCHED = 5000;
const QUIET_MS = 20 * 60 * 60 * 1000; // a day, minus some room for "same time tomorrow"

export const alertKey = ({ city, area, rent }) => ({ cityKey: cityKeyOf(city), areaKey: area.toLowerCase(), rent });

// Approved for the first time by this decision: an edited listing isn't new
const isNew = (p) =>
  p.status === LISTING_STATUS.APPROVED && p.firstApprovedAt && Number(p.firstApprovedAt) === Number(p.reviewedAt);
const isRent = (p) => p.listingType === LISTING_TYPES.RENT;

const messageFor = ({ customerId, city, area, rent }, homes) => {
  const place = area || city;
  const link = new URLSearchParams({ city, ...(area && { search: area }), intent: rent ? 'rent' : 'buy' });
  return {
    recipientId: customerId,
    recipientModel: OWNER_MODEL.CUSTOMER,
    type: 'area_alert',
    title: `New ${homes.length === 1 ? 'home' : 'homes'} in ${place}`,
    body: homes.length === 1 ? `"${homes[0].title}" was just added.` : `${homes.length} new homes were just added.`,
    link: `/properties?${link}`,
    propertyIds: homes.map((p) => p._id),
  };
};

/**
 * listings: just reviewed, as stored. Never throws: the approval is already done.
 */
export const alertNewHomes = async (listings) => {
  try {
    const homes = listings.filter(isNew);
    if (!homes.length) return;
    const alerts = await AreaAlert.find({
      cityKey: { $in: [...new Set(homes.map((p) => cityKeyOf(p.city)))] },
      rent: { $in: [...new Set(homes.map(isRent))] },
    }).select('customerId city area rent cityKey areaKey').limit(MAX_MATCHED).lean();

    // One message a person: their most exact area ("Bandra West" before "Mumbai")
    const perPerson = new Map();
    for (const alert of alerts.sort((a, b) => b.areaKey.length - a.areaKey.length)) {
      const person = String(alert.customerId);
      if (perPerson.has(person)) continue;
      const inArea = homes.filter((p) =>
        cityKeyOf(p.city) === alert.cityKey && isRent(p) === alert.rent
        && (!alert.areaKey || areaPattern(alert.areaKey).test(p.locality ?? ''))
        && String(p.userId) !== person); // not their own
      if (inArea.length) perPerson.set(person, { alert, homes: inArea });
    }
    if (!perPerson.size) return;

    // Stamped before sending, so two admins approving at once send one message
    const at = new Date();
    const ids = [...perPerson.values()].map(({ alert }) => alert._id);
    await AreaAlert.updateMany(
      { _id: { $in: ids }, $or: [{ lastSentAt: null }, { lastSentAt: { $lt: new Date(at - QUIET_MS) } }] },
      { $set: { lastSentAt: at } }
    );
    const due = new Set((await AreaAlert.find({ _id: { $in: ids }, lastSentAt: at }).select('_id').lean()).map((a) => String(a._id)));
    const messages = [...perPerson.values()].filter(({ alert }) => due.has(String(alert._id))).map((m) => messageFor(m.alert, m.homes));
    if (messages.length) await notify(messages);
  } catch (err) {
    logger.error('Area alerts failed', safeErrorMeta(err));
  }
};
