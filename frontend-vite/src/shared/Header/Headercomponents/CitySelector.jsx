//frontend-vite/src/shared/Header/Headercomponents/CitySelector.jsx
import { useState, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";

import { Search, MapPin, ChevronDown, LocateFixed, RotateCw } from "lucide-react";
import { TOP_SELECTOR_CITIES } from "../../../database/citySelectorData";
import { useHoverMenu } from "../hooks/useHoverMenu";
import { rememberCityChosen, useDetectLocation } from "../hooks/useDetectLocation";
import { useCity, DEFAULT_CITY } from "../../../contexts/CityContext";
import CitySuggestions from "./CitySuggestions";
import LocationPrompt from "./LocationPrompt";
import "./CitySelector.css";

/**
 * CitySelector component allows users to select a city from a dropdown list,
 * search cities and areas with suggestions while typing, or reset the selection.
 * It updates the URL parameters when a city is selected on the properties page.
 */
 export default function CitySelector() {
  const navigate = useNavigate();
  const location = useLocation();

  // Open/close shared with the other header menus: hover on desktop, click/tap
  // toggles, Escape / outside click close it. panelRef is left out on purpose:
  // its auto-placement would shift this dropdown off its trigger.
  const { open, close, toggle, rootRef, rootProps } = useHoverMenu();
  const [search, setSearch] = useState("");
  const inputRef = useRef(null);

  // Context for managing selected city
  const { city, setCity, place, setPlace } = useCity();

  const applyCity = useCallback((selectedCity) => {
    setCity(selectedCity);      // still update context (for non-Properties pages)
    close();
    setSearch("");

    // If already on /properties, push city into URL so the page reacts immediately
    if (location.pathname === "/properties") {
      const params = new URLSearchParams(location.search);
      if (selectedCity) {
        params.set("city", selectedCity);
      } else {
        params.delete("city");
      }
      params.delete("locality"); // stale locality from old city
      navigate(`/properties?${params.toString()}`, { replace: true });
    }
  }, [setCity, navigate, location, close]);

  // Starts by itself only on Home, and never over a link that names a city
  const { detect, detecting, cancel, prompt, closePrompt } = useDetectLocation({
    onCity: applyCity,
    onBlocked: close,
    autoStart: location.pathname === "/" && !new URLSearchParams(location.search).has("city"),
  });

  /**
   * A city picked by hand replaces the detected address
   */
  const handleSelectCity = useCallback((selectedCity) => {
    cancel();
    rememberCityChosen(true);
    setPlace(null);
    applyCity(selectedCity);
  }, [cancel, setPlace, applyCity]);

  /**
   * Reset city selection
   */
  const handleResetCity = useCallback(() => {
    handleSelectCity(DEFAULT_CITY);
  }, [handleSelectCity]);

  /**
   * A suggested place becomes the location, as if it was detected; a city is
   * selected; an area known only by name opens its listings
   */
  const handlePick = (item) => {
    if (item.near) {
      cancel();
      setPlace({ title: item.title, city: item.city, near: item.near, picked: true });
      applyCity(item.city);
      return;
    }
    if (!item.localities) {
      handleSelectCity(item.city);
      return;
    }
    cancel();
    rememberCityChosen(true);
    setPlace(null);
    setCity(item.city);
    close();
    setSearch("");
    // On the listings page the other filters stay
    const params = new URLSearchParams(location.pathname === "/properties" ? location.search : "");
    params.set("city", item.city);
    params.delete("locality");
    item.localities.forEach((name) => params.append("locality", name));
    navigate(`/properties?${params.toString()}`);
  };

  const openMenu = () => {
    toggle();
    // Focus the search only on click: on hover it would keep the menu
    // open (useHoverMenu stays open while focus is inside).
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const detected = place && !place.picked && !detecting ? place : null;

  return (
    <div className="city-anchor">
      <div className="city-wrapper" ref={rootRef} {...rootProps}>
        {/* Trigger */}
        <button
          className={`city-trigger${detecting ? " is-locating" : ""}`}
          aria-busy={detecting}
          title={place?.title || city} // long names are cut with "…"
          onClick={openMenu}
          aria-expanded={open}
          aria-haspopup="listbox"
        >
          <span className="city-trigger-pin" aria-hidden="true"><MapPin size={16} /></span>
          {/* key: a new name slides in */}
          <span className="city-trigger-label" key={detecting && !place ? "locating" : place?.title || city}>
            {detecting && !place ? "Locating…" : place?.title || city || DEFAULT_CITY}
          </span>
          <ChevronDown size={16} className="city-trigger-chevron" aria-hidden="true" />
        </button>

        {/* Dropdown */}
        {open && (
          <div className="city-dropdown" role="listbox">
            {/* Search */}
            <div className="city-search">
              <Search size={16} />
              <input
                type="text"
                placeholder="Type a city, area or road"
                aria-label="Search city, area or road"
                autoComplete="off"
                value={search}
                onChange={(e) => {
                  cancel(); // typing means choosing by hand
                  setSearch(e.target.value);
                }}
                onKeyDown={(e) => {
                  // Enter takes the first suggestion
                  if (e.key === "Enter") rootRef.current?.querySelector(".city-suggestion")?.click();
                }}
                ref={inputRef}
              />
            </div>

            {search.trim() && <CitySuggestions term={search.trim()} selectedCity={city} onPick={handlePick} />}

            <button type="button" className={`city-locate${detecting ? " is-locating" : ""}`} onClick={() => detect()} disabled={detecting}>
              <span className="city-locate-icon" aria-hidden="true"><LocateFixed size={18} /></span>
              <span className="city-locate-text" aria-live="polite">
                {detected && <small>Your current location</small>}
                <strong>{detecting ? "Finding your location…" : detected?.title ?? "Use my current location"}</strong>
                {detecting && <span className="city-locate-skeleton" />}
                {detected && <small>{[...new Set([detected.road, detected.city])].filter((name) => name && name !== detected.title).join(", ")}</small>}
              </span>
              {detected && <RotateCw size={16} className="city-locate-refresh" aria-label="Update" />}
            </button>

            {/* Actions */}
            {city !== DEFAULT_CITY && (
              <div className="city-actions">
                <button className="reset-btn" onClick={handleResetCity}>
                  Reset to {DEFAULT_CITY}
                </button>
              </div>
            )}

            {/* Cities */}
            <p className="city-title">Top cities</p>

            <div className="city-grid">
              {TOP_SELECTOR_CITIES.map(({ name, icon: Icon }) => (
                <button
                  key={name}
                  className="city-item"
                  onClick={() => handleSelectCity(name)}
                  role="option"
                  aria-selected={city === name}
                >
                  <div className="city-icon">
                    <Icon size={24} strokeWidth={1.5} />
                  </div>
                  <span>{name}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Outside the menu's root, or hovering it would open the menu */}
      {prompt && !open && (
        <LocationPrompt
          key={prompt.mode} {...prompt}
          onAllow={() => detect()}
          onChoose={() => { closePrompt(); openMenu(); }}
          onClose={closePrompt}
        />
      )}
    </div>
  );
}
