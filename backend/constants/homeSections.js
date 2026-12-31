// The rows on Home whose listings an admin can choose per location.
//   size:     how many the row shows (listings, or groups for comparisons)
//   group:    listings in one pick
//   cityWide: false when only visitors with an area see the row
// The admin page has its own copy: frontend-vite/src/features/admin/home/sections.js
export const HOME_SECTIONS = Object.freeze({
  featured: { size: 9, group: 1, cityWide: true },
  recent: { size: 3, group: 1, cityWide: true },
  comparisons: { size: 6, group: 3, cityWide: true },
  nearby: { size: 9, group: 1, cityWide: false },
});

// More than a row shows, so picks with later dates can be lined up
export const MAX_PICKS = 20;
