// backend/services/spellingService.js
//
// Fixes typos in the listing page search ("bandraa" -> "bandra"). Only called
// for words no approved listing contains, so a correct search is never changed.
// Wrong corrections are the risk, so it is strict:
//  - a real place is never corrected, even when we have no listings there;
//  - only small mistakes count, and short words are left alone;
//  - two equally close names become suggestions, not a guess.
import { readFileSync } from 'node:fs';
import Property from '../models/Property.js';
import { createCache } from '../utils/withCache.js';

const MIN_WORD = 5; // one letter turns a shorter name into a different place
const LONG_WORD = 8; // from here two mistakes are allowed
const MAX_WORD = 30;
const MAX_SUGGESTIONS = 3;
const VOCABULARY_TTL_SECONDS = 600;

const wordsOf = (text) => String(text ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

// Copied from the frontend by scripts/syncAreaNames.js: { city: [[area name, lat, lng]] }.
const AREAS = Object.fromEntries(
  Object.entries(JSON.parse(readFileSync(new URL('../constants/cityAreas.json', import.meta.url), 'utf8')))
    .map(([city, areas]) => [city, areas.map(([name]) => name)])
);

// Big cities outside our areas list, so they aren't "corrected" to one we cover.
const OTHER_CITIES = [
  'agra', 'ahmedabad', 'ajmer', 'aligarh', 'allahabad', 'amravati', 'amritsar', 'aurangabad', 'bareilly', 'belgaum',
  'bengaluru', 'bhopal', 'bhubaneswar', 'bikaner', 'chandigarh', 'chennai', 'coimbatore', 'cuttack', 'dehradun',
  'delhi', 'dhanbad', 'faridabad', 'gandhinagar', 'ghaziabad', 'gurgaon', 'gurugram', 'guwahati', 'gwalior', 'hubli',
  'indore', 'jabalpur', 'jaipur', 'jalandhar', 'jamshedpur', 'jodhpur', 'kanpur', 'kochi', 'kolhapur', 'kolkata',
  'kota', 'kozhikode', 'lucknow', 'ludhiana', 'madurai', 'mangalore', 'meerut', 'mysore', 'mysuru', 'nagpur',
  'nashik', 'patna', 'prayagraj', 'raipur', 'rajkot', 'ranchi', 'salem', 'sangli', 'satara', 'shimla', 'siliguri',
  'solapur', 'srinagar', 'surat', 'thiruvananthapuram', 'tiruchirappalli', 'trivandrum', 'udaipur', 'vadodara',
  'varanasi', 'vijayawada', 'visakhapatnam', 'warangal',
];

const PLACE_WORDS = new Set([
  ...OTHER_CITIES,
  ...Object.entries(AREAS).flatMap(([city, names]) => [city, ...names].flatMap(wordsOf)),
]);

// "bandra east" -> "Bandra East", and "bandra" -> "Bandra"
const AREA_NAMES = new Map();
for (const name of Object.values(AREAS).flat()) {
  const base = name.replace(/\s+(east|west|north|south)$/i, '');
  AREA_NAMES.set(wordsOf(name).join(' '), name);
  if (!AREA_NAMES.has(wordsOf(base).join(' '))) AREA_NAMES.set(wordsOf(base).join(' '), base);
}

// Letters to change, add, remove or swap with their neighbour to get from a to b.
export function editDistance(a, b) {
  let before = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const same = a[i - 1] === b[j - 1];
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], before[j - 2] + 1);
      }
    }
    before = previous;
    previous = row;
  }
  return previous[b.length];
}

const withVocabularyCache = createCache({ name: 'spelling', maxKeys: 5 });

// Every word in the names of approved listings -> the cities it is used in.
// Cleared with the other property caches when a listing changes.
const getVocabulary = () => withVocabularyCache('vocabulary', async () => {
  const listings = await Property.find({ status: 'approved' })
    .select('title projectName developerName locality city state -_id')
    .lean();
  const vocabulary = new Map();
  for (const { city, ...names } of listings) {
    const cityKey = String(city ?? '').toLowerCase();
    for (const word of wordsOf([city, ...Object.values(names)].join(' '))) {
      if (word.length < MIN_WORD - 1 || /\d/.test(word)) continue;
      if (!vocabulary.has(word)) vocabulary.set(word, new Set());
      vocabulary.get(word).add(cityKey);
    }
  }
  return vocabulary;
}, { ttl: VOCABULARY_TTL_SECONDS });

// The closest names for one word: [] = none, one = safe to correct, more = ask.
function closestNames(word, vocabulary, cities) {
  if (word.length < MIN_WORD || word.length > MAX_WORD || !/^[a-z]+$/.test(word)) return [];
  const limit = word.length >= LONG_WORD ? 2 : 1;
  const distanceTo = (name) =>
    (Math.abs(name.length - word.length) > limit ? Infinity : editDistance(word, name));

  let best = limit;
  let names = [];
  for (const [name, usedIn] of vocabulary) {
    if (cities.length && !cities.some((city) => usedIn.has(city))) continue;
    const distance = distanceTo(name);
    if (distance > best) continue;
    if (distance < best) names = [];
    best = distance;
    names.push(name);
  }
  if (!names.length) return [];

  // Closer to a real place we have no listings in: that's what was meant.
  for (const place of PLACE_WORDS) {
    if (place.length >= MIN_WORD && !vocabulary.has(place) && distanceTo(place) < best) return [];
  }

  // The search also matches parts of words, so "tower" already covers "towers".
  names.sort((a, b) => a.length - b.length || a.localeCompare(b));
  return names.filter((name, i) => !names.slice(0, i).some((shorter) => name.startsWith(shorter)));
}

/**
 * @param query    the cleaned search text
 * @param unknown  its words that no approved listing contains
 * @param cities   the picked cities; corrections stay inside them
 * @returns null, or one of
 *   { correctedTo: "3 bhk bandra" }        search this instead
 *   { suggestions: ["…", "…"] }            too close to call, so ask
 *   { emptyPlace: "Bhandup West" }         a real area without listings
 */
export async function checkSpelling(query, unknown, cities = []) {
  if (!unknown.length) return null;

  if (unknown.some((word) => PLACE_WORDS.has(word))) {
    const words = wordsOf(query);
    for (let size = words.length; size > 0; size -= 1) {
      for (let start = 0; start + size <= words.length; start += 1) {
        const part = words.slice(start, start + size);
        const name = AREA_NAMES.get(part.join(' '));
        if (name && part.some((word) => unknown.includes(word))) return { emptyPlace: name };
      }
    }
    return null;
  }

  const vocabulary = await getVocabulary();
  const wanted = cities.map((city) => city.toLowerCase());
  let queries = [query.toLowerCase()];
  for (const word of unknown) {
    const names = closestNames(word, vocabulary, wanted);
    if (!names.length) return null; // one word stays unknown, so nothing would match anyway
    queries = queries.flatMap((text) => names.map((name) =>
      text.split(/([\s,]+)/).map((part) => (part === word ? name : part)).join('')));
    if (queries.length > MAX_SUGGESTIONS) return null; // too vague to help
  }
  return queries.length === 1 ? { correctedTo: queries[0] } : { suggestions: queries };
}
