// features/developer-dashboard/property-form/roleConfig.js
// What the listing form asks each kind of poster. SellPropertyForm takes a
// `role` (a LISTED_BY value) and reads everything role-specific from here:
//
//   sections            which cards show, in order (ids from sectionConfig.js)
//   requiredFields      fields the dashboard checks before sending
//   showDeveloperFields developer/builder name and project name inputs. Only
//                       developer listings are grouped into project cards, so
//                       owners and agents aren't asked for them.
//   chooseListingType   For sale / For rent choice. Developers always sell
//                       (LISTING_TYPES_FOR in constants/listingRules.js).
//   floorsInDetails     ask for floors and possession in Property details, for
//                       a form without the Building and RERA sections
//
// The matching validation rules live in propertySchema.js (propertySchemas).
import { LISTED_BY } from "../../../constants/roles";
import { SECTIONS } from "./sectionConfig";
import { REQUIRED_FIELDS } from "../utils/developerDashPropertyHelpers";

const sectionsWithout = (...ids) => SECTIONS.filter((s) => !ids.includes(s.id));
const OWNER_DETAILS = ["totalFloors", "floor", "possessionStatus"];
const requiredWithout = (...fields) => REQUIRED_FIELDS.filter((f) => !fields.includes(f));

export const FORM_ROLES = Object.freeze({
  [LISTED_BY.DEVELOPER]: Object.freeze({
    sections: SECTIONS,
    requiredFields: REQUIRED_FIELDS,
    showDeveloperFields: true,
    chooseListingType: false,
  }),
  // Agents keep RERA and possession (the RERA number itself is optional).
  [LISTED_BY.AGENT]: Object.freeze({
    sections: SECTIONS,
    requiredFields: [...requiredWithout("developerName", "unitsAvailable"), "listingType"],
    showDeveloperFields: false,
    chooseListingType: true,
  }),
  // Owners sell or rent out one home: no RERA or Building section. Property
  // details asks them for the floors and possession instead (all optional).
  [LISTED_BY.OWNER]: Object.freeze({
    sections: sectionsWithout("building", "rera").map((s) =>
      s.id === "details" ? { ...s, fields: [...s.fields, ...OWNER_DETAILS] } : s
    ),
    floorsInDetails: true,
    requiredFields: [...requiredWithout("developerName", "unitsAvailable", "possessionStatus"), "listingType"],
    showDeveloperFields: false,
    chooseListingType: true,
  }),
});

// An unknown role falls back to the developer form, which is the strictest.
export const formRoleConfig = (role) => FORM_ROLES[role] ?? FORM_ROLES[LISTED_BY.DEVELOPER];
