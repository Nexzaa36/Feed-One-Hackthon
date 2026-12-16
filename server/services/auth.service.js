import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { signAuthToken } from '../middleware/auth.middleware.js';
import { recordAudit } from './audit.service.js';

export async function registerUser({
  name,
  email,
  password,
  role,
  organization = '',
  campusLocation = 'library',
  phone = '',
  contactSharingConsent = false,
}) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    const err = new Error('An account with this email already exists.');
    err.status = 409;
    throw err;
  }

  const passwordHash = await bcrypt.hash(String(password), 10);
  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    passwordHash,
    role,
    organization: String(organization || '').trim(),
    campusLocation: String(campusLocation || 'library').trim(),
    phone: String(phone || '').trim(),
    phoneVerificationStatus: 'unverified',
    contactSharingConsent: Boolean(contactSharingConsent),
  });

  const safeUser = user.toSafeObject();
  const token = signAuthToken(user);
  return { token, user: safeUser };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (!user || !user.isActive) {
    const err = new Error('Invalid email or password.');
    err.status = 401;
    throw err;
  }

  const valid = await bcrypt.compare(String(password), user.passwordHash);
  if (!valid) {
    const err = new Error('Invalid email or password.');
    err.status = 401;
    throw err;
  }

  const safeUser = user.toSafeObject();
  const token = signAuthToken(user);
  return { token, user: safeUser };
}

export async function getUserProfile(userId) {
  const user = await User.findById(userId);
  if (!user) {
    const err = new Error('User not found.');
    err.status = 404;
    throw err;
  }
  return user.toSafeObject();
}

export async function updateUserProfile(userId, updates) {
  const allowed = {};
  if (updates.name !== undefined) allowed.name = updates.name;
  if (updates.organization !== undefined) allowed.organization = updates.organization;
  if (updates.campusLocation !== undefined) allowed.campusLocation = updates.campusLocation;
  if (updates.phone !== undefined) {
    allowed.phone = updates.phone;
    allowed.phoneVerificationStatus = 'unverified';
  }
  if (updates.contactSharingConsent !== undefined) {
    allowed.contactSharingConsent = updates.contactSharingConsent;
  }
  if (updates.dietaryPreferences !== undefined) allowed.dietaryPreferences = updates.dietaryPreferences;
  if (updates.allergenRestrictions !== undefined) allowed.allergenRestrictions = updates.allergenRestrictions;

  const user = await User.findByIdAndUpdate(userId, { $set: allowed }, { returnDocument: 'after', runValidators: true });
  if (!user) {
    const err = new Error('User not found.');
    err.status = 404;
    throw err;
  }
  return user.toSafeObject();
}

export async function provisionDeliveryPartner(adminId, { name, email, password, phone, organization = '' }) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    const err = new Error('An account with this email already exists.');
    err.status = 409;
    throw err;
  }
  const passwordHash = await bcrypt.hash(String(password), 10);
  const partner = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    passwordHash,
    role: 'delivery_partner',
    phone: String(phone).trim(),
    organization: String(organization || 'Campus Delivery Fleet').trim(),
    deliveryPartnerApproval: 'approved',
    contactSharingConsent: true,
  });

  await recordAudit({
    actorId: adminId,
    eventType: 'delivery_partner_provisioned',
    metadata: { partnerId: String(partner._id), approval: 'approved' },
  });

  return partner.toSafeObject();
}

export async function setDeliveryPartnerApproval(adminId, partnerUserId, approval) {
  const partner = await User.findOneAndUpdate(
    { _id: partnerUserId, role: 'delivery_partner' },
    { $set: { deliveryPartnerApproval: approval } },
    { returnDocument: 'after' }
  );
  if (!partner) {
    const err = new Error('Delivery partner account not found.');
    err.status = 404;
    throw err;
  }
  await recordAudit({
    actorId: adminId,
    eventType: 'delivery_partner_provisioned',
    metadata: { partnerId: String(partner._id), approval },
  });
  return partner.toSafeObject();
}
