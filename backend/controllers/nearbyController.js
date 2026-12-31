// What comes after the last result of a listing page: the areas around the place
// searched for, their homes, and which filter to change when only a few were found.
import asyncHandler from 'express-async-handler';
import Property from '../models/Property.js';
import { placeAndNearby } from '../services/nearbyAreaService.js';
import { relaxFilters } from '../services/relaxFilters.js';
import { GROUP_SORT_MAP, buildListingQuery, clampInt, runListing, searchFor } from './propertyController.js';

const FEW = 10;
const MAX_AREA_BUTTONS = 10;
const PAGE_LIMIT = 12;
const MAX_PAGE = 100;
const LINK_WORDS = new Set(['in', 'at', 'near', 'the', 'and']);

const keyOf = ({ city, locality }) => `${city}|${locality}`;

// "2 bhk in bandra" -> "2 bhk": what stays when another area is opened
const withoutPlace = (text, placeWords) => {
  const rest = text.split(/[\s,]+/).filter((word) => word && !placeWords.includes(word.toLowerCase()));
  while (rest.length && LINK_WORDS.has(rest.at(-1).toLowerCase())) rest.pop();
  return rest.join(' ');
};

/**
 * GET /api/properties/nearby
 * The parameters of GET /api/properties. Without list=1: { place, areas, changes }.
 * With it: { place, data, page, totalPages, totalProperties }, each card with nearKm.
 */
export const getNearby = asyncHandler(async (req, res) => {
  const params = req.query;
  const search = await searchFor(params);
  const localities = [].concat(params.locality ?? []).filter((name) => typeof name === 'string' && name).slice(0, 50);
  const found = await placeAndNearby({ city: params.city, localities, search });

  // The same filters around the place, without the homes already on the page
  const nearbyQuery = () => {
    const inPlace = search?.and.filter((_, i) => found.placeWords.includes(search.words[i])) ?? [];
    const query = buildListingQuery(
      { ...params, city: undefined, locality: undefined },
      search && { ...search, and: search.and.filter((clause) => !inPlace.includes(clause)) }
    );
    const perCity = new Map();
    for (const { city, locality } of found.nearby) perCity.set(city, [...(perCity.get(city) ?? []), locality]);
    query.$and = [
      ...(query.$and ?? []),
      { $or: [...perCity].map(([city, names]) => ({ city, locality: { $in: names } })) },
      ...(inPlace.length ? [{ $nor: [{ $and: inPlace }] }] : []),
    ];
    return query;
  };
  const place = found && { area: found.area, city: found.city, canAlert: found.canAlert };
  const km = new Map(found?.nearby.map((area) => [keyOf(area), Math.max(1, Math.round(area.km))]));

  if (params.list === '1') {
    const page = clampInt(req.query.page, 1, 1, MAX_PAGE);
    if (!found?.nearby.length) return res.json({ place, data: [], page, totalPages: 0, totalProperties: 0 });
    const sortKey = Object.hasOwn(GROUP_SORT_MAP, params.sortBy) ? params.sortBy : 'relevance';
    const rank = { $indexOfArray: [found.nearby.map(keyOf), { $concat: [{ $ifNull: ['$city', ''] }, '|', { $ifNull: ['$locality', ''] }] }] };
    const body = await runListing(nearbyQuery(), { distance: 1, ...GROUP_SORT_MAP[sortKey] }, (page - 1) * PAGE_LIMIT, PAGE_LIMIT, page, rank);
    return res.json({ ...body, place, data: body.data.map((card) => ({ ...card, nearKm: km.get(keyOf(card)) })) });
  }

  const count = (changed) => Property.countDocuments(buildListingQuery(changed, search));
  const [counts, total] = await Promise.all([
    found?.nearby.length
      ? Property.aggregate([{ $match: nearbyQuery() }, { $group: { _id: { city: '$city', locality: '$locality' }, n: { $sum: 1 } } }])
      : [],
    count(params),
  ]);
  const homes = new Map(counts.map(({ _id, n }) => [keyOf(_id), n]));
  return res.json({
    place,
    areas: (found?.nearby ?? [])
      .filter((area) => homes.has(keyOf(area)))
      .slice(0, MAX_AREA_BUTTONS)
      .map((area) => ({ area: area.locality, city: area.city, km: km.get(keyOf(area)), homes: homes.get(keyOf(area)) })),
    restOfSearch: search && found ? withoutPlace(search.spelling?.correctedTo ?? String(params.search), found.placeWords) : '',
    changes: total < FEW ? await relaxFilters({ params, typed: search?.filters, total, count }) : [],
  });
});
