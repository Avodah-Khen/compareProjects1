// backend/services/popularComparisonService.js
//
// Groups of three listings for the "Popular comparisons" row on Home (website and app).
//
// Popular groups come from the compare lists signed-in customers have saved. A group
// counts only when at least MIN_CUSTOMERS different customers compare it, so one
// person's list is never shown to others, and no customer data leaves this file.
// Until there are enough of those, the answer is groups of similar listings instead,
// marked popular: false so the pages can name the row honestly.
import Customer from '../models/Customer.js';
import Property from '../models/Property.js';
import { LISTING_STATUS } from '../constants/roles.js';
import { LISTING_TYPES } from '../constants/listingRules.js';
import { buildCityFilter } from '../utils/cityFilter.js';
import { createCache } from '../utils/withCache.js';

export const MAX_GROUPS = 6;
const MAX_LIST = 4; // homes in one compare list (the website's limit)
const MIN_CUSTOMERS = 2;
const MIN_POPULAR_GROUPS = 2; // one card alone doesn't make a row
const MAX_COUNTED_GROUPS = 200;
const MAX_SIMILAR_POOL = 200;
const PRICE_SPREAD = 0.25; // similar: the dearer one costs at most 25% more
const TTL_SECONDS = 600;

// Its own small cache: the key holds the city the visitor sent
const cached = createCache({ name: 'popular-comparisons', maxKeys: 200 });

// Home's cards are only a drawing without a main photo
export const WITH_COVER = { 'coverImage.url': { $nin: [null, ''] } };

export const COMPARISON_FIELDS =
  'title city locality price bhk area coverImage developerName propertyType slug ' +
  'listedBy projectName projectKey possessionStatus reraNumber metadata.moderation.verifiedAt';

const countGroups = () => {
  // $setUnion drops repeats, so a customer counts once per group
  const list = { $slice: [{ $setUnion: ['$compareProperties', []] }, MAX_LIST] };
  return Customer.aggregate([
    { $match: { 'compareProperties.2': { $exists: true } } },
    { $project: { a: list, b: list, c: list } },
    { $unwind: '$a' },
    { $unwind: '$b' },
    { $match: { $expr: { $lt: ['$a', '$b'] } } },
    { $unwind: '$c' },
    { $match: { $expr: { $lt: ['$b', '$c'] } } },
    { $group: { _id: { a: '$a', b: '$b', c: '$c' }, compares: { $sum: 1 } } },
    { $match: { compares: { $gte: MIN_CUSTOMERS } } },
    { $sort: { compares: -1, '_id.a': 1, '_id.b': 1, '_id.c': 1 } },
    { $limit: MAX_COUNTED_GROUPS },
  ]);
};

// The flat sizes of one project are separate listings. Matched by name and city, because
// the same project can be saved under two projectKeys (developer or locality spelled differently).
// Some imported names are numbers ("45"), and .lean() returns them as they are stored.
export const projectOf = (p) => {
  const name = String(p.projectName ?? '').trim();
  return name ? `${name}|${p.city}`.toLowerCase() : p.projectKey ?? String(p._id);
};

// Most compared first. A project is in one group at most, so the row never repeats itself.
const popularGroups = async (query) => {
  const counted = (await countGroups()).map(({ _id, compares }) => ({
    ids: [_id.a, _id.b, _id.c].map(String),
    compares,
  }));
  if (counted.length < MIN_POPULAR_GROUPS) return [];

  const ids = [...new Set(counted.flatMap((group) => group.ids))];
  const live = await Property.find({ ...query, _id: { $in: ids } }).select(COMPARISON_FIELDS).lean();
  const byId = new Map(live.map((p) => [String(p._id), p]));

  const used = new Set();
  return counted
    .map((group) => ({ properties: group.ids.map((id) => byId.get(id)), compares: group.compares }))
    .filter(({ properties }) => {
      if (!properties.every(Boolean)) return false;
      const projects = new Set(properties.map(projectOf));
      if (projects.size < properties.length || [...projects].some((p) => used.has(p))) return false;
      projects.forEach((p) => used.add(p));
      return true;
    })
    .slice(0, MAX_GROUPS);
};

const isSimilar = (a, b) =>
  a.city === b.city &&
  a.propertyType === b.propertyType &&
  a.bhk === b.bhk &&
  projectOf(a) !== projectOf(b) &&
  Math.max(a.price, b.price) <= Math.min(a.price, b.price) * (1 + PRICE_SPREAD);

// The most viewed listings, each with the first two that are similar to it and to
// each other (same locality if there is one). A project is used once, so the row isn't the same building over and over.
const similarGroups = async (query) => {
  let pool = await Property.find({ ...query, price: { $gt: 0 } })
    .select(COMPARISON_FIELDS)
    .sort({ 'metadata.analytics.viewCount': -1, createdAt: -1, _id: -1 })
    .limit(MAX_SIMILAR_POOL)
    .lean();

  const pickSimilar = (group) => {
    const matches = pool.filter((p) => group.every((member) => isSimilar(member, p)));
    return matches.find((p) => p.locality === group[0].locality) ?? matches[0];
  };

  const groups = [];
  while (pool.length > 2 && groups.length < MAX_GROUPS) {
    const first = pool.shift();
    const second = pickSimilar([first]);
    const third = second && pickSimilar([first, second]);
    if (!third) continue;
    const properties = [first, second, third];
    const used = properties.map(projectOf);
    pool = pool.filter((p) => !used.includes(projectOf(p)));
    groups.push({ properties });
  }
  return groups;
};

/** { popular, groups: [{ properties: [a, b, c], compares? }] }, at most MAX_GROUPS. */
export const getPopularComparisonGroups = (city) => {
  const cityFilter = buildCityFilter(city);
  const key = `popular-comparisons:${cityFilter ? city.trim().toLowerCase() : 'all'}`;

  return cached(
    key,
    async () => {
      const query = {
        status: LISTING_STATUS.APPROVED,
        listingType: { $ne: LISTING_TYPES.RENT },
        ...WITH_COVER,
        ...(cityFilter && { city: cityFilter }),
      };
      const groups = await popularGroups(query);
      if (groups.length >= MIN_POPULAR_GROUPS) return { popular: true, groups };
      return { popular: false, groups: await similarGroups(query) };
    },
    { ttl: TTL_SECONDS }
  );
};
