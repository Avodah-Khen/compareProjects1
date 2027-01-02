// src/constants/media.js
//
// Limits and names for the photos and brochure posted with a listing.
// Keep in sync with backend/constants/media.js: the server enforces the same
// limits again, so a change here alone only changes what the form allows.
import { LISTED_BY } from "./roles";

// The areas a photo can show, in the order the form offers them. The API also
// accepts older ones (exterior, floor_plan…); the form shows those as "Other".
export const PHOTO_CATEGORIES = Object.freeze([
  { id: "living_room", label: "Hall" },
  { id: "bedroom", label: "Bedroom" },
  { id: "kitchen", label: "Kitchen" },
  { id: "bathroom", label: "Bathroom" },
  { id: "balcony", label: "Balcony" },
  { id: "other", label: "Other" },
]);

export const MAX_PHOTOS = 30;

// Developers need this many photos (cover included) to post a listing.
export const MIN_DEVELOPER_PHOTOS = 6;

/** Different photos on a listing, the cover included. */
export const photoCount = ({ coverImage, galleryImages } = {}) =>
  new Set([coverImage?.url, ...(galleryImages ?? []).map((p) => p?.url)].filter(Boolean)).size;

/** Photos this poster must have. An older listing being edited (`saved`) keeps at least what it had. */
export const minPhotosFor = (role, saved = null) => {
  if (role !== LISTED_BY.DEVELOPER) return 0;
  return saved ? Math.min(MIN_DEVELOPER_PHOTOS, photoCount(saved)) : MIN_DEVELOPER_PHOTOS;
};

export const tooFewPhotos = (min) => `Add at least ${min} ${min === 1 ? "photo" : "photos"}`;

// The photo the poster picks
export const PHOTO_INPUT_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PHOTO_INPUT_MAX_BYTES = 20 * 1024 * 1024;
export const PHOTO_MIN_WIDTH = 600;
export const PHOTO_MIN_HEIGHT = 400;

// The two files made from it in the browser and uploaded
export const PHOTO_LARGE_EDGE = 1600;
export const PHOTO_THUMB_EDGE = 400;
export const PHOTO_LARGE_MAX_BYTES = 1.5 * 1024 * 1024;
export const PHOTO_THUMB_MAX_BYTES = 200 * 1024;

export const BROCHURE_MAX_BYTES = 10 * 1024 * 1024;

// Owners sell one home; brochures are for developers' projects and agents.
export const canAddBrochure = (role) => role !== LISTED_BY.OWNER;

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
/** The video id in a YouTube watch, short, embed or youtu.be link; null for anything else. */
export const youtubeVideoId = (value) => {
  try {
    const { protocol, hostname, pathname, searchParams } = new URL(value);
    if (protocol !== "https:") return null;
    const host = hostname.replace(/^(www|m)\./, "");
    let id = null;
    if (host === "youtu.be") id = pathname.slice(1);
    else if (host === "youtube.com" && pathname === "/watch") id = searchParams.get("v");
    else if (host === "youtube.com") id = pathname.match(/^\/(?:embed|shorts)\/([^/]+)$/)?.[1];
    return id && YOUTUBE_ID.test(id) ? id : null;
  } catch {
    return null;
  }
};
