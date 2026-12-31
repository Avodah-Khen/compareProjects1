// The row as visitors will get it: the running picks, then what fills the rest.
import { MapPin } from "lucide-react";
import { formatCurrencyShort } from "../../../utils/formatters";
import ListingPhoto from "./ListingPhoto";
import { datesState } from "./sections";

const headingFor = (section, { city, area }, hasPicks, featured) => ({
  featured: `${featured ? "Handpicked projects" : "Projects to explore"} in ${city}`,
  recent: `New launch projects in ${city}`,
  comparisons: `${hasPicks ? "Compare homes" : "Comparisons"} in ${city}`,
  nearby: `Properties near ${area}`,
})[section];

export default function RowPreview({ section, size, group, place, picks, fill }) {
  const shown = picks
    .filter((pick) => pick.properties.length === group && pick.properties.every((p) => p.live) && datesState(pick) === "running")
    .map(({ properties }) => properties);
  const used = new Set(shown.flat().map((p) => p._id));
  const rest = fill.filter((homes) => !homes.some((p) => used.has(p._id)));
  const cards = [...shown, ...rest].slice(0, size);

  return (
    <section className="hpk-preview" aria-labelledby="hpk-preview">
      <p className="hpk-preview__label">Preview for visitors in {place.area || place.city}</p>
      <h3 id="hpk-preview">{headingFor(section, place, shown.length > 0, shown.length > 0 || cards[0]?.[0].featured)}</h3>
      {cards.length === 0 && section !== "nearby" && <p className="hpk-empty">Nothing to show yet, so this row stays hidden.</p>}
      <ul className="hpk-cards">
        {cards.map((homes, i) => (
          <li key={homes.map((p) => p._id).join("-")} className={`hpk-card${group > 1 ? " hpk-card--group" : ""}`}>
            <span className={`hpk-card__tag${i < shown.length ? " is-pick" : ""}`}>{i < shown.length ? "Your pick" : "Fills in"}</span>
            {homes.map((p) => (
              <div key={p._id} className="hpk-card__home">
                <ListingPhoto listing={p} width={400} height={300} />
                <div className="hpk-card__text">
                  <strong>{p.title}</strong>
                  <span><MapPin size={12} aria-hidden="true" /> {p.locality || p.city}</span>
                  {p.price > 0 && <span>{formatCurrencyShort(p.price)}</span>}
                </div>
              </div>
            ))}
          </li>
        ))}
        {section === "nearby" && cards.length < size && (
          <li className="hpk-card hpk-card--rest">Then the homes nearest to each visitor</li>
        )}
      </ul>
    </section>
  );
}
