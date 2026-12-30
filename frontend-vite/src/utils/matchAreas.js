const DIRECTIONS = ["east", "west", "north", "south"];
const wordsOf = (text) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

// 0 = no match. A whole word counts more than the start of one.
const scoreOf = (name, typed) => {
  const words = wordsOf(name);
  let score = 0;
  let partly = false;
  let withoutDirection = false;
  for (const word of typed) {
    if (words.includes(word)) score += 3;
    else if (words.some((own) => own.startsWith(word))) {
      score += 1;
      partly = true;
    } else if (DIRECTIONS.some((d) => d.startsWith(word)) && !words.some((own) => DIRECTIONS.includes(own))) {
      withoutDirection = true; // "khar east": the map only knows "Khar"
    } else return 0;
  }
  if (withoutDirection && partly) return 0; // but not "Kharghar"
  return score && score + (words[0].startsWith(typed[0]) ? 2 : 0);
};

/**
 * Areas that match typed text, best first; on a tie the selected city's come first.
 * `areas`: database/cityAreas.json, { city: [[name, lat, lng]] }.
 * Returns [{ title, subtitle, city, near: "lat,lng" }].
 */
export const matchAreas = (areas, text, selectedCity) => {
  const typed = wordsOf(text);
  if (!typed.length) return [];
  return Object.entries(areas)
    .flatMap(([city, list]) =>
      list.map(([name, lat, lng]) => ({ title: name, subtitle: city, city, near: `${lat},${lng}`, score: scoreOf(name, typed) }))
    )
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || (b.city === selectedCity) - (a.city === selectedCity))
    .map(({ title, subtitle, city, near }) => ({ title, subtitle, city, near }));
};
