//routes/adminRoutes.js
import express from 'express';
const router = express.Router(); 

import protect from '../middleware/protect.js';
import isAdmin from '../middleware/isAdmin.js';
import { adminActionLimiter } from '../middleware/rateLimiters.js';
import * as adminController from '../controllers/adminController.js';
import * as agentAdminController from '../controllers/agentAdminController.js';
import * as developerAdminController from '../controllers/developerAdminController.js';
import * as broadcastController from '../controllers/broadcastController.js';
import * as homePicksController from '../controllers/homePicksController.js';
import { getSupportMessages, resolveSupportMessage } from '../controllers/supportMessageController.js';

router.use(adminActionLimiter);

// GET /api/admin/properties
router.get('/properties', protect, isAdmin, adminController.getProperties);    //used in AdminDasboard.js

// GET /api/admin/properties/counts - per-status counts for the pending badge
router.get('/properties/counts', protect, isAdmin, adminController.getStatusCounts);

router.get("/cities", protect, isAdmin, adminController.getCities);            //used in AdminDasboard.js
router.get("/localities", protect, isAdmin, adminController.getLocalities);    //used in AdminDasboard.js

// GET full property details by ID
router.get('/property/:id', protect, isAdmin, adminController.getDeveloperDetails); //used in AdminDasboard.js

// PUT /api/admin/approve/:id
router.put('/approve/:id', protect, isAdmin, adminController.approveProperty);    //used in AdminDasboard.js

// PUT /api/admin/reject/:id
router.put('/reject/:id', protect, isAdmin, adminController.rejectProperty);   //used in AdminDasboard.js

// "Verified" mark on a live listing, on or off
router.put('/verify/:id', protect, isAdmin, adminController.verifyProperty);

// PUT /api/admin/bulk-approve, /bulk-reject - checkbox bulk actions in AdminDashboard
router.put('/bulk-approve', protect, isAdmin, adminController.bulkApproveProperties);
router.put('/bulk-reject', protect, isAdmin, adminController.bulkRejectProperties);

// Agent applications: list by status, then approve / reject / suspend
router.get('/agents', protect, isAdmin, agentAdminController.getAgents);
router.put('/agents/:id/:action', protect, isAdmin, agentAdminController.reviewAgent);

// Developer accounts: list, create, new password, deactivate / reactivate
router.get('/developers', protect, isAdmin, developerAdminController.getDevelopers);
router.post('/developers', protect, isAdmin, developerAdminController.addDeveloper);
router.post('/developers/:id/password', protect, isAdmin, developerAdminController.resetPassword);
router.put('/developers/:id/active', protect, isAdmin, developerAdminController.setActive);
router.get('/password-requests', protect, isAdmin, developerAdminController.getPasswordRequests);
router.put('/password-requests/:id/resolve', protect, isAdmin, developerAdminController.resolvePasswordRequest);
router.get('/support-messages', protect, isAdmin, getSupportMessages);
router.put('/support-messages/:id/resolve', protect, isAdmin, resolveSupportMessage);

// Which listings the Home rows show, by location
router.get('/home-picks', protect, isAdmin, homePicksController.getPicks);
router.put('/home-picks', protect, isAdmin, homePicksController.savePicks);
router.get('/home-picks/places', protect, isAdmin, homePicksController.getPlaces);
router.get('/home-picks/listings', protect, isAdmin, homePicksController.findListings);

// Messages to everyone, and the audit list of personal ones
router.get('/broadcasts', protect, isAdmin, broadcastController.getBroadcasts);
router.get('/broadcasts/audience', protect, isAdmin, broadcastController.getAudience);
router.post('/broadcasts', protect, isAdmin, broadcastController.createBroadcast);
router.put('/broadcasts/:id/cancel', protect, isAdmin, broadcastController.cancelBroadcast);
router.post('/broadcasts/test', protect, isAdmin, broadcastController.sendTest);
router.get('/notifications', protect, isAdmin, broadcastController.getPersonalNotifications);

export default router;
