// features/listings/recordView.js
import API from "../../api/api";

const seen = new Set(); // once per listing until the page is reloaded

/** Counts a visit to a listing's page. The poster sees the total on the listing's card. */
export const recordView = (id) => {
  if (!id || seen.has(id)) return;
  seen.add(id);
  // Only a counter: a failure must never disturb the buyer
  API.post(`/api/properties/${id}/view`).catch(() => {});
};
