// The Home rows an admin can fill. Sizes match backend/constants/homeSections.js.
import { MapPin, Rocket, Scale, Star } from "lucide-react";

export const SECTIONS = [
  { value: "featured", label: "Handpicked projects", size: 9, group: 1, Icon: Star },
  { value: "recent", label: "New launch projects", size: 3, group: 1, Icon: Rocket },
  { value: "comparisons", label: "Comparisons", size: 6, group: 3, Icon: Scale },
  { value: "nearby", label: "Properties near you", size: 9, group: 1, Icon: MapPin, needsArea: true },
];

export const MAX_PICKS = 20;

const DIRECTION = /\s+(east|west|north|south|central)$/i;

/**
 * Choices for the area field: the whole city, then every area. Names that differ
 * only in direction also get one choice for all of them ("Bandra").
 * `areas`: database/cityAreas.json for the city, [[name, lat, lng]].
 */
export const areaOptions = (city, areas = []) => {
  const names = areas.map(([name]) => name);
  const bases = names.filter((name) => DIRECTION.test(name)).map((name) => name.replace(DIRECTION, ""));
  const shared = [...new Set(bases.filter((base, i) => bases.indexOf(base) !== i && !names.includes(base)))];
  return [
    { value: "", label: `Whole city (${city})` },
    ...[...shared.map((base) => ({ value: base, label: `${base} (all areas)` })), ...names.map((name) => ({ value: name, label: name }))]
      .sort((a, b) => a.label.localeCompare(b.label)),
  ];
};

/** Same rule as the server: "Bandra" covers "Bandra West" and "Pali Hill, Bandra". */
export const isInArea = (area, locality = "") => {
  const base = area.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(String.raw`(^|,\s*)${base}(\W|$)`, "i").test(locality);
};

export const datesWrong = ({ startsAt, endsAt }) => Boolean(startsAt && endsAt && startsAt >= endsAt);

/** "waiting" before its dates, "ended" after them, else "running". */
export const datesState = ({ startsAt, endsAt }, now = new Date()) => {
  if (endsAt && new Date(endsAt) <= now) return "ended";
  return startsAt && new Date(startsAt) > now ? "waiting" : "running";
};
