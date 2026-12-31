// Shimmering placeholders for the Properties page. In the main bundle (App.jsx shows the
// page one while the page's own code downloads), so it doesn't import the page's CSS.
import "./PropertyListSkeleton.css";

/** One shimmering bar. `onDark`: for the navy banner. */
export const Shimmer = ({ width, height, round = false, onDark = false }) => (
  <span className={`shimmer${round ? " shimmer--round" : ""}${onDark ? " shimmer--dark" : ""}`} style={{ width, height }} aria-hidden="true" />
);

/** Same shape as PropertyCard: photo | details | price and buttons. */
export function PropertyCardSkeletons({ count = 6 }) {
  return Array.from({ length: count }, (_, i) => (
    <div key={i} className="pl-skeleton" data-testid="property-skeleton" aria-hidden="true">
      <div className="pl-skeleton__layout">
        <div className="pl-skeleton__photo"><Shimmer width="100%" height="100%" /></div>
        <div className="pl-skeleton__details">
          <Shimmer width="25%" height={14} />
          <Shimmer width="65%" height={22} />
          <Shimmer width="45%" height={14} />
          <Shimmer width="80%" height={14} />
          <div className="pl-skeleton__row">
            <Shimmer width={150} height={32} round />
            <Shimmer width={150} height={32} round />
          </div>
        </div>
        <div className="pl-skeleton__side">
          <Shimmer width={110} height={26} />
          <div className="pl-skeleton__buttons">
            <Shimmer height={40} round />
            <Shimmer height={40} round />
          </div>
        </div>
      </div>
    </div>
  ));
}

/** The whole page, while its code downloads. */
export default function PropertiesPageSkeleton() {
  return (
    <div className="pl-page">
      <p className="pl-status" role="status">Loading properties…</p>
      <div className="pl-page__banner">
        <Shimmer width="min(220px, 60%)" height={28} onDark />
        <Shimmer width="min(280px, 80%)" height={16} onDark />
      </div>
      <div className="pl-page__layout">
        <div className="pl-page__filters" aria-hidden="true">
          <Shimmer width="50%" height={24} />
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="pl-page__filter">
              <Shimmer width="40%" height={16} />
              <Shimmer width="100%" height={40} round />
            </div>
          ))}
        </div>
        <div className="pl-page__main">
          <div className="pl-page__bar"><Shimmer height="100%" round /></div>
          <div className="pl-page__list"><PropertyCardSkeletons /></div>
        </div>
      </div>
    </div>
  );
}
