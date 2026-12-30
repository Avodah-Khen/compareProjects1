// Rebuilds src/database/cityAreas.json: the areas of our cities with their position,
// for the suggestions in the header's city menu. Run by hand, about once a year or
// when a city is added to citySelectorData.js:  node scripts/build-city-areas.mjs
// Data: OpenStreetMap contributors (ODbL), read from the Overpass API.
import { writeFile } from "node:fs/promises";

const area = (relation) => ({ area: 3600000000 + relation }); // an OpenStreetMap boundary
const box = (...bbox) => ({ box: bbox.join(",") }); // south, west, north, east

// Listings in Vasai, Virar and Mira-Bhayandar are saved under Mumbai (see matchCity.js)
const CITIES = {
  Mumbai: [area(7888990), area(13180677), area(13253971)],
  "Navi Mumbai": [area(13180880), box(18.93, 73.03, 19.09, 73.16)], // + Kharghar, Panvel
  Thane: [area(7120000)],
  Pune: [box(18.4, 73.65, 18.75, 74.05)], // + Pimpri-Chinchwad, Wagholi
  Bangalore: [area(2020589)],
  Hyderabad: [box(17.2, 78.2, 17.65, 78.7)], // + Cyberabad
  Noida: [area(1958053)], // the district, with Greater Noida
  Goa: [area(11251493)],
};
const KINDS = "^(suburb|quarter|neighbourhood|town|village)$";
const ORDER = ["suburb", "town", "quarter", "village", "neighbourhood"]; // best known first

// 20 s between questions: Overpass refuses (429) when asked faster
const areas = {};
for (const [city, places] of Object.entries(CITIES)) {
  const found = [];
  for (const place of places) {
    const where = place.area ? `(area:${place.area})` : `(${place.box})`;
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "User-Agent": "CompareProjects/1.0" },
      body: new URLSearchParams({ data: `[out:json][timeout:60];nwr["place"~"${KINDS}"]["name"]${where};out tags center;` }),
    });
    if (!res.ok) throw new Error(`${city}: Overpass answered ${res.status}`);
    const { elements, remark } = await res.json();
    if (remark) throw new Error(`${city}: ${remark}`); // a timeout still answers 200
    found.push(...elements);
    await new Promise((resolve) => setTimeout(resolve, 20_000));
  }
  const byName = new Map();
  found
    .map(({ tags, center, lat, lon }) => ({ name: (tags["name:en"] ?? tags.name).trim(), kind: tags.place, lat: lat ?? center.lat, lon: lon ?? center.lon }))
    .filter(({ name }) => /^[\x20-\x7e’]{3,40}$/.test(name) && !/\b(ward|zone)\b/i.test(name))
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.name.localeCompare(b.name))
    .forEach(({ name, lat, lon }) => {
      if (!byName.has(name.toLowerCase())) byName.set(name.toLowerCase(), [name, Number(lat.toFixed(3)), Number(lon.toFixed(3))]);
    });
  areas[city] = [...byName.values()];
  console.log(city, areas[city].length);
}
await writeFile(new URL("../src/database/cityAreas.json", import.meta.url), `${JSON.stringify(areas).replaceAll("]],", "]],\n")}\n`);
