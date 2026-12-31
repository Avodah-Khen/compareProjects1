// Copies the frontend's cityAreas.json ({ city: [[area, lat, lng]] }) for
// services/spellingService.js and services/nearbyAreaService.js. Run after changing that file:
//   node scripts/syncAreaNames.js
import { copyFileSync } from 'node:fs';

copyFileSync(
  new URL('../../frontend-vite/src/database/cityAreas.json', import.meta.url),
  new URL('../constants/cityAreas.json', import.meta.url)
);
