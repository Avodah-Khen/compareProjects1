// backend/services/homeRowService.js
//
// The property rows on Home. Each row is what an admin picked for the visitor's
// area, then what was picked for the whole city, then the automatic listings.
import HomePicks from '../models/HomePicks.js';
import Property from '../models/Property.js';
import { HOME_SECTIONS } from '../constants/homeSections.js';
import { LISTING_TYPES } from '../constants/listingRules.js';
import { LISTING_STATUS } from '../constants/roles.js';
import { buildCityFilter, cityNames } from '../utils/cityFilter.js';
import { distanceExpr } from '../utils/near.js';
import { createCache } from '../utils/withCache.js';
import { areaPattern, getBaseLocality } from './locationSearchService.js';
import { COMPARISON_FIELDS, MAX_GROUPS, WITH_COVER, getPopularComparisonGroups, projectOf } from './popularComparisonService.js';

export const PICKS_CACHE_PREFIX = 'home-picks:';
const MAX_LISTS_PER_CITY = 500;
// Its own small cache: the key holds the city the visitor sent
const cached = createCache({ name: 'home-picks', maxKeys: 200 });

// Only these can be picked, and a pick that stops being one leaves Home by itself
export const LIVE_FOR_SALE = { status: LISTING_STATUS.APPROVED, listingType: { $ne: LISTING_TYPES.RENT } };

// What Home may show: a card without a main photo is only a drawing. Still found in search.
export const ON_HOME = { ...LIVE_FOR_SALE, ...WITH_COVER };

const FEATURED_FIELDS =
  'title city locality price bhk furnishing area reraDate coverImage ' +
  'pricePerSqft slug developerName propertyType galleryImages reraNumber ' +
  'possessionStatus description listedBy projectName featured metadata.moderation.verifiedAt';
const RECENT_FIELDS =
  'title city locality price bhk furnishing area coverImage ' +
  'developerName propertyType slug createdAt ' +
  'listedBy projectName possessionStatus metadata.moderation.verifiedAt';

const text = (value) => (typeof value === 'string' ? value.trim().toLowerCase().slice(0, 100) : '');
/** { cityKey, areaKey } of a place, as HomePicks stores them. */
export const placeKeys = ({ city, area }) => ({ cityKey: cityNames(text(city))[0], areaKey: text(area) });

const isRunning = ({ startsAt, endsAt }, now) => (!startsAt || startsAt <= now) && (!endsAt || endsAt > now);

// The running picks for a visitor, closest place first: "bandra west" before
// "bandra" before the whole city. `without`: leave out that area's own list.
const runningPicks = async (section, { city, area }, without) => {
  const { cityKey, areaKey } = placeKeys({ city, area });
  if (!cityKey) return [];
  const lists = await cached(
    PICKS_CACHE_PREFIX + cityKey,
    () => HomePicks.find({ cityKey, 'picks.0': { $exists: true } })
      .select('section areaKey picks').limit(MAX_LISTS_PER_CITY).lean(),
    { ttl: 60 }
  );
  const now = new Date();
  return lists
    .filter((list) => list.section === section && list.areaKey !== without)
    .filter((list) => (list.areaKey ? areaPattern(list.areaKey).test(areaKey) : HOME_SECTIONS[section].cityWide))
    .sort((a, b) => b.areaKey.length - a.areaKey.length)
    .flatMap(({ picks }) => picks)
    .filter((pick) => isRunning(pick, now));
};

// [[listing, …], …]: whole picks only, every listing at most once
const pickedGroups = async (section, place, fields, without) => {
  const picks = await runningPicks(section, place, without);
  if (!picks.length) return [];
  const ids = picks.flatMap(({ properties }) => properties);
  const live = await Property.find({ _id: { $in: ids }, ...ON_HOME }).select(fields).lean();
  const byId = new Map(live.map((p) => [String(p._id), p]));
  return picks
    .map(({ properties }) => properties.map((id) => byId.get(String(id))))
    .filter((group) => {
      if (!group.every(Boolean) || !group.every((p) => byId.has(String(p._id)))) return false;
      group.forEach((p) => byId.delete(String(p._id)));
      return true;
    });
};

const picked = async (...args) => (await pickedGroups(...args)).flat();

// "Close" to the visitor: about 5 km, in the squared degrees of distanceExpr
const CLOSE = 0.045 ** 2;
// The flats of one project are separate listings, so more are read than shown
const MAX_AREA_READ = 200;

