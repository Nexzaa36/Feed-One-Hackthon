import mongoose from 'mongoose';

const trackingEventSchema = new mongoose.Schema(
  {
    event: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    timestamp: { type: Date, default: Date.now },
    actorRole: { type: String, default: 'system' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { _id: false }
);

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
    fulfillmentMethod: {
      type: String,
      enum: ['self_pickup', 'delivery_partner'],
      default: 'self_pickup',
      index: true,
    },
    deliveryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Delivery',
      default: null,
      index: true,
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
    pickupCodeInvalidated: {
      type: Boolean,
      default: false,
    },
    deliveryConfirmCodeSalt: {
      type: String,
      default: '',
      select: false,
    },
    deliveryConfirmCodeHash: {
      type: String,
      default: '',
      select: false,
    },
    deliveryConfirmCodeEncrypted: {
      type: String,
      default: '',
      select: false,
    },
    status: {
      type: String,
      enum: [
        'reserved',
        'pickup_pending',
        'extension_requested',
        'extended',
        'collected',
        'expired',
        'cancelled',
        'released',
      ],
      default: 'reserved',
      index: true,
    },
    reservedAt: {
      type: Date,
      default: Date.now,
    },
    originalPickupDeadline: {
      type: Date,
      required: true,
    },
    pickupDeadline: {
      type: Date,
      required: true,
      index: true,
    },
    extensionCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    expirationReason: {
      type: String,
      default: null,
    },
    releasedAt: {
      type: Date,
      default: null,
    },
    collectedAt: {
      type: Date,
      default: null,
    },
    notified5m: {
      type: Boolean,
      default: false,
    },
    notified2m: {
      type: Boolean,
      default: false,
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
    trackingEvents: {
      type: [trackingEventSchema],
      default: [],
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
