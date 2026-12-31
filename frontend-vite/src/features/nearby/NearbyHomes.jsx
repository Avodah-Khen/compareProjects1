import { MapPin } from "lucide-react";
import PropertyCard from "../properties/components/PropertyCard/PropertyCard";
import { PropertyCardSkeletons } from "../../shared/SkeletonComponents/PropertyListSkeleton";
import { useNearbyHomes } from "./useNearby";
import "./Nearby.css";

// [{ area, city, km, homes }]: the list is sorted by area, so equal ones are together
const byArea = (homes) => {
  const groups = [];
  for (const home of homes) {
    const last = groups.at(-1);
    if (last?.area === home.locality && last.city === home.city) last.homes.push(home);
    else groups.push({ area: home.locality, city: home.city, km: home.nearKm, homes: [home] });
  }
  return groups;
};

// After the last home of an area: "Other nearby areas", its homes under each area's name.
export default function NearbyHomes({ query, sortBy, place, total, addToCompare, compareIds }) {
  const { data, isPending, isError, hasNextPage, fetchNextPage, isFetchingNextPage } = useNearbyHomes(query, sortBy, true);
  const homes = data?.pages.flatMap((page) => page.data) ?? [];
  const name = place.area || place.city;
  if (isError || (!isPending && !homes.length)) return null; // an extra: the list above is complete

  return (
    <section className="near-homes" aria-labelledby="near-homes-title">
      <div className="near-homes__divider">
        <span className="near-homes__icon"><MapPin size={20} aria-hidden="true" /></span>
        <div>
          <h2 id="near-homes-title">Other nearby areas</h2>
          <p>
            {total > 0 ? `You've seen all ${total.toLocaleString("en-IN")} ${total === 1 ? "property" : "properties"} in ${name}. ` : ""}
            The homes below are not in {name}, but close to it, nearest first.
          </p>
        </div>
      </div>

      {isPending ? <div className="near-homes__list"><PropertyCardSkeletons count={2} /></div> : byArea(homes).map(({ area, city, km, homes: inArea }) => (
        <div key={inArea[0]._id} className="near-homes__group">
          <h3>
            {area}{city !== place.city && `, ${city}`}
            {place.area && km > 0 && <span>About {km} km from {name}</span>}
          </h3>
          <div className="near-homes__list">
            {inArea.map((home) => <PropertyCard key={home._id} property={home} addToCompare={addToCompare} compareIds={compareIds} />)}
          </div>
        </div>
      ))}

      {hasNextPage && (
        <button type="button" className="near-homes__more" onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
          {isFetchingNextPage ? "Loading…" : "Show more nearby homes"}
        </button>
      )}
    </section>
  );
}
