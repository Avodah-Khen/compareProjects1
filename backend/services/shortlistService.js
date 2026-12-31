// Saved homes (the heart). A customer's ids are on their account; a visitor who
// isn't logged in keeps theirs in the browser until they log in.
import mongoose from 'mongoose';
import Customer from '../models/Customer.js';
import Property from '../models/Property.js';

// Stops a scripted client from growing a customer document without limit
export const MAX_HEART_PROPERTIES = 200;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50; // don't trust the client's ?heartLimit

// developerName + listedBy: the card says "Contact Builder/Owner/Agent".
const PROPERTY_CARD_FIELDS = 'title price coverImage locality city propertyType bhk developerName listedBy metadata.moderation.verifiedAt';

// Re-orders a $in query's results (Mongo doesn't preserve $in order) to match
// the saved order, dropping any id that no longer resolves to a document.
export function reorderByIds(ids, docs) {
  const byId = new Map(docs.map((doc) => [String(doc._id), doc]));
  return ids.map((id) => byId.get(String(id))).filter(Boolean);
}

// One page of cards. Only live listings: a saved one that was later rejected or
// hidden drops out. The live ids are found first (ids only), so pages stay full
// and total/hasMore don't count listings nobody can see.
export async function heartPage(ids, query = {}) {
  const page = Math.max(parseInt(query.heartPage, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.heartLimit, 10) || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
  const start = (page - 1) * limit;

  const live = await Property.find({ _id: { $in: ids }, status: 'approved' }).select('_id').lean();
  const liveIds = new Set(live.map((doc) => String(doc._id)));
  const liveHearts = ids.filter((id) => liveIds.has(String(id)));
  const pageIds = liveHearts.slice(start, start + limit);
  const docs = await Property.find({ _id: { $in: pageIds } }).select(PROPERTY_CARD_FIELDS).lean();

  return {
    heartProperties: reorderByIds(pageIds, docs),
    heartPagination: { page, limit, total: liveHearts.length, hasMore: start + limit < liveHearts.length },
  };
}

// Adds homes saved before login. Only ever adds (unlike the toggle), so sending
// the same list twice is safe. Returns how many didn't fit under the limit.
export async function addHearts(customerId, ids) {
  const live = await Property.find({ _id: { $in: ids }, status: 'approved' }).select('_id').lean();
  const wanted = reorderByIds(ids, live).map((doc) => new mongoose.Types.ObjectId(String(doc._id)));
  const saved = { $ifNull: ['$heartProperties', []] };

  // One atomic step, so a heart clicked at the same moment isn't lost. An account
  // already at the limit keeps its own list.
  const customer = await Customer.findByIdAndUpdate(
    customerId,
    [{
      $set: {
        heartProperties: {
          $slice: [
            { $concatArrays: [saved, { $filter: { input: wanted, cond: { $not: [{ $in: ['$$this', saved] }] } } }] },
            MAX_HEART_PROPERTIES,
          ],
        },
      },
    }],
    { new: true }
  ).select('heartProperties').lean();

  const now = new Set((customer?.heartProperties ?? []).map(String));
  return { notAdded: wanted.filter((id) => !now.has(String(id))).length };
}
