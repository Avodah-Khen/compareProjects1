import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, MapPin, Pause, Play, Plus, ShieldCheck, Star } from "lucide-react";

import CardHeart from "./CardHeart";
import "./DiscoverFeaturedProjects.css";

import API from "../../../api/api";
import { useCity } from "../../../contexts/CityContext";
import { useCompare } from "../../../contexts/CompareContext";
import { MAX_COMPARE } from "../../../hooks/useCompareList";
import useAutoCarousel from "../../../hooks/useAutoCarousel";

import { getOptimizedPropertyImage, fallbackImg } from "../../../utils/propertyHelpers";
import {
  bhkLabel,
  formatCurrency,
  formatCurrencyShort,
  formatAreaText,
  safeText,
} from "../../../utils/formatters";

// Home "Featured projects": a light section header (title with city, "Explore all"
// link) over an endless one-row carousel of photo cards, 3 in view on desktop.
// It moves by itself, by the header arrows or by a swipe. Hovering or focusing a card slides a white details sheet up over it
// (area, possession, price/sqft, Compare and "View property"). Enter/Space opens the sheet, Escape
// closes it, a click opens the property.
// With `nearby` it is the "Properties near {area}" row instead: any listing, nearest first, each
// project once. Hidden until the visitor shares a location.
// In both, what an admin picked for the visitor's area or city comes first (Admin > Home page).
const MAX_CARDS = 9;
const NEAR_FROM = 24; // listings read for the nearby row
const NO_PROJECTS = [];

// The list endpoint returns projects with their flats, cheapest first. The card needs one listing
// (its id opens the page, saves and compares), so it stands for the cheapest flat.
const toListing = (project) => {
  const unit = project.units?.[0];
  if (!unit) return project;
  const { value, unit: areaUnit } = unit.area ?? {};
  return {
    ...project,
    ...unit,
    pricePerSqft: areaUnit === "sqft" && value > 0 && unit.price > 0 ? Math.round(unit.price / value) : undefined,
  };
};

// By name and city: one project can be saved under two projectKeys
const onePerProject = (list) => {
  const seen = new Set();
  return list.filter((p) => {
    const key = p.projectName ? `${p.projectName}|${p.city}`.toLowerCase() : p._id;
    return !seen.has(key) && seen.add(key);
  });
};

