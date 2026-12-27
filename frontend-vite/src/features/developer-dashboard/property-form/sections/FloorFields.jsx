// sections/FloorFields.jsx
// Total floors and the unit's floor. Shown in Building, or in Property details
// for owners. Hidden for a property type without them (a Plot, FORM-08).

import { useFormContext } from "react-hook-form";
import { useTypeFields } from "../hooks/useTypeFields";

const FloorFields = () => {
  const {
    register,
    formState: { errors },
  } = useFormContext();
  const { skips } = useTypeFields();
  if (skips("totalFloors") && skips("floor")) return null;

  return (
    <div className="form-row">
      {!skips("totalFloors") && (
      <div className="form-col">
        <label htmlFor="totalFloors">Total Floors in Building</label>
        <input
          id="totalFloors"
          {...register("totalFloors")}
          type="number"
          min="1"
          placeholder="e.g. 25"
          inputMode="numeric"
        />
        {errors.totalFloors && (
          <span className="field-error" role="alert">{errors.totalFloors.message}</span>
        )}
      </div>
      )}

      {!skips("floor") && (
      <div className="form-col">
        <label htmlFor="floor">Unit Floor</label>
        <input
          id="floor"
          {...register("floor")}
          type="text"
          placeholder="e.g. 12, Ground or B1"
          aria-invalid={errors.floor ? "true" : undefined}
        />
        {errors.floor && (
          <span className="field-error" role="alert">{errors.floor.message}</span>
        )}
      </div>
      )}
    </div>
  );
};

export default FloorFields;
