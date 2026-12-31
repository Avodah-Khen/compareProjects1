// backend/services/relaxFilters.js
//
// When a request finds only a few homes: which single change finds more.
const MAX_SUGGESTIONS = 3;
const RAISE = [1.15, 1.3, 1.5];
const LOWER = [0.85, 0.7, 0.5];
// Filters that can be switched off. The place, the words and Buy / Rent stay.
const REMOVABLE = [
  'propertyType', 'furnishing', 'facing', 'parkings', 'amenities', 'floorLabel', 'possessionStatus', 'bathrooms', 'age',
  'developer', 'postedBy', 'availableBy', 'saleType', 'postedWithin', 'verified', 'reraApproved', 'hasPhotos', 'featured',
];
const AREA_KEYS = ['areaMin', 'areaMax', 'areaUnit'];

// ₹3.45 Cr -> ₹3.5 Cr
const rounded = (price, round) => {
  const step = 5 * 10 ** (Math.floor(Math.log10(price)) - 1);
  return round(price / step) * step;
};
const positive = (value) => (Number(value) > 0 ? Number(value) : null);

/**
 * @param params  the request's query parameters
 * @param typed   filters read from the typed words (resolveListingSearch), if any
 * @param total   how many homes it finds now
 * @param count   (params) => how many homes those would find
 * @returns [{ key, value, more }], best first. value null: switch the filter off.
 *   For bhk, value is the whole new choice and added the size that is new.
 */
export const relaxFilters = async ({ params, typed = {}, total, count }) => {
  const more = async (change) => (await count({ ...params, ...change })) - total;
  // The smallest step that finds something
  const step = async (key, now, factors, round) => {
    if (!now) return null;
    const values = [...new Set(factors.map((factor) => rounded(now * factor, round)))].filter((value) => value > 0 && value !== now);
    const gains = await Promise.all(values.map((value) => more({ [key]: String(value) })));
    const at = gains.findIndex((gain) => gain > 0);
    return at < 0 ? null : { key, value: values[at], more: gains[at] };
  };

  const picked = [].concat(params.bhk ?? typed.bhk ?? []).map(String).filter((n) => /^\d$/.test(n));
  const sizes = picked.map(Number);
  const otherSizes = sizes.length ? [Math.max(...sizes) + 1, Math.min(...sizes) - 1].filter((n) => n > 0) : [];

  const found = await Promise.all([
    step('priceMax', positive(params.priceMax) ?? typed.price?.$lte, RAISE, Math.ceil),
    step('priceMin', positive(params.priceMin) ?? typed.price?.$gte, LOWER, Math.floor),
    ...otherSizes.map(async (n) => {
      const value = [...picked, String(n)];
      return { key: 'bhk', value, added: n, more: await more({ bhk: value }) };
    }),
    ...REMOVABLE.filter((key) => params[key]).map(async (key) => ({ key, value: null, more: await more({ [key]: undefined }) })),
    ...(params.areaMin || params.areaMax
      ? [more(Object.fromEntries(AREA_KEYS.map((key) => [key, undefined]))).then((gain) => ({ key: 'area', value: null, more: gain }))]
      : []),
  ]);
  return found.filter((s) => s?.more > 0).sort((a, b) => b.more - a.more).slice(0, MAX_SUGGESTIONS);
};
