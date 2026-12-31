import { SlidersHorizontal } from "lucide-react";
import { FILTER_LABELS } from "../../assests/constants/propertyTypeConfig";
import { ONLY_LABELS } from "../../utils/filters.schema";
import { bhkLabel, formatCurrencyShort } from "../../utils/formatters";
import "./Nearby.css";

const labelOf = ({ key, value, added }) => {
  if (key === "priceMax") return `Raise the budget to ${formatCurrencyShort(value)}`;
  if (key === "priceMin") return `Lower the minimum to ${formatCurrencyShort(value)}`;
  if (key === "bhk") return `Include ${bhkLabel(added)}`;
  if (key === "area") return "Any size";
  if (ONLY_LABELS[key]) return `Not only “${ONLY_LABELS[key]}”`;
  return `Any ${FILTER_LABELS[key]?.toLowerCase() ?? key}`;
};

// Few homes found: the single changes that find more, and how many.
export default function FewResults({ changes, onChange }) {
  if (!changes?.length) return null;
  return (
    <section className="near-few" aria-labelledby="near-few-title">
      <h2 id="near-few-title"><SlidersHorizontal size={16} aria-hidden="true" /> Few homes match. See more by changing one thing:</h2>
      <ul>
        {changes.map((change) => (
          <li key={change.key + (change.added ?? "")}>
            <button type="button" onClick={() => onChange(change)}>
              {labelOf(change)} <span>{change.more} more {change.more === 1 ? "home" : "homes"}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
