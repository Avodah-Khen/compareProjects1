// SellPropertyFormComponents/property-form/PropertyAmenitiesSection.jsx
// Amenities, Facilities, Security — all multi-select checkbox grids.
// Uses a single reusable CheckboxGrid component to avoid code duplication.
// Below them, closed groups of extra amenities for the chosen property type.

import React, { useCallback } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import {
  amenitiesList,
  facilitiesList,
  securityList,
} from "../../../../assests/constants/propertyFormConstants";
import { featureGroupsFor } from "../../../listings/featureGroups";

// ── Reusable CheckboxGrid ──────────────────────────────────────────────────────
const CheckboxGrid = React.memo(({ fieldName, items, legend, label }) => {
  const { setValue, getValues, control } = useFormContext();
  const selected = useWatch({ control, name: fieldName }) || [];

  const toggle = useCallback(
    (itemName) => {
      const current = getValues(fieldName) || [];
      const next = current.includes(itemName)
        ? current.filter((v) => v !== itemName)
        : [...current, itemName];
      // shouldDirty keeps the form aware this field changed
      setValue(fieldName, next, { shouldDirty: true });
    },
    [fieldName, getValues, setValue]
  );

  return (
    <fieldset className="fieldset" aria-label={label}>
      {legend && <legend className="section-subtitle">{legend}</legend>}
      <div className="checkbox-grid">
        {items.map((item) => {
          const isSelected = selected.includes(item.name);
          return (
            <label
              key={item.name}
              className={`checkbox-card ${isSelected ? "checkbox-card--selected" : ""}`}
              // Keyboard accessible — label wraps input so clicking label toggles
            >
              <input
                type="checkbox"
                className="round-check"
                checked={isSelected}
                onChange={() => toggle(item.name)}
                // Not registered with RHF directly — setValue handles state
              />
              {item.icon && (
                <span className="checkbox-card__icon" aria-hidden="true">
                  {item.icon}
                </span>
              )}
              <span className="checkbox-card__label">{item.name}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
});

// ── Extra amenities by property type ───────────────────────────────────────────
const MoreFeatures = () => {
  const { control } = useFormContext();
  const [propertyType, furnishing, amenities, facilities] = useWatch({
    control,
    name: ["propertyType", "furnishing", "amenities", "facilities"],
  });
  const chosen = { amenities: amenities ?? [], facilities: facilities ?? [] };
  const groups = featureGroupsFor({ propertyType, furnishing });
  if (!groups.length) return <p className="field-hint">Choose a property type to see more amenities.</p>;

  return groups.map((g) => {
    const count = g.items.filter((item) => chosen[g.field].includes(item)).length;
    return (
      <details key={g.key} className="feature-group">
        <summary>
          {g.title}
          {count > 0 && <span className="feature-group__count">{count} selected</span>}
        </summary>
        <CheckboxGrid fieldName={g.field} items={g.items.map((name) => ({ name }))} label={g.title} />
      </details>
    );
  });
};

// ── Section ────────────────────────────────────────────────────────────────────
const PropertyAmenitiesSection = () => (
  <section aria-labelledby="amenities-section-title" className="form-section">
    <h3 id="amenities-section-title" className="section-title">
      Amenities &amp; Facilities
    </h3>

    <CheckboxGrid
      fieldName="amenities"
      items={amenitiesList}
      legend="Amenities"
    />

    <CheckboxGrid
      fieldName="facilities"
      items={facilitiesList}
      legend="Facilities"
    />

    <CheckboxGrid
      fieldName="security"
      items={securityList}
      legend="Security Features"
    />

    <MoreFeatures />
  </section>
);

export default React.memo(PropertyAmenitiesSection);