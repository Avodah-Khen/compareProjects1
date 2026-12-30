// Cities, areas and places that match what is typed in the header's city menu.
import { useQuery } from "@tanstack/react-query";
import { Building2, MapPin, SearchX } from "lucide-react";
import API from "../../../api/api";
import { TOP_SELECTOR_CITIES } from "../../../database/citySelectorData";
import { useDebounce } from "../../../hooks/useDebounceHook";
import { matchAreas } from "../../../utils/matchAreas";
import { searchPlaces } from "../../../utils/searchPlaces";

const MIN_LETTERS = 2;
const MAX_ITEMS = 8;
const OPTIONS = { staleTime: 5 * 60_000, retry: false };

const CITIES = TOP_SELECTOR_CITIES.map(({ name }) => ({ title: name, subtitle: "City", city: name }));
const NONE = {};

// Loaded only when someone types
const loadAreas = async () => (await import("../../../database/cityAreas.json")).default;

// Areas with listings, from our own backend. They have no position, only names.
const searchListingAreas = async (q, signal) => {
  const { data } = await API.get("/api/locations/search", { params: { q }, signal });
  return (data.results ?? [])
    .filter(({ type }) => type === "locality")
    .map(({ city, localities }) => ({ title: localities[0], subtitle: city, city, localities }));
};

/** onPick({ title, subtitle, city, near? , localities? }): a city has neither. */
export default function CitySuggestions({ term, selectedCity, onPick }) {
  const enough = term.length >= MIN_LETTERS;
  const query = useDebounce(term, 300);
  const key = query.toLowerCase();
  const settled = term === query;

  // Our own list answers at once and needs no other service
  const areas = useQuery({ queryKey: ["city-areas"], queryFn: loadAreas, staleTime: Infinity });
  const own = enough ? matchAreas(areas.data ?? NONE, term, selectedCity) : [];

  const places = useQuery({
    queryKey: ["place-suggestions", key],
    queryFn: ({ signal }) => searchPlaces(query, signal),
    enabled: enough && settled,
    ...OPTIONS,
  });
  const listings = useQuery({
    queryKey: ["listing-area-suggestions", key],
    queryFn: ({ signal }) => searchListingAreas(query, signal),
    enabled: enough && settled && !areas.isPending && own.length === 0,
    ...OPTIONS,
  });

  const seen = new Set();
  const items = [
    ...CITIES.filter(({ title }) => title.toLowerCase().startsWith(term.toLowerCase())),
    ...own,
    ...(settled ? [...(places.data ?? []), ...(own.length ? [] : listings.data ?? [])] : []),
  ]
    .filter(({ title, city }) => {
      const id = `${title}|${city}`.toLowerCase();
      return !seen.has(id) && seen.add(id);
    })
    .slice(0, MAX_ITEMS);
  const waiting = !settled || areas.isPending || places.isFetching || listings.isFetching;

  if (!enough && !items.length) return null;

  return (
    <div className="city-suggestions" aria-busy={waiting}>
      {items.map((item) => {
        const Icon = item.near || item.localities ? MapPin : Building2;
        return (
          <button
            type="button"
            key={`${item.title}|${item.subtitle}`}
            className="city-suggestion"
            role="option"
            aria-selected={false}
            onClick={() => onPick(item)}
          >
            <span className="city-suggestion-icon" aria-hidden="true"><Icon size={16} /></span>
            <span className="city-suggestion-text">
              <strong>{item.title}</strong>
              <small>{item.subtitle}</small>
            </span>
          </button>
        );
      })}

      {items.length === 0 && waiting && (
        <div role="status" aria-label="Searching">
          {[0, 1, 2].map((row) => (
            <div key={row} className="city-suggestion-skeleton" aria-hidden="true"><i /><span><b /><b /></span></div>
          ))}
        </div>
      )}

      {items.length === 0 && !waiting && (
        <div className="city-suggestions-none" role="status">
          <SearchX size={20} aria-hidden="true" />
          <span>
            <strong>No place found for “{term}”</strong>
            <small>Check the spelling, or choose a city below.</small>
          </span>
        </div>
      )}
    </div>
  );
}
