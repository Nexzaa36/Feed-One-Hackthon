import mongoose from 'mongoose';

const claimSchema = new mongoose.Schema(
  {
    listingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodListing',
      required: true,
      index: true,
    },
    donorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    claimerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: 5000,
      validate: {
        validator: Number.isInteger,
        message: 'quantity must be a positive integer',
      },
    },
    pickupCodeSalt: {
      type: String,
      required: true,
      select: false,
    },
    pickupCodeHash: {
      type: String,
      required: true,
      select: false,
    },
    pickupCodeEncrypted: {
      type: String,
      required: true,
      select: false,
    },
    status: {
      type: String,
      enum: ['reserved', 'collected', 'cancelled', 'expired', 'released'],
      default: 'reserved',
      index: true,
    },
    reservedAt: {
      type: Date,
      default: Date.now,
    },
    pickupDeadline: {
      type: Date,
      required: true,
      index: true,
    },
    collectedAt: {
      type: Date,
      default: null,
    },
    verificationAttempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    lockedUntil: {
      type: Date,
      default: null,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      default: undefined,
    },
  },
  {
    timestamps: true,
  }
);

claimSchema.index(
  { claimerId: 1, listingId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);
claimSchema.index({ status: 1, pickupDeadline: 1 });
claimSchema.index({ claimerId: 1, createdAt: -1 });
claimSchema.index({ donorId: 1, status: 1 });

export const Claim = mongoose.model('Claim', claimSchema);
