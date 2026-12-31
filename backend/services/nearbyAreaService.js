// backend/services/nearbyAreaService.js
//
// Which place a listing request is about ("bandra", ?locality=, ?city=), and the
// areas around it, nearest first. Distances are between areas, never to a listing:
// a listing's own map point can be wrong or missing, and an owner's or agent's is
// private.
import { readFileSync } from 'node:fs';
import Property from '../models/Property.js';
import { LISTED_BY, LISTING_STATUS } from '../constants/roles.js';
import { buildCityFilter, cityNames } from '../utils/cityFilter.js';
import { createCache } from '../utils/withCache.js';
import { areaPattern, getBaseLocality } from './locationSearchService.js';

const AREA_RADIUS_KM = 25;
const CITY_RADIUS_KM = 60; // between two cities
const MAX_AREAS = 60;
const MAX_ROWS = 5000;
const AREAS_TTL_SECONDS = 600;

const lower = (value) => String(value ?? '').trim().toLowerCase();
/** One key per city: Bengaluru = Bangalore, and North / South Goa = Goa. */
export const cityKeyOf = (city) => cityNames(lower(city).replace(/^(north|south) goa$/, 'goa'))[0];

// ── Positions of areas we know: "mumbai|bandra west" -> { lat, lng } ──
const middle = (points) => ({
  lat: points.reduce((sum, p) => sum + p.lat * (p.n ?? 1), 0) / points.reduce((sum, p) => sum + (p.n ?? 1), 0),
  lng: points.reduce((sum, p) => sum + p.lng * (p.n ?? 1), 0) / points.reduce((sum, p) => sum + (p.n ?? 1), 0),
});
const KNOWN = new Map();
for (const [city, areas] of Object.entries(
  JSON.parse(readFileSync(new URL('../constants/cityAreas.json', import.meta.url), 'utf8')) // scripts/syncAreaNames.js
)) {
  const shared = new Map(); // "bandra": between Bandra East and Bandra West
  for (const [name, lat, lng] of areas) {
    KNOWN.set(`${cityKeyOf(city)}|${lower(name)}`, { lat, lng });
    const base = lower(getBaseLocality(name));
    shared.set(base, [...(shared.get(base) ?? []), { lat, lng }]);
  }
  for (const [base, points] of shared) {
    const key = `${cityKeyOf(city)}|${base}`;
    if (!KNOWN.has(key)) KNOWN.set(key, middle(points));
  }
}
// "Pali Hill, Bandra": the whole name, then its parts, then without East / West
const knownPosition = (city, name) => {
  const parts = lower(name).split(',').map((part) => part.trim());
  for (const part of [lower(name), ...parts, ...parts.map(getBaseLocality)]) {
    const found = KNOWN.get(`${cityKeyOf(city)}|${part}`);
    if (found) return found;
  }
  return null;
};

// ── Every area with live listings ──
const cached = createCache({ name: 'nearby-areas', maxKeys: 2 });
const getAreas = () => cached('areas', async () => {
  const shown = (field) => ({
    $avg: { $cond: [{ $in: ['$listedBy', [LISTED_BY.OWNER, LISTED_BY.AGENT]] }, null, field] },
  });
  const rows = await Property.aggregate([
    { $match: { status: LISTING_STATUS.APPROVED, locality: { $nin: [null, ''] } } },
    { $group: {
      _id: { city: '$city', locality: '$locality' },
      n: { $sum: 1 }, lat: shown('$coordinates.lat'), lng: shown('$coordinates.lng'),
    } },
    { $limit: MAX_ROWS },
  ]);
  return rows.map(({ _id: { city, locality }, n, lat, lng }) => ({
    city, locality, n,
    position: knownPosition(city, locality) ?? (lat != null && lng != null ? { lat, lng } : null),
  }));
}, { ttl: AREAS_TTL_SECONDS });

