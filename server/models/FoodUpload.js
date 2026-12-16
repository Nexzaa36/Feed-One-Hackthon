import mongoose from 'mongoose';

const foodUploadSchema = new mongoose.Schema(
  {
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    storagePublicId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    imageUrl: {
      type: String,
      required: true,
      trim: true,
    },
    storageProvider: {
      type: String,
      enum: ['cloudinary', 'local_disk'],
      required: true,
    },
    captureSource: {
      type: String,
      enum: ['camera', 'gallery'],
      required: true,
    },
    captureTimestamp: {
      type: Date,
      default: null,
    },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    sizeBytes: { type: Number, default: null },
    attachedListingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodListing',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const FoodUpload = mongoose.model('FoodUpload', foodUploadSchema);
