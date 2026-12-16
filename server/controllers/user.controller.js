import { getUserProfile, updateUserProfile } from '../services/auth.service.js';

export async function getMe(req, res, next) {
  try {
    const user = await getUserProfile(req.user.id);
    return res.json({ user });
  } catch (err) {
    return next(err);
  }
}

export async function patchMe(req, res, next) {
  try {
    const user = await updateUserProfile(req.user.id, req.validatedBody);
    return res.json({ user });
  } catch (err) {
    return next(err);
  }
}
