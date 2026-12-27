// features/listings/featureGroups.js
// Amenities the listing form offers on top of the basic lists, by property type.
// The mobile app offers the same ones (its src/utils/webListing.js): change both.
//
// field: where the choices are saved ("amenities" or "facilities").
// furnished: only offered when the property is furnished.
const HOMES = ["Flats/Apartments", "Villa"];
const RESIDENTIAL = [...HOMES, "Plot"];
const OFFICE = ["Office Space"];
const RETAIL = ["Shop/Showroom"];
const INDUSTRIAL = ["Industrial Warehouse/Godown", "Industrial Building"];
const COMMERCIAL_BUILT = [...OFFICE, ...RETAIL, ...INDUSTRIAL];
const COMMERCIAL = [...COMMERCIAL_BUILT, "Commercial Land"];

export const FEATURE_GROUPS = [
  { key: "society", title: "Building and society", field: "amenities", types: RESIDENTIAL, items: [
    "Lift", "Service Lift", "Intercom", "Society Office", "Maintenance Staff", "Biometric Entry", "Refuge Area"] },
  { key: "recreation", title: "Recreation", field: "amenities", types: RESIDENTIAL, items: [
    "Indoor Games", "Children's Play Area", "Jogging Track", "Yoga/Meditation Area", "Multipurpose Hall", "Party Lawn",
    "Amphitheatre", "Senior Citizen Area", "Sports Turf", "Spa / Sauna"] },
  { key: "outdoor", title: "Outdoor spaces", field: "amenities", types: RESIDENTIAL, items: [
    "Landscaped Garden", "Open Space", "Rooftop Garden", "Rooftop Amenities", "Walking Track", "Pet Park", "Water Body / Fountain"] },
  { key: "parking", title: "Parking", field: "amenities", types: RESIDENTIAL, items: [
    "Open Parking", "Stack Parking", "Puzzle Parking", "EV Charging Station", "Visitor Parking", "Two Wheeler Parking"] },
  { key: "home", title: "Inside the home", field: "amenities", types: HOMES, items: [
    "Balcony", "Private Terrace", "Modular Kitchen", "False Ceiling", "Chimney", "Piped Gas", "Servant Room",
    "Solar Power", "Solar Water Heater", "Bath Tub", "Home Automation"] },
  { key: "water", title: "Water and utilities", field: "amenities", types: RESIDENTIAL, items: [
    "24x7 Water Supply", "Borewell", "Municipal Water Supply", "Water Storage", "Sewage Treatment Plant", "Rain Water Harvesting"] },
  { key: "flooring", title: "Flooring and walls", field: "facilities", types: HOMES, items: [
    "Vitrified Flooring", "Marble Flooring", "Ceramic Flooring", "Mosaic Tiles", "Wooden Flooring", "Gypsum Walls",
    "Brick / Concrete Walls", "Wooden Wall Panels"] },
  { key: "homeFurnishing", title: "Furnishings", field: "facilities", types: HOMES, furnished: true, items: [
    "Sofa", "Bed", "TV Unit", "Wardrobe", "Cupboard", "TV", "Fridge", "Microwave Oven", "Washing Machine", "Water Purifier",
    "Gas Stove", "Kitchen Cabinets", "Dining Table", "Fans", "Lights", "Geyser"] },
  { key: "infra", title: "Building", field: "amenities", types: COMMERCIAL_BUILT, items: [
    "Lift", "Service Lift", "Central AC", "Fire Alarm", "Visitor Management", "Reception / Lobby",
    "Disabled Access / Ramp", "Refuge Area", "Facility Management"] },
  { key: "office", title: "Office", field: "amenities", types: OFFICE, items: [
    "Conference Room", "Private Cabin", "Director Cabin", "Open Workstations", "Reception Area", "False Ceiling", "Pantry",
    "Storage Room", "Balcony", "Terrace", "IT Infrastructure", "Male / Female Washrooms", "Private Washroom",
    "Common Washroom", "Housekeeping"] },
  { key: "retail", title: "Shop and showroom", field: "amenities", types: [...RETAIL, "Commercial Land"], items: [
    "Main Road Facing", "Corner Property", "Glass Frontage", "Display Windows", "Signage Space", "High Street Retail",
    "Mall Location", "Double Height Ceiling", "Mezzanine Floor", "High Footfall Location", "Shutter / Rolling Door",
    "Dedicated Customer Parking"] },
  { key: "warehouse", title: "Warehouse and industrial", field: "amenities", types: INDUSTRIAL, items: [
    "Loading Dock", "High Ceiling", "Industrial Flooring", "Goods Lift", "Truck / Container Access", "Sprinkler System"] },
  { key: "utilities", title: "Utilities", field: "amenities", types: COMMERCIAL, items: [
    "24x7 Water Supply", "Municipal Water Supply", "Three Phase Power", "Solar Power"] },
  { key: "officeFurnishing", title: "Furnishings", field: "facilities", types: [...OFFICE, ...RETAIL], furnished: true, items: [
    "Workstations", "Air Conditioning", "Water Filter", "Fans", "Lights", "Chairs", "Desks", "File Cabinets"] },
];

const EXTRAS = new Set(FEATURE_GROUPS.flatMap((g) => g.items));
const isFurnished = (furnishing) => Boolean(furnishing) && furnishing !== "Unfurnished";

export const featureGroupsFor = ({ propertyType, furnishing }) =>
  FEATURE_GROUPS.filter((g) => g.types.includes(propertyType) && (!g.furnished || isFurnished(furnishing)));

// The choices to save: extras offered for another property type (a sofa, after the flat became
// a plot) are left out. What the listing was saved with stays while its type is the same.
export const keptFeatures = (field, form, saved = {}) => {
  const offered = new Set(featureGroupsFor(form).flatMap((g) => g.items));
  const sameProperty = saved.propertyType === form.propertyType && (saved.furnishing || "") === (form.furnishing || "");
  return (form[field] ?? []).filter(
    (item) => !EXTRAS.has(item) || offered.has(item) || (sameProperty && saved[field]?.includes(item))
  );
};
