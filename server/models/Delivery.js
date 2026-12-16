import mongoose from 'mongoose';

export const DELIVERY_STATUSES = [
  'REQUESTED',
  'PARTNER_ASSIGNED',
  'GOING_TO_PICKUP',
  'ARRIVED_AT_PICKUP',
  'PICKED_UP',
  'ON_THE_WAY',
  'ARRIVED_AT_DESTINATION',
  'DELIVERED',
  'CANCELLED',
  'FAILED',
];

const deliveryTrackingEventSchema = new mongoose.Schema(
  {
    status: { type: String, enum: DELIVERY_STATUSES, required: true },
    label: { type: String, required: true, trim: true },
    timestamp: { type: Date, default: Date.now },
    note: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const deliverySchema = new mongoose.Schema(
  {
    claimId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Claim',
      required: true,
      unique: true,
      index: true,
    },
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
    deliveryPartnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    provider: {
      type: String,
      enum: ['campus_delivery', 'swiggy', 'zomato'],
      default: 'campus_delivery',
    },
    externalDeliveryId: {
      type: String,
      default: null,
    },
    pickupAddress: {
      type: String,
      required: true,
      trim: true,
      maxlength: 240,
    },
    dropoffAddress: {
      type: String,
      required: true,
      trim: true,
      maxlength: 240,
    },
    contactPhone: {
      type: String,
      trim: true,
      maxlength: 24,
      default: '',
    },
    deliveryFee: {
      type: Number,
      default: null,
    },
    estimatedDeliveryAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: DELIVERY_STATUSES,
      default: 'REQUESTED',
      index: true,
    },
    pickupVerifiedAt: {
      type: Date,
      default: null,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    currentLocation: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      accuracy: { type: Number, default: null },
    },
    locationUpdatedAt: {
      type: Date,
      default: null,
    },
    trackingEvents: {
      type: [deliveryTrackingEventSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

deliverySchema.index({ status: 1, createdAt: -1 });
deliverySchema.index({ deliveryPartnerId: 1, status: 1 });

export const Delivery = mongoose.model('Delivery', deliverySchema);
