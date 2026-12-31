//routes/customerActivityRoutes.js
import { compareListSchema, heartListSchema } from '../validators/requestValidators.js';
import express from 'express';
import mongoose from 'mongoose';
const router = express.Router();

import protectCustomer from '../middleware/protectCustomer.js';
import Customer from '../models/Customer.js';
import Property from '../models/Property.js';
import { customerActionLimiter } from '../middleware/rateLimiters.js';
import logger from '../utils/logger.js';
import { safeErrorMeta } from '../utils/safeError.js';
import { withoutExactSpotForIndividuals } from '../constants/propertyProjections.js';
import { MAX_HEART_PROPERTIES, addHearts, heartPage, reorderByIds } from '../services/shortlistService.js';

router.use(customerActionLimiter);

// Everything the /compare page tabs and frontend compareScoring.js read. Safe to be
// wide: the compare list is capped at 4 docs, fetched by _id.
const COMPARE_PROPERTY_FIELDS = [
  'title developerName listedBy featured coverImage galleryImages',
  'price emiStarts propertyType propertyGroup bhk area',
  'possessionStatus reraApproved reraNumber reraDate availableFrom',
  'amenities facilities security',
  'bathrooms balconies parkings floor totalFloors wing tower phase',
  'furnishing facing ageOfProperty unitsAvailable',
  'state city locality pincode address landmarks mapLink showExactLocation',
  'metadata.analytics.popularityScore metadata.moderation.verifiedAt',
].join(' ');

router.get('/my-activity', protectCustomer, async (req, res) => {
  try {
    // heartProperties/compareProperties on the customer doc are just ids —
    // reading them unpopulated is cheap and gives us the total count and the
    // page slice without ever fetching more Property docs than one page needs.
    const customer = await Customer.findById(req.customer._id)
      .select('heartProperties compareProperties')
      .lean();

    const [hearts, compareDocs] = await Promise.all([
      heartPage(customer.heartProperties, req.query),
      Property.find({ _id: { $in: customer.compareProperties }, status: 'approved' })
        .select(COMPARE_PROPERTY_FIELDS)
        .lean(),
    ]);

    res.json({
      success: true,
      // Full, unpopulated id list — cheap, and used app-wide (e.g. the heart
      // icon on any property card) to know "is this property saved?" without
      // depending on which page of the Shortlist tab happens to be loaded.
      heartedIds: customer.heartProperties.map(String),
      // heartProperties: only this page, with the card's fields. heartPagination.
      ...hearts,
      compareProperties: reorderByIds(customer.compareProperties, compareDocs).map(withoutExactSpotForIndividuals),
    });
  } catch (err) {
    logger.error('My activity error', safeErrorMeta(err));
    res.status(500).json({ message: 'Server error' });
  }
});

// Homes a visitor saved in the browser before logging in
router.post('/hearts', protectCustomer, async (req, res) => {
  try {
    const parsed = heartListSchema.safeParse(req.body ?? {});
    if (!parsed.success) return res.status(400).json({ message: 'propertyIds must be an array' });
    res.json({ success: true, ...(await addHearts(req.customer._id, parsed.data.propertyIds)) });
  } catch (err) {
    logger.error('Add hearts error', safeErrorMeta(err));
    res.status(500).json({ message: 'Server error' });
  }
});

// Toggle save property- favorite
router.post('/toggle-heart/:propertyId', protectCustomer, async (req, res) => {
  try {
    const { propertyId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(propertyId)) {
      return res.status(400).json({ message: 'Invalid property ID' });
    }

    // Check if already hearted using the ID from middleware
    const existing = await Customer.findOne({
      _id: req.customer._id,
      heartProperties: propertyId,
    });
 
    const update = existing
      ? { $pull: { heartProperties: propertyId } }
      : { $addToSet: { heartProperties: propertyId } };  // $addToSet prevents duplicates

    const updated = await Customer.findOneAndUpdate(
      {
        _id: req.customer._id,
        // Only enforced on the add path. Checked atomically in the same
        // query (rather than a separate read-then-write) so two concurrent
        // adds can't both slip past a plain length check.
        ...(existing ? {} : { $expr: { $lt: [{ $size: '$heartProperties' }, MAX_HEART_PROPERTIES] } }),
      },
      update,
      { new: true }
    ).select('heartProperties');

    if (!updated) {
      if (!existing) {
        return res.status(400).json({ message: `You can only save up to ${MAX_HEART_PROPERTIES} properties.` });
      }
      return res.status(404).json({ message: 'Customer not found' });
    }

    res.json({
      success: true,
      isHearted: !existing,
      // Just ids, not populated — this fires on every heart-click anywhere in
      // the app, and all a caller needs is to update its "is this hearted?"
      // state, not a full property payload. The Shortlist tab gets full
      // property data from GET /my-activity instead.
      heartedIds: updated.heartProperties.map(String),
    });

  } catch (err) {
    logger.error('Toggle heart error', safeErrorMeta(err));
    res.status(500).json({ message: 'Server error' });
  }
});


// Toggle save property- compare
// router.post('/toggle-compare/:propertyId', protectCustomer, async (req, res) => {
router.put('/compare', protectCustomer, async (req, res) => {
  try {
    const parsed = compareListSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ message: 'propertyIds must be an array' });
    }

    const validIds = parsed.data.propertyIds;

    const updated = await Customer.findByIdAndUpdate(
      req.customer._id,
      { compareProperties: validIds }, // <-- matches schema field name
      { new: true, runValidators: true }
    ).populate({
      path: 'compareProperties',
      select: COMPARE_PROPERTY_FIELDS,
      // Never return pending/rejected/hidden listings, even for guessed ids.
      match: { status: 'approved' },
    });

    res.json({
      success: true,
      // populate leaves null where match didn't pass. toJSON() is what
      // res.json would call anyway; the redaction needs a plain object.
      compareProperties: updated.compareProperties
        .filter(Boolean)
        .map((doc) => withoutExactSpotForIndividuals(doc.toJSON())),
    });
  } catch (err) {
    logger.error('Compare sync error', safeErrorMeta(err));
    res.status(500).json({ message: 'Server error' });
  }
});



export default router;
