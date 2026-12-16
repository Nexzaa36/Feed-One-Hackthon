import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { signAuthToken } from '../middleware/auth.middleware.js';

export async function registerUser({ name, email, password, role, organization = '', campusLocation = 'library' }) {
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
  if (updates.dietaryPreferences !== undefined) allowed.dietaryPreferences = updates.dietaryPreferences;
  if (updates.allergenRestrictions !== undefined) allowed.allergenRestrictions = updates.allergenRestrictions;

  const user = await User.findByIdAndUpdate(userId, { $set: allowed }, { new: true, runValidators: true });
  if (!user) {
    const err = new Error('User not found.');
    err.status = 404;
    throw err;
  }
  return user.toSafeObject();
}
