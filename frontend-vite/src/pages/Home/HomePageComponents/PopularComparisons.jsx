// Home "Popular comparisons": three listings a card, one tap to compare them. Same header,
// carousel and photo cards as "Handpicked projects" (the dfp- classes are that section's).
// The backend answers popular: false until enough customers compare the same homes;
// the groups are then just similar listings, and the heading says so.
// Groups an admin picked for the visitor's place come first (`picked` says how many); the
// heading then claims neither that they are popular nor that they are similar.
// Hidden while loading, on an error and when there is nothing to show.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowLeft, ArrowRight, MapPin, Pause, Play, Scale, Users } from "lucide-react";

import API from "../../../api/api";
import { useCity } from "../../../contexts/CityContext";
import { useCompare } from "../../../contexts/CompareContext";
import useAutoCarousel from "../../../hooks/useAutoCarousel";
import useCompareToggle from "../../../hooks/useCompareToggle";
import { bhkLabel, formatCurrencyShort } from "../../../utils/formatters";
import { fallbackImg, getOptimizedPropertyImage } from "../../../utils/propertyHelpers";

import "./DiscoverFeaturedProjects.css";
import "./PopularComparisons.css";

const NO_GROUPS = [];
const HEADINGS = {
  picked: ["Compare homes", "Three homes side by side, ready to compare."],
  popular: ["Popular comparisons", "What other buyers are comparing right now."],
  similar: ["Compare similar homes", "Same type and size, close in price."],
};
const nameOf = (p) => p.projectName || p.title || "Untitled property";

const PopularComparisons = () => {
  const navigate = useNavigate();
  const { city, place } = useCity();
  const visitorArea = place?.title;
  const { setCompareList } = useCompare();
  const { addAllToCompare } = useCompareToggle();
  const [opening, setOpening] = useState(null);

  const { data } = useQuery({
    queryKey: ["popular-comparisons", city ?? "all", visitorArea],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (city) params.append("city", city);
      if (visitorArea) params.append("area", visitorArea);
      const query = params.size ? `?${params}` : "";
      return (await API.get(`/api/properties/popular-comparisons${query}`)).data;
    },
    staleTime: 5 * 60 * 1000,
  });

  const groups = data?.groups ?? NO_GROUPS;
  const { sectionRef, trackRef, ordered, overflows, playing, setPlaying, slide, handleTouch } =
    useAutoCarousel(groups);

  if (!groups.length) return null;
  const [heading, subtext] = HEADINGS[data.picked ? "picked" : data.popular ? "popular" : "similar"];

  const compare = async (key, properties) => {
    setOpening(key);
    const added = await addAllToCompare(properties);
    setOpening(null);
    if (!added) return;
    navigate("/compare");
    if (added.replaced) {
      toast(
        <span>
          Replaced your earlier list.
          <button
            type="button"
            className="site-toast__action"
            onClick={() => {
              setCompareList(added.replaced);
              toast.dismiss("compare");
            }}
          >
            Undo
          </button>
        </span>,
        { id: "compare", duration: 8000 }
      );
    }
  };

  return (
    <section ref={sectionRef} className="dfp-section" aria-labelledby="pcmp-heading">
      <div className="dfp-header">
        <div>
          <h2 id="pcmp-heading" className="dfp-heading">
            {heading}
            {city && <> in <span className="dfp-heading-city">{city}</span></>}
          </h2>
          <p className="dfp-subtext">
            {subtext}
          </p>
        </div>

        {overflows && (
          <div className="dfp-arrows">
            <button
              type="button"
              className="dfp-arrow"
              aria-label={playing ? "Pause sliding comparisons" : "Start sliding comparisons"}
              onClick={() => setPlaying((p) => !p)}
            >
              {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            </button>
            <button type="button" className="dfp-arrow" aria-label="Previous comparisons" onClick={() => slide(-1)}>
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
            <button type="button" className="dfp-arrow" aria-label="Next comparisons" onClick={() => slide(1)}>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <div
        className="dfp-cards pcmp-cards"
        role="list"
        aria-label="Comparisons"
        ref={trackRef}
        onPointerDown={handleTouch}
        onWheel={handleTouch}
      >
        {ordered.map(({ properties, compares }) => {
          const key = properties.map((p) => p._id).join("-");
          const names = properties.map(nameOf).join(", ");
          return (
            <div key={key} role="listitem" className="pcmp-card">
              {properties.map((p, i) => (
                <Link key={p._id} to={`/property/${p._id}`} className="pcmp-item">
                  <img
                    className="pcmp-img"
                    src={getOptimizedPropertyImage(p, { width: 480, height: 560 })}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    onError={(e) => { e.currentTarget.src = fallbackImg; }}
                  />
                  <span className="pcmp-place">
                    <MapPin size={12} aria-hidden="true" />
                    <span>{p.locality || p.city}</span>
                  </span>
                  <h3 className="pcmp-name">{nameOf(p)}</h3>
                  <p className="pcmp-price">
                    {bhkLabel(p.bhk, p.propertyType) && <span>{bhkLabel(p.bhk, p.propertyType)}</span>}
                    <strong>{p.price ? formatCurrencyShort(p.price) : "On request"}</strong>
                  </p>
                  {i > 0 && <span className="pcmp-vs" aria-hidden="true">VS</span>}
                </Link>
              ))}

              {compares ? (
                <span className="dfp-tag pcmp-count">
                  <Users size={12} aria-hidden="true" />
                  {compares} buyers
                </span>
              ) : null}
              <button
                type="button"
                className="pcmp-btn"
                onClick={() => compare(key, properties)}
                disabled={opening === key}
                aria-label={`Compare now: ${names}`}
              >
                <Scale size={16} aria-hidden="true" />
                {opening === key ? "Opening…" : "Compare now"}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default PopularComparisons;
