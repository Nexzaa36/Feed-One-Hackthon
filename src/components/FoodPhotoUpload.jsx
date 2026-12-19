import { useRef, useState } from 'react';
import { Camera, ImagePlus, Loader2, RefreshCw, ShieldAlert, Trash2, UploadCloud } from 'lucide-react';
import { api } from '../services/api';
import { api, getAssetUrl } from '../services/api';

const MAX_IMAGES = 3;
const MAX_SIZE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

export function formatUploadedAgo(isoDate) {
  if (!isoDate) return 'Uploaded just now';
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 60000));
  if (diffMin < 1) return 'Uploaded just now';
  if (diffMin === 1) return 'Uploaded 1 minute ago';
  if (diffMin < 60) return `Uploaded ${diffMin} minutes ago`;
  const hrs = Math.floor(diffMin / 60);
  return `Uploaded ${hrs}h ago`;
}

export default function FoodPhotoUpload({ images = [], onChange }) {
  const galleryInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');

  const handleFiles = async (fileList, captureSource) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    const remainingSlots = MAX_IMAGES - images.length;
    if (remainingSlots <= 0) {
      setUploadError('Maximum 3 photos allowed per food listing.');
      return;
    }

    const selected = incoming.slice(0, remainingSlots);
    for (const file of selected) {
      if (!ACCEPTED_TYPES.has(file.type.toLowerCase())) {
        setUploadError('Only JPEG, PNG, and WebP photos are supported.');
        return;
      }
      if (file.size > MAX_SIZE_BYTES) {
        setUploadError(`"${file.name}" exceeds the 5 MB image size limit.`);
        return;
      }
    }

    setUploadError('');
    setUploading(true);
    setProgress(10);
    try {
      const res = await api.uploadFoodPhotos(selected, {
        captureSource,
        captureTimestamp: captureSource === 'camera' ? new Date().toISOString() : null,
        onProgress: (pct) => setProgress(pct),
      });
      const nextImages = [...images, ...(res.images || [])].slice(0, MAX_IMAGES);
      onChange(nextImages);
    } catch (err) {
      setUploadError(err.message || 'Unable to upload photo.');
    } finally {
      setUploading(false);
      setProgress(0);
      if (galleryInputRef.current) galleryInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const handleRemove = async (img) => {
    setUploadError('');
    try {
      if (img.id) {
        await api.deleteFoodPhoto(img.id);
      }
    } catch {
      // Remove from draft even if temporary asset already expired
    }
    onChange(images.filter((item) => item.storagePublicId !== img.storagePublicId));
  };

  const handleRetake = async (img) => {
    await handleRemove(img);
    cameraInputRef.current?.click();
  };

  return (
    <div className="space-y-3 rounded-2xl border border-emerald-950/15 bg-[#F8FAF5] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-[#102A1C]">
            Real Food Photos <span className="text-[#EF4444]">*</span>{' '}
            <span className="font-normal text-emerald-900/65">({images.length}/3 uploaded)</span>
          </p>
          <p className="text-[11px] text-emerald-900/65">
            Upload at least 1 real photo (JPEG/PNG/WebP, max 5 MB each). EXIF/GPS metadata is stripped automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={uploading || images.length >= MAX_IMAGES}
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#102A1C] px-3 py-2 text-xs font-semibold text-[#BDF567] hover:bg-[#15803D] hover:text-white disabled:opacity-45 cursor-pointer"
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            Camera Capture
          </button>
          <button
            type="button"
            disabled={uploading || images.length >= MAX_IMAGES}
            onClick={() => galleryInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-950/15 bg-white px-3 py-2 text-xs font-semibold text-[#102A1C] hover:bg-[#DCFCE7]/50 disabled:opacity-45 cursor-pointer"
          >
            <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            Gallery Upload
          </button>
        </div>
      </div>

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={(e) => handleFiles(e.target.files, 'camera')}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={(e) => handleFiles(e.target.files, 'gallery')}
        className="hidden"
      />

      {images.length < MAX_IMAGES && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFiles(e.dataTransfer.files, 'gallery');
          }}
          onClick={() => !uploading && galleryInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') galleryInputRef.current?.click();
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
            dragActive
              ? 'border-[#15803D] bg-[#DCFCE7]/50'
              : 'border-emerald-950/15 bg-white hover:border-[#15803D]/50'
          }`}
        >
          {uploading ? (
            <div className="w-full max-w-xs space-y-2">
              <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#15803D]">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Stripping EXIF & uploading... {progress}%
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-100">
                <div className="h-full bg-[#15803D] transition-all duration-200" style={{ width: `${progress}%` }} />
              </div>
            </div>
          ) : (
            <>
              <UploadCloud className="h-6 w-6 text-[#15803D]" aria-hidden="true" />
              <p className="mt-1.5 text-xs font-semibold text-[#102A1C]">
                Drag and drop real food photos here, or click to browse
              </p>
              <p className="text-[11px] text-emerald-900/60">Up to 3 images · Max 5 MB per image</p>
            </>
          )}
        </div>
      )}

      {uploadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
          {uploadError}
        </div>
      )}

      {images.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {images.map((img, idx) => (
            <div
              key={img.storagePublicId || img.imageUrl || idx}
              className="overflow-hidden rounded-xl border border-emerald-950/15 bg-white"
            >
              <div className="relative aspect-[4/3] w-full bg-[#EFF1EC]">
                <img
                  src={getAssetUrl(img.imageUrl || img.image_url)}
                  alt={`Donor food preview ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
                <span className="absolute left-2 top-2 rounded-full bg-[#102A1C]/90 px-2 py-0.5 text-[10px] font-semibold text-[#BDF567]">
                  {img.captureSource === 'camera' || img.capture_source === 'camera'
                    ? 'Camera capture'
                    : 'Gallery upload'}
                </span>
              </div>
              <div className="p-2.5 space-y-2">
                <div className="text-[11px] text-emerald-900/70">
                  <p className="font-semibold text-[#102A1C]">Donor-uploaded photo</p>
                  <p>{formatUploadedAgo(img.uploadedAt || img.uploaded_at)}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleRetake(img)}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-950/15 bg-[#F8FAF5] py-1.5 text-[11px] font-semibold text-[#102A1C] hover:bg-[#DCFCE7] cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Retake
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemove(img)}
                    aria-label="Remove photo"
                    className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-red-700 hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-950">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
        <span>
          Photos show the donor-provided appearance of food. They do not guarantee freshness, hygiene or allergen safety.
        </span>
      </div>
    </div>
  );
}
