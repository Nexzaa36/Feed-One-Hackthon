import express from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { ALLOWED_IMAGE_MIME_TYPES } from '../services/upload.service.js';
import * as uploadController from '../controllers/upload.controller.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: (env.maxImageSizeMb || 5) * 1024 * 1024,
    files: 3,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(String(file.mimetype || '').toLowerCase())) {
      const err = new Error('Only JPEG, PNG, and WebP food photos are allowed.');
      err.status = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

function handleMulterUpload(req, res, next) {
  upload.array('photos', 3)(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: `Each photo must be ${env.maxImageSizeMb || 5} MB or smaller.` });
      }
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({ error: 'Upload up to 3 photos under the photos field.' });
      }
      return res.status(400).json({ error: err.message || 'Image upload failed.' });
    }
    return res.status(err.status || 400).json({ error: err.message || 'Invalid image upload.' });
  });
}

router.post('/food', requireAuth, requireRole('donor', 'admin'), handleMulterUpload, uploadController.uploadFoodPhotos);
router.delete('/food/:id', requireAuth, requireRole('donor', 'admin'), uploadController.removeFoodPhoto);

export default router;