const kmBetween = (a, b) => {
  const north = (a.lat - b.lat) * 111;
  const east = (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(north, east);
};

const titleCase = (words) => words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const startsWith = (text, word) => lower(text).startsWith(word) && !/[\p{L}\p{N}]/u.test(lower(text)[word.length] ?? '');
const inLocality = (row, word) => areaPattern(word).test(row.locality) || new RegExp(String.raw`\b${word.replace(/[^\p{L}\p{N}]/gu, '.')}\b`, 'iu').test(row.locality);

// The typed words that name a place, and the areas they name
const fromWords = (words, rows) => {
  const starts = words.filter((word) => rows.some((r) => startsWith(r.locality, word) || startsWith(r.city, word)));
  if (!starts.length) return null;
  const has = (row, word) => inLocality(row, word) || startsWith(row.city, word);
  let inside = rows.filter((row) => starts.every((word) => has(row, word)));
  if (!inside.length) return null; // two places at once ("baner worli")
  const placeWords = [...starts];
  for (const word of words) { // "west" after "bandra"
    const narrower = placeWords.includes(word) ? [] : inside.filter((row) => inLocality(row, word));
    if (narrower.length) {
      inside = narrower;
      placeWords.push(word);
    }
  }
  const ordered = words.filter((word) => placeWords.includes(word));
  const areaWords = ordered.filter((word) => inside.some((row) => inLocality(row, word)) && !inside.every((row) => startsWith(row.city, word)));
  return { inside, placeWords: ordered, area: titleCase(areaWords) };
};

const fromLocalities = (localities, rows) => {
  const inside = rows.filter((row) => localities.includes(row.locality));
  // "Bandra (all areas)" arrives as every area in it
  const base = getBaseLocality([...localities].sort((a, b) => a.length - b.length)[0]);
  if (localities.length === 1) return { inside, placeWords: [], area: localities[0] };
  const oneArea = localities.every((name) => areaPattern(base).test(name));
  return { inside, placeWords: [], area: oneArea ? base : `${localities[0]} and ${localities.length - 1} more`, several: !oneArea };
};

/**
 * @param city        the picked city, if any
 * @param localities  the picked areas
 * @param search      from resolveListingSearch, or null
 * @returns null when the request isn't about a place, or
 *   { area, city, canAlert, placeWords, nearby: [{ city, locality, km }] }
 *   area is '' for a whole city; placeWords are the typed words that named the place
 */
export const placeAndNearby = async ({ city, localities, search }) => {
  const all = await getAreas();
  const cityFilter = buildCityFilter(city);
  const rows = cityFilter ? all.filter((row) => cityFilter.$regex.test(row.city)) : all;

  const emptyArea = search?.spelling?.emptyPlace; // a real area without listings
  let found;
  if (localities.length) found = fromLocalities(localities, rows);
  else if (emptyArea) {
    const names = lower(emptyArea).split(/\s+/);
    found = { inside: [], area: emptyArea, placeWords: search.words.filter((word) => names.includes(word)) };
  } else found = search?.words.length ? fromWords(search.words, rows) : null;
  if (!found && cityFilter) found = { inside: rows, area: '', placeWords: [] };
  if (!found) return null;

  // One name in two cities ("Gandhi Nagar"): around the one with the most listings
  const perCity = new Map();
  for (const row of found.inside) perCity.set(row.city, (perCity.get(row.city) ?? 0) + row.n);
  const [mainCity] = [...perCity].sort((a, b) => b[1] - a[1])[0]
    ?? [cityFilter ? city : [...new Set(all.map((row) => row.city))].find((name) => KNOWN.has(`${cityKeyOf(name)}|${lower(found.area)}`))];
  if (!mainCity) return null;

  const placed = found.inside.filter((row) => row.position && row.city === mainCity);
  const from = (found.area && knownPosition(mainCity, found.area))
    || (placed.length ? middle(placed.map(({ position, n }) => ({ ...position, n }))) : null);
  const inside = new Set(found.inside);
  const sameCity = cityKeyOf(mainCity);
  const nearby = from
    ? all
      .filter((row) => row.position && !inside.has(row) && (found.area || cityKeyOf(row.city) !== sameCity))
      .map((row) => ({ city: row.city, locality: row.locality, km: kmBetween(from, row.position) }))
      .filter(({ km }) => km <= (found.area ? AREA_RADIUS_KM : CITY_RADIUS_KM))
      .sort((a, b) => a.km - b.km || a.locality.localeCompare(b.locality))
      .slice(0, MAX_AREAS)
    : [];
  return { area: found.area, city: mainCity, canAlert: !found.several, placeWords: found.placeWords, nearby };
};
