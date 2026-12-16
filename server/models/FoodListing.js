import mongoose from 'mongoose';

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
    status: {
      type: String,
      enum: ['active', 'sold_out', 'expired', 'cancelled'],
      default: 'active',
      index: true,
    },
    aiSource: {
      type: String,
      enum: ['Gemini AI', 'Offline Smart Extraction', 'Manual', 'Ollama Local AI'],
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
