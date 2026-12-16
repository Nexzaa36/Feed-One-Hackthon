import { saveFoodPhotoUploads, deleteFoodUpload } from '../services/upload.service.js';

export async function uploadFoodPhotos(req, res, next) {
  try {
    const files = Array.isArray(req.files) ? req.files : [];
    const captureSource = req.body?.capture_source || req.body?.captureSource || 'gallery';
    const captureTimestamp = req.body?.capture_timestamp || req.body?.captureTimestamp || null;

    const images = await saveFoodPhotoUploads({
      files,
      userId: req.user.id,
      captureSource,
      captureTimestamp,
    });

    return res.status(201).json({
      images,
      notice: 'Photos show the donor-provided appearance of food. They do not guarantee freshness, hygiene or allergen safety.',
    });
  } catch (err) {
    return next(err);
  }
}

export async function removeFoodPhoto(req, res, next) {
  try {
    const result = await deleteFoodUpload({
      uploadIdOrPublicId: req.params.id,
      userId: req.user.id,
      userRole: req.user.role,
    });

    if (!result.ok) {
      return res.status(result.status || 400).json({ error: result.error });
    }

    return res.json({ message: 'Food photo deleted.' });
  } catch (err) {
    return next(err);
  }
}
