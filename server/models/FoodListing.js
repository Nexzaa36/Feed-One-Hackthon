import mongoose from 'mongoose';

const foodImageSchema = new mongoose.Schema(
  {
    imageUrl: { type: String, required: true, trim: true },
    storagePublicId: { type: String, required: true, trim: true },
    uploadedAt: { type: Date, default: Date.now },
    captureSource: { type: String, enum: ['camera', 'gallery'], required: true },
    captureTimestamp: { type: Date, default: null },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    sizeBytes: { type: Number, default: null },
  },
  { _id: false }
);

const foodListingSchema = new mongoose.Schema(
  {
    donorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    foodName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 600,
      default: '',
    },
    originalQuantity: {
      type: Number,
      required: true,
      min: 1,
      max: 5000,
      validate: {
        validator: Number.isInteger,
        message: 'originalQuantity must be a positive integer',
      },
    },
    remainingQuantity: {
      type: Number,
      required: true,
      min: 0,
      max: 5000,
      validate: [
        {
          validator: Number.isInteger,
          message: 'remainingQuantity must be an integer',
        },
        {
          validator: function checkNotExceedingOriginal(val) {
            return val <= this.originalQuantity;
          },
          message: 'remainingQuantity cannot exceed originalQuantity',
        },
      ],
    },
    dietType: {
      type: String,
      enum: ['veg', 'non-veg', 'vegan'],
      required: true,
    },
    location: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    allergens: {
      type: [String],
      default: [],
    },
    allergenStatus: {
      type: String,
      enum: ['verified', 'unverified', 'unknown'],
      default: 'unknown',
    },
    images: {
      type: [foodImageSchema],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 3,
        message: 'A maximum of 3 food photos is allowed per listing.',
      },
    },
    pickupInstructions: {
      type: String,
      trim: true,
      maxlength: 400,
      default: '',
    },
    storageHandlingNotes: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    donorContactPreference: {
      type: String,
      enum: ['in_app_only', 'phone_on_reservation'],
      default: 'phone_on_reservation',
    },
    status: {
      type: String,
      enum: ['active', 'sold_out', 'expired', 'cancelled'],
      default: 'active',
      index: true,
    },
    aiSource: {
      type: String,
      enum: ['Groq AI', 'Gemini AI', 'Offline Smart Extraction', 'Manual', 'Ollama Local AI'],
      default: 'Manual',
    },
    donorConfirmed: {
      type: Boolean,
      required: true,
      validate: {
        validator: (v) => v === true,
        message: 'Donor confirmation is required before publishing.',
      },
    },
  },
  {
    timestamps: true,
  }
);

foodListingSchema.index({ status: 1, expiresAt: 1, remainingQuantity: 1 });
foodListingSchema.index({ donorId: 1, createdAt: -1 });

export const FoodListing = mongoose.model('FoodListing', foodListingSchema);
