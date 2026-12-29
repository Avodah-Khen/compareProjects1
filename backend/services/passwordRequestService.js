// services/passwordRequestService.js
//
// "Forgot password?" requests from developers, for the admin's Developers tab.
import PasswordResetRequest from '../models/PasswordResetRequest.js';
import User from '../models/User.js';
import { USER_ROLES } from '../constants/roles.js';

const OPEN = { status: { $ne: 'resolved' } };
const lastDigits = (phone) => String(phone ?? '').replace(/\D/g, '').slice(-10);

/** Open requests, newest first, each with the developer it names (null when there is none). */
export const listOpenRequests = async (limit = 50) => {
  const [requests, total] = await Promise.all([
    PasswordResetRequest.find(OPEN).select('username phone note createdAt').sort({ createdAt: -1 }).limit(limit).lean(),
    PasswordResetRequest.countDocuments(OPEN),
  ]);
  const developers = await User.find({
    username: { $in: requests.map((r) => r.username.toLowerCase()) },
    role: { $in: [USER_ROLES.DEVELOPER, USER_ROLES.LEGACY_DEVELOPER] },
  }).select('username displayName phone isActive').lean();
  const byUsername = new Map(developers.map((d) => [d.username, d]));

  const data = requests.map((r) => {
    const developer = byUsername.get(r.username.toLowerCase()) ?? null;
    // Anyone can type a username: the admin has to see when the number isn't the one we hold.
    const phoneMatches = Boolean(developer?.phone) && lastDigits(developer.phone) === lastDigits(r.phone);
    return { ...r, developer, phoneMatches };
  });
  return { data, total };
};

/** @returns {Promise<boolean>} false when there is no such request */
export const resolveRequest = async (id) =>
  Boolean(await PasswordResetRequest.findByIdAndUpdate(id, { $set: { status: 'resolved' } }).select('_id').lean());
