import { registerUser, loginUser, getUserProfile } from '../services/auth.service.js';
import { setAuthCookie, clearAuthCookie } from '../middleware/auth.middleware.js';

export async function register(req, res, next) {
  try {
    const { token, user } = await registerUser(req.validatedBody);
    setAuthCookie(res, token);
    return res.status(201).json({ token, user });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { token, user } = await loginUser(req.validatedBody);
    setAuthCookie(res, token);
    return res.json({ token, user });
  } catch (err) {
    return next(err);
  }
}

export async function logout(_req, res) {
  clearAuthCookie(res);
  return res.json({ message: 'Signed out successfully.' });
}

export async function me(req, res, next) {
  try {
    const user = await getUserProfile(req.user.id);
    return res.json({ user });
  } catch (err) {
    return next(err);
  }
}
