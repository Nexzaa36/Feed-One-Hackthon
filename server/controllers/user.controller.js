import {
  getUserProfile,
  provisionDeliveryPartner,
  setDeliveryPartnerApproval,
  updateUserProfile,
} from '../services/auth.service.js';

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

export async function provisionPartner(req, res, next) {
  try {
    const user = await provisionDeliveryPartner(req.user.id, req.validatedBody);
    return res.status(201).json({ user });
  } catch (err) {
    return next(err);
  }
}

export async function updatePartnerApproval(req, res, next) {
  try {
    const user = await setDeliveryPartnerApproval(req.user.id, req.params.id, req.validatedBody.approval);
    return res.json({ user });
  } catch (err) {
    return next(err);
  }
}
