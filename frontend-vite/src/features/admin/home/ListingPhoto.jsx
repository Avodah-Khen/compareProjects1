import { fallbackImg, getOptimizedImageUrl, handleImageError } from "../../../utils/propertyHelpers";

// Decorative: the listing's name is always next to it.
export default function ListingPhoto({ listing, width = 160, height = 120 }) {
  const url = listing.coverImage?.url || listing.coverImage?.thumbnail;
  const src = url ? getOptimizedImageUrl(url, { width, height }) : fallbackImg;
  return (
    <img
      className="hpk-photo" alt="" loading="lazy" decoding="async"
      src={src} onError={url ? handleImageError(url) : undefined}
    />
  );
}
