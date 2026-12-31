// routes/propertyRoutes.js

import express from 'express';
import protect from '../middleware/protect.js';
import isDeveloper from '../middleware/isDeveloper.js';
import { developerListingOwner } from '../middleware/listingOwner.js';
import { searchProperties } from '../controllers/searchController.js';
import {
  searchLimiter,
  addPropertyLimiter,
  readLimiter,
  publicLimiter,
  developerActionLimiter,
  mediaSignLimiter,
} from '../middleware/rateLimiters.js';
import { signUploads } from '../controllers/mediaController.js';
import {
  getFilterOptions,
  getPropertiesByType, 
  getLocalitiesByCity,
  getFeaturedProperties,
  getRecentProperties, getNearbyPicks,
  getPopularComparisons,
  getRelatedProperties,
  getProjectUnits,
  getDevelopers,
  getAllApprovedProperties,
  getPropertyById,
  recordPropertyView,
  addProperty,
  getMyProperties,
  updateProperty,
  deleteProperty,
} from '../controllers/propertyController.js';
import { getNearby } from '../controllers/nearbyController.js';
import { getGuestShortlist } from '../controllers/shortlistController.js';

const router = express.Router();

// ── Public – filter meta / dropdowns ──────────────────────────
router.get('/filters', publicLimiter, getFilterOptions); //filtervalues for filterpanel dropdowns
router.get('/developers', publicLimiter, getDevelopers); // developer names for the filter panel (?q=)
router.get('/localities-by-type', publicLimiter, getPropertiesByType); // footer

// ── Public – curated / discovery ──────────────────────────────
router.get('/featured', readLimiter, getFeaturedProperties);//homepage hero
router.get('/recent', readLimiter, getRecentProperties);//Recently added  homepage 
router.get('/nearby', readLimiter, getNearby);//homes in the areas around a search, and which filter to change when it finds few
router.get('/nearby-picks', readLimiter, getNearbyPicks);//picked listings for "Properties near you" on Home
router.post('/shortlist', readLimiter, getGuestShortlist);//cards for the homes a visitor saved in the browser; reads only
router.get('/popular-comparisons', readLimiter, getPopularComparisons);//groups of three listings for Home, website and app
router.get('/search', searchLimiter, searchProperties);//Full-text search — used by ExpandableSearchBar.same limiter can be reused* on any search surface; it's keyed per-IP.

// ── Protected – developer CRUD (admin tokens are deliberately excluded here —
// admins review listings via /api/admin/*, they don't submit their own) ─────
// Owners/agents use the same handlers via /api/customers/listings.
router.post('/add', protect, isDeveloper, developerListingOwner, addPropertyLimiter, addProperty);
router.post('/media/sign', protect, isDeveloper, developerListingOwner, mediaSignLimiter, signUploads);//Upload links for listing photos/brochure
router.get('/my-properties', protect, isDeveloper, developerListingOwner, developerActionLimiter, getMyProperties);//Fetch the logged-in developer's own properties
router.put('/update/:id', protect, isDeveloper, developerListingOwner, developerActionLimiter, updateProperty);
router.delete('/delete/:id', protect, isDeveloper, developerListingOwner, developerActionLimiter, deleteProperty);

// ── Public – parameterised routes ─────────────────────────────
//parameterised routes are
router.get('/', readLimiter, getAllApprovedProperties);//Paginated + filtered approved listings — properties page
router.get('/localities/:city', publicLimiter, getLocalitiesByCity);//FiltePanel dropdowns
router.get('/related/:id', publicLimiter, getRelatedProperties);//Related properties in the Property page
router.get('/project-units/:id', publicLimiter, getProjectUnits);//Other BHK/area configs of the same project, for the Property page's config switcher
router.get('/:id', publicLimiter, getPropertyById);//used in propertyPage to show singular property
router.post('/:id/view', publicLimiter, recordPropertyView);//counts a visit to the property page

export default router;

/**
 * /my-properties Fetch the logged-in developer's own properties (all statuses).
 *
 * HOW THE DASHBOARD LINKING WORKS:
 *   - User._id (ObjectId) is stored in the JWT when logging in
 *   - protect.js does User.findById(decoded.id) → req.user._id is an ObjectId
 *   - addProperty stores userId = req.user._id on each Property document
 *   - This query finds all Properties where property.userId === user._id
 *   - DevPropertyList renders the result — no extra linking step needed
 *   - The user._id and property._id are DIFFERENT ObjectIds;
 *     what joins them is property.userId = user._id
 */

