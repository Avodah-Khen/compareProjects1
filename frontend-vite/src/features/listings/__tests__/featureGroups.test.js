import { describe, expect, it } from "vitest";
import { featureGroupsFor, keptFeatures } from "../featureGroups";

const FLAT = { propertyType: "Flats/Apartments", furnishing: "Furnished" };
const keys = (form) => featureGroupsFor(form).map((g) => g.key);

describe("extra amenities by property type", () => {
  it("offers furnishings only for a furnished property", () => {
    expect(keys(FLAT)).toContain("homeFurnishing");
    expect(keys({ ...FLAT, furnishing: "Unfurnished" })).not.toContain("homeFurnishing");
    expect(keys({ propertyType: "Plot" })).toEqual(["society", "recreation", "outdoor", "parking", "water"]);
    expect(keys({ propertyType: "" })).toEqual([]);
  });

  it("drops extras of another property type, but nothing else", () => {
    const chosen = { amenities: ["Gym", "Lift", "Modular Kitchen", "Sea view"] };
    expect(keptFeatures("amenities", { ...FLAT, ...chosen })).toEqual(chosen.amenities);
    expect(keptFeatures("amenities", { propertyType: "Plot", ...chosen })).toEqual(["Gym", "Lift", "Sea view"]);
  });

  it("keeps what an older listing was saved with while its type is the same", () => {
    const saved = { propertyType: "Commercial Land", amenities: ["Lift"] };
    expect(keptFeatures("amenities", { propertyType: "Commercial Land", furnishing: "", amenities: ["Lift"] }, saved)).toEqual(["Lift"]);
    expect(keptFeatures("amenities", { propertyType: "Industrial Building", amenities: ["Loading Dock", "Pantry"] }, saved)).toEqual(["Loading Dock"]);
  });
});
