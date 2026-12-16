import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    eventType: {
      type: String,
      enum: [
        'listing_created',
        'listing_updated',
        'food_reserved',
        'pickup_verified',
        'reservation_released',
        'reservation_expired',
        'reservation_cancelled',
        'listing_cancelled',
        'extension_requested',
        'extension_approved',
        'extension_rejected',
        'delivery_requested',
        'delivery_assigned',
        'delivery_status_updated',
        'delivery_picked_up',
        'delivery_completed',
        'delivery_partner_provisioned',
        'food_image_uploaded',
        'food_image_deleted',
      ],
      required: true,
      index: true,
    },
    listingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodListing',
      default: null,
    },
    claimId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Claim',
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

auditLogSchema.index({ createdAt: -1 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
