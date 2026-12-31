import { heartListSchema } from '../validators/requestValidators.js';
import { heartPage } from '../services/shortlistService.js';

// The cards for homes saved without logging in. The browser keeps only the ids,
// so prices are always today's and removed listings drop out.
export const getGuestShortlist = async (req, res, next) => {
  try {
    const parsed = heartListSchema.safeParse(req.body ?? {});
    if (!parsed.success) return res.status(400).json({ message: 'propertyIds must be an array' });
    res.json(await heartPage(parsed.data.propertyIds, req.query));
  } catch (err) {
    next(err);
  }
};
