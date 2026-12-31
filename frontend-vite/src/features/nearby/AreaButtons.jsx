import { MapPin } from "lucide-react";
import "./Nearby.css";

// One tap to the areas around the one on screen, nearest first.
export default function AreaButtons({ areas, place, onOpen }) {
  if (!areas?.length) return null;
  return (
    <nav className="near-areas" aria-label={`Areas near ${place.area || place.city}`}>
      <span className="near-areas__label"><MapPin size={14} aria-hidden="true" /> Nearby areas</span>
      <ul>
        {areas.map((item) => (
          <li key={`${item.city}|${item.area}`}>
            <button type="button" onClick={() => onOpen(item)}>
              {item.area}{item.city !== place.city && `, ${item.city}`} <span>({item.homes.toLocaleString("en-IN")})</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