const DiscoverFeaturedProjects = ({ nearby = false }) => {
  const { city, setCity, place } = useCity();
  const near = place?.near; // nearest projects first once the visitor shares a location
  const visitorArea = place?.title;
  const { addToCompare, compareList } = useCompare();

  const [hoveredId, setHoveredId] = useState(null);

  const navigate = useNavigate();
  const location = useLocation();

  // This is component-specific display logic, so it is reasonable
  // to keep it here rather than adding it to the global formatters file.
  const truncate = (text, max = 100) =>
    text?.length > max ? `${text.slice(0, max)}…` : text;

  // Cached, so Back to Home shows the row at once and the page doesn't jump
  const { data: projects = NO_PROJECTS } = useQuery({
    queryKey: ["home-projects", nearby ? "nearby" : "featured", city ?? "all", near, visitorArea],
    queryFn: async () => {
      const inCity = city ? `&city=${encodeURIComponent(city)}` : "";
      const inArea = visitorArea ? `&area=${encodeURIComponent(visitorArea)}` : "";
      const nearest = near ? `&near=${near}` : "";
      const [{ data }, picks] = await Promise.all([
        API.get(nearby
          ? `/api/properties?limit=${NEAR_FROM}&hasPhotos=true${inCity}${nearest}`
          : `/api/properties/featured?limit=${MAX_CARDS}${inCity}${nearest}${inArea}`),
        // Without the picks the row still has the nearest homes
        nearby ? API.get(`/api/properties/nearby-picks?${(inCity + inArea).slice(1)}`).catch(() => null) : null,
      ]);
      const list = Array.isArray(data) ? data : data?.properties || data?.data || [];
      if (!nearby) return list.slice(0, MAX_CARDS);
      const picked = Array.isArray(picks?.data) ? picks.data : [];
      return onePerProject([...picked, ...list]).map(toListing).slice(0, MAX_CARDS);
    },
    enabled: !nearby || Boolean(near),
    staleTime: 5 * 60 * 1000,
  });

  /*
   * Synchronize the city in the URL with CityContext.
   *
   * This allows a URL such as:
   * /?city=Mumbai
   *
   * to update the selected city.
   */
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const urlCity = params.get("city");

    if (urlCity && urlCity !== city) {
      setCity(urlCity);
    }
  }, [location.search, city, setCity]);

  const { sectionRef, trackRef, ordered, overflows, playing, setPlaying, slide, handleTouch } =
    useAutoCarousel(projects);

  const handleKeyDown = (e, propertyId) => {
    // Enter/Space on a button inside the card must press that button
    if (e.target !== e.currentTarget && e.key !== "Escape") return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setHoveredId(propertyId);
    } else if (e.key === "Escape") {
      setHoveredId(null);
    }
  };

  const handleCardClick = (propertyId) => {
    navigate(`/property/${propertyId}`);
  };

  /*
   * Nothing is rendered while loading or when there are no featured
   * projects available.
   */
  if (projects.length === 0 || (nearby && !near)) {
    return null;
  }

  const allHref = city ? `/properties?city=${encodeURIComponent(city)}` : "/properties";

  const headingId = nearby ? "dfp-near-heading" : "dfp-heading";
  const kind = nearby ? "nearby" : "featured";

  return (
    <section ref={sectionRef} className="dfp-section" aria-labelledby={headingId}>
      <div className="dfp-header">
        <div>
          <h2 id={headingId} className="dfp-heading">
            {nearby ? (
              <>
                Properties near <span className="dfp-heading-city">{place?.title}</span>
              </>
            ) : city ? (
              <>
                {projects[0].featured ? "Handpicked projects" : "Projects to explore"} in <span className="dfp-heading-city">{city}</span>
              </>
            ) : (
              "Premium properties, handpicked for you"
            )}
          </h2>
          <p className="dfp-subtext">
            {nearby
              ? "Homes in and around your area."
              : "Exclusive residential and commercial projects from India's most trusted developers."}
          </p>
        </div>

        <div className="dfp-controls">
          {overflows && (
            <div className="dfp-arrows">
              <button
                type="button"
                className="dfp-arrow"
                aria-label={playing ? "Pause automatic sliding" : "Start automatic sliding"}
                onClick={() => setPlaying((p) => !p)}
              >
                {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
              </button>
              <button
                type="button"
                className="dfp-arrow"
                aria-label={`Previous ${kind} projects`}
                onClick={() => slide(-1)}
              >
                <ArrowLeft size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="dfp-arrow"
                aria-label={`Next ${kind} projects`}
                onClick={() => slide(1)}
              >
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          )}
          <button
            type="button"
            className="dfp-cta"
            onClick={() => navigate(allHref)}
            aria-label={`Explore all projects, ${kind}`}
          >
            <span>Explore all<span className="dfp-cta-more"> projects</span></span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        className="dfp-cards"
        role="list"
        aria-label={nearby ? "Nearby property cards" : "Featured property cards"}
        ref={trackRef}
        onPointerDown={handleTouch}
        onWheel={handleTouch}
      >
        {ordered.map((property) => {
          const title = safeText(property.title, "Untitled Property");
          const price = formatCurrencyShort(property.price);
          const area = formatAreaText(property.area) || "On request";
          const pricePerSqft = property.pricePerSqft
            ? formatCurrency(property.pricePerSqft)
            : "Market price";
          const locality = safeText(property.locality, "Location on request");
          const propertyCity = safeText(property.city, "");
          const place = `${locality}${propertyCity ? `, ${propertyCity}` : ""}`;
          const isOpen = hoveredId === property._id;
          // addToCompare silently refuses duplicates and a full list, so the
          // button shows that state instead of a click that does nothing
          const inCompare = Boolean(compareList?.some((p) => p._id === property._id));
          const compareFull = !inCompare && (compareList?.length ?? 0) >= MAX_COMPARE;
          const imageUrl = getOptimizedPropertyImage(property, { width: 800, height: 450 });

          // Most useful first: the hover sheet shows the first three (see CSS)
          const facts = [
            ["Area", area],
            ["Possession", safeText(property.possessionStatus, "TBA")],
            ["Price / sqft", pricePerSqft],
            ["Developer", safeText(property.developerName, "Reputed Developer")],
            ["Type", safeText(property.propertyType, "Residential")],
            ["RERA", property.reraNumber ? "Approved" : "Applied"],
          ];

          return (
            <article
              key={property._id}
              className={`dfp-card${isOpen ? " is-open" : ""}`}
              role="listitem"
              tabIndex={0}
              onMouseEnter={() => setHoveredId(property._id)}
              onMouseLeave={() => setHoveredId(null)}
              onFocus={() => setHoveredId(property._id)}
              onBlur={(e) => {
                // keep the sheet open while focus moves to its own button
                if (!e.currentTarget.contains(e.relatedTarget)) setHoveredId(null);
              }}
              onKeyDown={(e) => handleKeyDown(e, property._id)}
              onClick={() => handleCardClick(property._id)}
              aria-label={`${title} in ${place}`}
            >
              <img
                className="dfp-card-img"
                src={imageUrl}
                alt={`${title} property view`}
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  e.currentTarget.src = fallbackImg;
                }}
              />

              <div className="dfp-card-tags" aria-hidden="true">
                {!nearby && property.featured && (
                  <span className="dfp-tag dfp-tag--featured">
                    <Star size={12} aria-hidden="true" />
                    Featured
                  </span>
                )}
                <span className={`dfp-tag${property.reraNumber ? " dfp-tag--rera" : ""}`}>
                  {property.reraNumber && <ShieldCheck size={12} aria-hidden="true" />}
                  {property.reraNumber ? "RERA approved" : "RERA applied"}
                </span>
              </div>

              <CardHeart propertyId={property._id} name={title} />

              {/* Name, place and price on the light fade at the left of the photo */}
              <div className="dfp-card-overlay" aria-hidden="true">
                <span className="dfp-card-location">
                  <MapPin size={14} aria-hidden="true" />
                  {place}
                </span>
                <h3 className="dfp-card-title">{title}</h3>
                <p className="dfp-card-price">
                  {bhkLabel(property.bhk, property.propertyType) ? `${bhkLabel(property.bhk, property.propertyType)} · ` : ""}
                  From <strong>{price}</strong>
                </p>
                <span className="dfp-card-arrow">
                  <ArrowRight size={18} aria-hidden="true" />
                </span>
              </div>

              {/* Details sheet: slides up over the photo on hover / focus */}
              <div
                className={`dfp-glance${isOpen ? " dfp-glance--active" : ""}`}
                role="region"
                aria-label="Property details"
                aria-hidden={!isOpen}
              >
                <div className="dfp-glance-header">
                  <div className="dfp-glance-heading">
                    <span className="dfp-glance-title">{title}</span>
                    <span className="dfp-glance-sub">
                      <MapPin size={12} aria-hidden="true" />
                      {place}
                    </span>
                  </div>
                  <span className="dfp-glance-price">{price}</span>
                </div>

                <dl className="dfp-glance-grid">
                  {facts.map(([label, value]) => (
                    <div key={label} className="dfp-glance-item">
                      <dt className="dfp-glance-label">{label}</dt>
                      <dd className="dfp-glance-value">{value}</dd>
                    </div>
                  ))}
                </dl>

                {property.description && (
                  <p className="dfp-glance-desc">{truncate(property.description, 100)}</p>
                )}

                <div className="dfp-glance-actions">
                  <button
                    type="button"
                    className="dfp-glance-compare"
                    tabIndex={isOpen ? 0 : -1}
                    aria-disabled={inCompare || compareFull}
                    title={
                      compareFull
                        ? `You can compare up to ${MAX_COMPARE} properties. Remove one first.`
                        : undefined
                    }
                    onClick={(e) => {
                      e.stopPropagation(); // not the card's click
                      if (inCompare) return;
                      addToCompare(property); // says so when the list is full
                    }}
                  >
                    {inCompare ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                    {inCompare ? "Added" : compareFull ? `Full (${MAX_COMPARE})` : "Compare"}
                  </button>

                  <button
                    type="button"
                    className="dfp-glance-cta"
                    tabIndex={isOpen ? 0 : -1}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCardClick(property._id);
                    }}
                    aria-label={`View details for ${title}`}
                  >
                    View property
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};

export default React.memo(DiscoverFeaturedProjects);
