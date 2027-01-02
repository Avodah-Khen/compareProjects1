// frontend-vite/src/pages/Properties/PropertiesPageComponets/BudgetFilter/BudgetFilter.jsx
import React from "react";
// Shared ₹ formatter (also used by filters.schema.js for the Budget chip text) — using it
// here too instead of a local formatPrice avoids duplicate lakh/crore logic and the
// react-refresh lint error that came from exporting a non-component helper from this file.
import { formatCurrencyShort } from "../../../../utils/formatters";
import SelectMenu from "../../../../shared/SelectMenu/SelectMenu";
import "./BudgetFilter.css";

/**
 * Price ladder in ₹ (shared by both the dropdowns and the slider), built from
 * [step, up to] pairs.
 * index 0        -> no minimum ("Min")
 * last index     -> no maximum ("Max")
 */
const makeLadder = (ranges) => {
  const steps = [0];
  ranges.forEach(([step, upTo]) => {
    for (let v = steps.at(-1) + step; v <= upTo; v += step) steps.push(v);
  });
  steps.push(Infinity);
  const last = steps.length - 1;
  const labelFor = (i) => (i === 0 ? "Min" : i === last ? "Max" : formatCurrencyShort(steps[i]));
  const options = steps.map((_, i) => ({ value: i, label: labelFor(i) }));
  return { steps, last, labelFor, minOptions: options.slice(0, last), maxOptions: options.slice(1) };
};

// Sale prices: 5L steps up to 1Cr, then 25L steps up to 5Cr.
const SALE_LADDER = makeLadder([[500000, 10000000], [2500000, 50000000]]);
// Monthly rents: 5K steps up to 1L, then 25K steps up to 5L.
const RENT_LADDER = makeLadder([[5000, 100000], [25000, 500000]]);

// price -> ladder index. A price that isn't a ladder step (a shared link, or a
// value read from typed search text such as "under 72 lakh") snaps to the nearest
// step that still covers it: a minimum rounds down, a maximum rounds up. The
// control therefore never shows "Any" while a real limit is applied.
const minIndexOf = ({ steps, last }, price) => {
  if (price == null) return 0;
  let i = 0;
  while (i + 1 < last && steps[i + 1] <= price) i += 1;
  return i;
};

const maxIndexOf = ({ steps, last }, price) => {
  if (price == null) return last;
  const i = steps.findIndex((step) => step >= price);
  // index 0 is the "Min" slot, which the max dropdown doesn't offer
  return i === -1 ? last : Math.max(i, 1);
};

const BudgetFilter = ({ value, onChange, onDone, isRent = false }) => {
  const ladder = isRent ? RENT_LADDER : SALE_LADDER;
  const { steps, last, labelFor } = ladder;
  const minIdx = minIndexOf(ladder, value?.min);
  const maxIdx = maxIndexOf(ladder, value?.max);

  // Emit null when nothing is constrained, so the parent can treat it as "no filter"
  const emit = (lo, hi) => {
    const min = lo === 0 ? null : steps[lo];
    const max = hi === last ? null : steps[hi];
    onChange(min == null && max == null ? null : { min, max });
  };

  // The minimum can't be the last slot (that is "Max", Infinity) and the maximum
  // can't be slot 0 (that is "Min", ₹0): neither dropdown offers them, and the
  // sliders must not produce them either, or the URL gets priceMin=Infinity /
  // priceMax=0 and the list goes empty. Both sliders keep the full 0..last range
  // so the thumbs stay aligned with the fill; being controlled, a thumb dragged
  // past the limit snaps back to the nearest allowed step.
  const setMin = (i) => emit(Math.min(i, maxIdx, last - 1), maxIdx);
  const setMax = (i) => emit(minIdx, Math.max(i, minIdx, 1));

  const pct = (i) => (i / last) * 100;

  return (
    <div className="budget-filter">
      {/* Dropdowns */}
      <div className="bf-selects">
        <SelectMenu
          className="bf-select"
          label="Minimum budget"
          options={ladder.minOptions}
          value={minIdx}
          onChange={setMin}
        />

        <span className="bf-to">to</span>

        <SelectMenu
          className="bf-select"
          label="Maximum budget"
          options={ladder.maxOptions}
          value={maxIdx}
          onChange={setMax}
        />
      </div>

      {/* Dual slider — two native ranges stacked on one track */}
      <div className="bf-slider">
        <div className="bf-track" />
        <div
          className="bf-track-fill"
          style={{ left: `${pct(minIdx)}%`, right: `${100 - pct(maxIdx)}%` }}
        />
        <input
          type="range"
          className="bf-range bf-range--min"
          min={0}
          max={last}
          step={1}
          value={minIdx}
          onChange={(e) => setMin(Number(e.target.value))}
          aria-label="Minimum budget slider"
        />
        <input
          type="range"
          className="bf-range bf-range--max"
          min={0}
          max={last}
          step={1}
          value={maxIdx}
          onChange={(e) => setMax(Number(e.target.value))}
          aria-label="Maximum budget slider"
        />
      </div>

      <div className="bf-footer">
        <span className="bf-readout">
          {minIdx === 0 && maxIdx === last
            ? "Any budget"
            : `${labelFor(minIdx)} – ${labelFor(maxIdx)}`}
        </span>
        {onDone && (
          <button type="button" className="bf-done" onClick={onDone}>
            Done
          </button>
        )}
      </div>
    </div>
  );
};

export default React.memo(BudgetFilter);