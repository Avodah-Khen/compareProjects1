// The admin's "Home page" tab: choose the listings of each Home row by location.
import asyncHandler from 'express-async-handler';
import HomePicks from '../models/HomePicks.js';
import Property from '../models/Property.js';
import { HOME_SECTIONS } from '../constants/homeSections.js';
import {
  LIVE_FOR_SALE, ON_HOME, PICKS_CACHE_PREFIX, comparisonRow, featuredRow, placeKeys, recentRow,
} from '../services/homeRowService.js';
import { areaPattern } from '../services/locationSearchService.js';
import { resolveListingSearch } from '../services/searchService.js';
import { buildCityFilter } from '../utils/cityFilter.js';
import { invalidateCache } from '../utils/withCache.js';
import { homePicksSchema, homePlaceSchema } from '../validators/homePicksValidator.js';

const MAX_PLACES = 200;
const MAX_FOUND = 20;
const DUPLICATE_KEY = 11000;
const CARD_FIELDS =
  'title projectName developerName city locality price bhk propertyType listingType status coverImage.url coverImage.thumbnail';

const parse = (schema, input, res) => {
  const result = schema.safeParse(input ?? {});
  if (!result.success) {
    res.status(400);
    const custom = result.error.issues.find(({ code }) => code === 'custom' || code === 'too_big');
    throw new Error(custom?.message ?? 'Check the location and the picks, then try again');
  }
  return result.data;
};

const isLive = ({ status, listingType }) =>
  status === LIVE_FOR_SALE.status && listingType !== LIVE_FOR_SALE.listingType.$ne;
const toCard = ({ status, listingType, ...card }) => ({ ...card, live: isLive({ status, listingType }) });

// What visitors would see without this list: the wider picks, then the automatic
// ones. Twice the row, because the page drops those the admin picks here.
const fillFor = async ({ section, city, area }, without) => {
  const limit = HOME_SECTIONS[section].size * 2;
  if (section === 'featured') return (await featuredRow({ city, area }, { limit, without })).map((p) => [p]);
  if (section === 'recent') return (await recentRow({ city, area }, { limit, without })).map((p) => [p]);
  if (section === 'comparisons') return (await comparisonRow({ city, area }, { without })).groups.map((g) => g.properties);
  return []; // nearest to each visitor, so there is no one answer
};

const stateOf = async (place) => {
  const { cityKey, areaKey } = placeKeys(place);
  const [saved, fill] = await Promise.all([
    HomePicks.findOne({ cityKey, section: place.section, areaKey }).lean(),
    fillFor(place, areaKey),
  ]);
  const picks = saved?.picks ?? [];
  const found = await Property.find({ _id: { $in: picks.flatMap((p) => p.properties) } }).select(CARD_FIELDS).lean();
  const byId = new Map(found.map((p) => [String(p._id), toCard(p)]));
  return {
    version: saved?.version ?? 0,
    picks: picks.map((pick) => ({
      ...pick,
      properties: pick.properties.map((id) => byId.get(String(id)) ?? { _id: id, title: 'Deleted listing', live: false }),
    })),
    fill,
  };
};

// GET /api/admin/home-picks?section=&city=&area=
export const getPicks = asyncHandler(async (req, res) => {
  res.json(await stateOf(parse(homePlaceSchema, req.query, res)));
});

// GET /api/admin/home-picks/places: every place that has picks, last changed first
export const getPlaces = asyncHandler(async (_req, res) => {
  const lists = await HomePicks.aggregate([
    { $match: { 'picks.0': { $exists: true } } },
    { $sort: { updatedAt: -1 } },
    { $limit: MAX_PLACES },
    { $project: { _id: 0, section: 1, city: 1, area: 1, count: { $size: '$picks' } } },
  ]);
  res.json({ lists });
});

// GET /api/admin/home-picks/listings?q=&city=&area=
// Only ones Home can show (with a main photo). With words: any live listing, searched like the listing page. Without: the place's own.
export const findListings = asyncHandler(async (req, res) => {
  const { q, city, area } = req.query;
  const filter = { ...ON_HOME };
  if (typeof q === 'string' && q.trim()) {
    const search = await resolveListingSearch(q.trim().slice(0, 100));
    if (!search) return res.json({ listings: [] });
    Object.assign(filter, search.filters, ON_HOME);
    if (search.and.length) filter.$and = search.and;
  } else {
    const cityFilter = buildCityFilter(city);
    if (cityFilter) filter.city = cityFilter;
    if (typeof area === 'string' && area.trim()) filter.locality = areaPattern(area.trim().slice(0, 100));
  }
  const listings = await Property.find(filter).select(CARD_FIELDS).sort({ createdAt: -1, _id: -1 }).limit(MAX_FOUND).lean();
  return res.json({ listings: listings.map(toCard) });
});

// PUT /api/admin/home-picks { section, city, area, picks, version }: replaces the list
export const savePicks = asyncHandler(async (req, res) => {
  const { section, city, area, picks, version } = parse(homePicksSchema, req.body, res);
  const key = { section, ...placeKeys({ city, area }) };

  // One that went offline after it was picked may stay: it is hidden meanwhile
  const saved = await HomePicks.findOne(key).select('picks.properties').lean();
  const known = new Set(saved?.picks.flatMap((p) => p.properties.map(String)));
  const added = picks.flatMap((p) => p.properties).filter((id) => !known.has(id));
  if (await Property.countDocuments({ _id: { $in: added }, ...LIVE_FOR_SALE }) !== added.length) {
    res.status(400);
    throw new Error('Only approved listings for sale can be picked. Remove the ones that are not live.');
  }

  const changed = () => {
    res.status(409);
    return new Error('Someone else changed this list. Reload it and try again.');
  };
  try {
    const updated = await HomePicks.findOneAndUpdate(
      { ...key, version },
      { $set: { city, area, picks, updatedBy: req.user._id }, $inc: { version: 1 } },
      { upsert: version === 0, returnDocument: 'after', runValidators: true }
    );
    if (!updated) throw changed();
  } catch (err) {
    throw err?.code === DUPLICATE_KEY ? changed() : err;
  }
  invalidateCache(PICKS_CACHE_PREFIX);

  res.json(await stateOf({ section, city, area }));
});
