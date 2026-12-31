// services/customerAccountService.js
//
// A customer deletes their own account (Settings, website and app).
import AreaAlert from '../models/AreaAlert.js';
import BroadcastReceipt from '../models/BroadcastReceipt.js';
import Customer from '../models/Customer.js';
import Device from '../models/Device.js';
import Property from '../models/Property.js';
import customerAdminFire from '../config/firebaseAdmin.js';
import { OWNER_MODEL } from '../constants/roles.js';
import { invalidatePropertyCaches } from '../utils/propertyCache.js';

/**
 * The profile goes last: until then a step that fails can be tried again, because
 * protectCustomer still finds the account.
 * Kept: notifications (the audit trail, no contact details) and enquiries, which
 * belong to the CRM (compare-crm).
 * @returns {Promise<number>} how many listings were removed
 */
export const deleteCustomerAccount = async ({ _id, firebaseUid }) => {
  const recipient = { recipientId: _id, recipientModel: OWNER_MODEL.CUSTOMER };
  const { deletedCount } = await Property.deleteMany({ userId: _id, ownerModel: OWNER_MODEL.CUSTOMER });
  if (deletedCount) invalidatePropertyCaches(); // now, in case a later step fails
  await Promise.all([Device.deleteMany(recipient), BroadcastReceipt.deleteMany(recipient), AreaAlert.deleteMany({ customerId: _id })]);
  await customerAdminFire.auth().deleteUser(firebaseUid).catch((err) => {
    if (err.code !== 'auth/user-not-found') throw err; // gone already: an earlier try got this far
  });
  await Customer.deleteOne({ _id });
  return deletedCount;
};