// Listings for a visitor's area, one per project: in the area, then in the wider
// one ("Bandra" for "Bandra West"), then close by. Featured ones first in each.
const areaListings = async (fields, { city, area }, { near, missing, picks }) => {
  const cityFilter = buildCityFilter(city);
  const { areaKey } = placeKeys({ city, area });
  if (!cityFilter || !areaKey) return [];
  const inArea = areaPattern(areaKey);
  const inWider = areaPattern(getBaseLocality(areaKey));
  const locality = { $ifNull: ['$locality', ''] };
  const distance = near ? distanceExpr(near) : 0;

  const found = await Property.aggregate([
    { $match: { ...ON_HOME, city: cityFilter, _id: { $nin: picks.map((p) => p._id) } } },
    { $match: { $or: [{ locality: inWider }, ...(near ? [{ $expr: { $lt: [distance, CLOSE] } }] : [])] } },
    { $addFields: {
      distance,
      step: { $switch: {
        branches: [
          { case: { $regexMatch: { input: locality, regex: inArea } }, then: 0 },
          { case: { $regexMatch: { input: locality, regex: inWider } }, then: 1 },
        ],
        default: 2,
      } },
    } },
    { $sort: { step: 1, featured: -1, distance: 1, createdAt: -1, _id: -1 } },
    { $limit: MAX_AREA_READ },
    { $project: Object.fromEntries(fields.split(' ').map((f) => [f, 1])) },
  ]);
  const seen = new Set(picks.map(projectOf));
  return found.filter((p) => !seen.has(projectOf(p)) && seen.add(projectOf(p))).slice(0, missing);
};

// The picks, then the listings `query` finds until the row is full
const fillRow = async (fields, place, picks, { near, limit, query }) => {
  const missing = limit - picks.length;
  if (!missing) return picks;

  const match = { ...ON_HOME, ...query, _id: { $nin: picks.map((p) => p._id) } };
  const cityFilter = buildCityFilter(place.city);
  if (cityFilter) match.city = cityFilter;

  const rest = near
    ? await Property.aggregate([
        { $match: match },
        { $addFields: { distance: distanceExpr(near) } },
        { $sort: { distance: 1, createdAt: -1, _id: -1 } },
        { $limit: missing },
        { $project: Object.fromEntries(fields.split(' ').map((f) => [f, 1])) },
      ])
    : await Property.find(match).select(fields).sort({ createdAt: -1 }).limit(missing).lean();
  return [...picks, ...rest];
};

/**
 * "Handpicked projects": the picks, then the visitor's area, then the city's
 * featured listings. near ({ lat, lng }): the automatic ones nearest first.
 * `featured` on each says whether someone chose it; the area ones may be plain listings.
 */
export const featuredRow = async (place, options) => {
  const { near, limit, without } = options;
  const picks = (await picked('featured', place, FEATURED_FIELDS, without))
    .slice(0, limit).map((p) => ({ ...p, featured: true }));
  const local = picks.length < limit
    ? await areaListings(FEATURED_FIELDS, place, { near, missing: limit - picks.length, picks })
    : [];
  return fillRow(FEATURED_FIELDS, place, [...picks, ...local], { near, limit, query: { featured: true } });
};

/** "New launch projects": the newest listings after the picks. */
export const recentRow = async (place, { limit, without }) => {
  const picks = (await picked('recent', place, RECENT_FIELDS, without)).slice(0, limit);
  return fillRow(RECENT_FIELDS, place, picks, { limit });
};

/** Picks for "Properties near you". The page puts the nearest listings after them. */
export const nearbyPicks = async (place) =>
  (await picked('nearby', place, FEATURED_FIELDS)).slice(0, HOME_SECTIONS.nearby.size);

/** { popular, groups, picked? }: picked says how many of the first groups an admin chose. */
export const comparisonRow = async (place, { without } = {}) => {
  const [groups, automatic] = await Promise.all([
    pickedGroups('comparisons', place, COMPARISON_FIELDS, without),
    getPopularComparisonGroups(place.city),
  ]);
  if (!groups.length) return automatic;
  const used = new Set(groups.flat().map(projectOf));
  const rest = automatic.groups.filter(({ properties }) => !properties.some((p) => used.has(projectOf(p))));
  return {
    ...automatic,
    picked: Math.min(groups.length, MAX_GROUPS),
    groups: [...groups.map((properties) => ({ properties })), ...rest].slice(0, MAX_GROUPS),
  };
};
