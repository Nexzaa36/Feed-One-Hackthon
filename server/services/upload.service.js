import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { FoodUpload } from '../models/FoodUpload.js';
import { FoodListing } from '../models/FoodListing.js';
import { AuditLog } from '../models/AuditLog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const LOCAL_UPLOADS_DIR = path.resolve(__dirname, '../uploads');

export const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

export function isCloudinaryConfigured() {
  return Boolean(env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret);
}

export function detectImageSignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }
  // WEBP: RIFF....WEBP
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'webp';
  }
  return null;
}

export async function processAndStripImage(buffer, mimeType) {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(String(mimeType || '').toLowerCase())) {
    const err = new Error('Only JPEG, PNG, and WebP food photos are allowed.');
    err.status = 400;
    throw err;
  }

  const maxBytes = (env.maxImageSizeMb || 5) * 1024 * 1024;
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > maxBytes) {
    const err = new Error(`Image size must be between 1 byte and ${env.maxImageSizeMb || 5} MB.`);
    err.status = 400;
    throw err;
  }

  const sig = detectImageSignature(buffer);
  if (!sig) {
    const err = new Error('Invalid image file signature. Upload an authentic JPEG, PNG, or WebP photo.');
    err.status = 400;
    throw err;
  }

  let metadata;
  try {
    metadata = await sharp(buffer).metadata();
  } catch {
    const err = new Error('Corrupted or unreadable image file.');
    err.status = 400;
    throw err;
  }

  if (!metadata || !['jpeg', 'png', 'webp'].includes(metadata.format)) {
    const err = new Error('Unsupported decoded image format.');
    err.status = 400;
    throw err;
  }

  // .rotate() honors EXIF orientation, and omitting .withMetadata() strips all EXIF/GPS metadata.
  const { data, info } = await sharp(buffer)
    .rotate()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });

  return {
    buffer: data,
    width: info.width,
    height: info.height,
    sizeBytes: info.size,
  };
}

function uploadBufferToCloudinary(buffer, publicId) {
  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
    secure: true,
  });

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'secondserve/food',
        public_id: publicId,
        resource_type: 'image',
        format: 'webp',
      },
      (error, result) => {
        if (error) return reject(error);
        return resolve(result);
      }
    );
    stream.end(buffer);
  });
}

export function serializeFoodUpload(doc) {
  return {
    id: String(doc._id),
    imageUrl: doc.imageUrl,
    image_url: doc.imageUrl,
    storagePublicId: doc.storagePublicId,
    storage_public_id: doc.storagePublicId,
    storageProvider: doc.storageProvider,
    captureSource: doc.captureSource,
    capture_source: doc.captureSource,
    captureTimestamp: doc.captureTimestamp ? new Date(doc.captureTimestamp).toISOString() : null,
    capture_timestamp: doc.captureTimestamp ? new Date(doc.captureTimestamp).toISOString() : null,
    uploadedAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    uploaded_at: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    width: doc.width || null,
    height: doc.height || null,
    sizeBytes: doc.sizeBytes || null,
    label: doc.captureSource === 'camera' ? 'Camera capture' : 'Gallery upload',
  };
}

export async function saveFoodPhotoUploads({ files = [], userId, captureSource = 'gallery', captureTimestamp = null }) {
  if (!Array.isArray(files) || files.length === 0) {
    const err = new Error('Please choose at least one food photo to upload.');
    err.status = 400;
    throw err;
  }
  if (files.length > 3) {
    const err = new Error('A maximum of 3 photos can be uploaded per listing.');
    err.status = 400;
    throw err;
  }

  const normalizedSource = captureSource === 'camera' ? 'camera' : 'gallery';
  let parsedCaptureTimestamp = null;
  if (normalizedSource === 'camera' && captureTimestamp) {
    const dt = new Date(captureTimestamp);
    if (!Number.isNaN(dt.getTime()) && dt.getTime() <= Date.now() + 5 * 60 * 1000) {
      parsedCaptureTimestamp = dt;
    }
  }

  const createdDocs = [];
  const useCloudinary = isCloudinaryConfigured();
  if (!useCloudinary) {
    await fs.mkdir(LOCAL_UPLOADS_DIR, { recursive: true });
  }

  for (const file of files) {
    const processed = await processAndStripImage(file.buffer, file.mimetype);
    const idToken = crypto.randomBytes(12).toString('hex');

    let storagePublicId;
    let imageUrl;
    let storageProvider;

    if (useCloudinary) {
      const uploaded = await uploadBufferToCloudinary(processed.buffer, `food_${idToken}`);
      storagePublicId = uploaded.public_id;
      imageUrl = uploaded.secure_url;
      storageProvider = 'cloudinary';
    } else {
      const filename = `food_${idToken}.webp`;
      await fs.writeFile(path.join(LOCAL_UPLOADS_DIR, filename), processed.buffer);
      storagePublicId = `local/${filename}`;
      imageUrl = `/uploads/${filename}`;
      storageProvider = 'local_disk';
    }

    const doc = await FoodUpload.create({
      uploadedBy: userId,
      storagePublicId,
      imageUrl,
      storageProvider,
      captureSource: normalizedSource,
      captureTimestamp: parsedCaptureTimestamp,
      width: processed.width,
      height: processed.height,
      sizeBytes: processed.sizeBytes,
    });

    await AuditLog.create({
      actorId: userId,
      eventType: 'food_image_uploaded',
      metadata: {
        uploadId: String(doc._id),
        storageProvider,
        captureSource: normalizedSource,
        sizeBytes: processed.sizeBytes,
      },
    });

    createdDocs.push(serializeFoodUpload(doc));
  }

  return createdDocs;
}

export async function deleteFoodUpload({ uploadIdOrPublicId, userId, userRole }) {
  const query = /^[a-f\d]{24}$/i.test(String(uploadIdOrPublicId))
    ? { _id: uploadIdOrPublicId }
    : { storagePublicId: String(uploadIdOrPublicId) };

  const doc = await FoodUpload.findOne(query);
  if (!doc) {
    return { ok: false, status: 404, error: 'Uploaded food photo not found.' };
  }

  if (String(doc.uploadedBy) !== String(userId) && userRole !== 'admin') {
    return { ok: false, status: 403, error: 'You are not authorized to delete this food photo.' };
  }

  if (doc.attachedListingId) {
    const listing = await FoodListing.findById(doc.attachedListingId).select('status images');
    if (listing && listing.status === 'active' && (listing.images?.length || 0) <= 1) {
      return { ok: false, status: 400, error: 'Active listings must keep at least one food photo.' };
    }
  }

  if (doc.storageProvider === 'cloudinary' && isCloudinaryConfigured()) {
    cloudinary.config({
      cloud_name: env.cloudinaryCloudName,
      api_key: env.cloudinaryApiKey,
      api_secret: env.cloudinaryApiSecret,
      secure: true,
    });
    await cloudinary.uploader.destroy(doc.storagePublicId).catch(() => null);
  } else if (doc.storageProvider === 'local_disk' && doc.storagePublicId.startsWith('local/')) {
    const filename = path.basename(doc.storagePublicId.slice('local/'.length));
    await fs.unlink(path.join(LOCAL_UPLOADS_DIR, filename)).catch(() => null);
  }

  await FoodUpload.deleteOne({ _id: doc._id });

  await AuditLog.create({
    actorId: userId,
    eventType: 'food_image_deleted',
    listingId: doc.attachedListingId || null,
    metadata: {
      uploadId: String(doc._id),
      storageProvider: doc.storageProvider,
    },
  });

  return { ok: true };
}
