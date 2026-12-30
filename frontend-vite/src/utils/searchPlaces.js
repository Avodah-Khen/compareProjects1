import { matchCity } from "./matchCity";

const MAX_PLACES = 8;
const TIMEOUT_MS = 2500;
const RETRY_AFTER_MS = 60_000;
let downUntil = 0; // after a failure, don't keep every keystroke waiting

/**
 * Roads, landmarks and areas in India that match typed text, from Photon (free OpenStreetMap search),
 * the service the mobile app uses; an extra on top of our own list of areas, because
 * it is sometimes down. Only places in a city we offer. Called from the browser like the app does, so all visitors don't share our server's quota.
 * Returns [{ title, subtitle, city, near: "lat,lng" }].
 */
export const searchPlaces = async (text, signal) => {
  if (Date.now() < downUntil) throw new Error("Photon is down");
  const params = new URLSearchParams({ q: text, limit: 30, lang: "en", bbox: "68,6,98,37" }); // box around India
  let features;
  try {
    const res = await fetch(`https://photon.komoot.io/api/?${params}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    });
    if (!res.ok) throw new Error(`Photon answered ${res.status}`);
    ({ features } = await res.json());
  } catch (error) {
    if (!signal.aborted) downUntil = Date.now() + RETRY_AFTER_MS;
    throw error;
  }

  const places = new Map(); // one place is often mapped several times
  for (const { properties: p, geometry } of features) {
    const city = p.countrycode === "IN" && matchCity([p.city, p.name, p.county, p.state].filter(Boolean));
    if (!city || !p.name) continue;
    const area = [p.locality, p.district].find((name) => name && name !== p.name && !/\b(ward|zone)\b/i.test(name));
    const subtitle = [...new Set([area, p.city || city, p.state])].filter((name) => name && name !== p.name).join(", ");
    const [lng, lat] = geometry.coordinates;
    const key = `${p.name}|${subtitle}`;
    if (!places.has(key)) places.set(key, { title: p.name, subtitle, city, near: `${lat.toFixed(3)},${lng.toFixed(3)}` });
  }
  return [...places.values()].slice(0, MAX_PLACES);
};
