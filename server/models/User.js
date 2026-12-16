import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['donor', 'claimer', 'delivery_partner', 'admin'],
      required: true,
    },
    organization: {
      type: String,
      trim: true,
      maxlength: 140,
      default: '',
    },
    campusLocation: {
      type: String,
      trim: true,
      maxlength: 120,
      default: 'library',
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 24,
      default: '',
    },
    phoneVerificationStatus: {
      type: String,
      enum: ['unverified', 'verified'],
      default: 'unverified',
    },
    deliveryPartnerApproval: {
      type: String,
      enum: ['not_applicable', 'pending', 'approved', 'rejected'],
      default: 'not_applicable',
    },
    contactSharingConsent: {
      type: Boolean,
      default: false,
    },
    dietaryPreferences: {
      type: [String],
      default: [],
    },
    allergenRestrictions: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: String(this._id),
    _id: String(this._id),
    name: this.name,
    email: this.email,
    role: this.role,
    organization: this.organization || '',
    campusLocation: this.campusLocation || 'library',
    phone: this.phone || '',
    phoneVerificationStatus: this.phoneVerificationStatus || 'unverified',
    deliveryPartnerApproval: this.deliveryPartnerApproval || 'not_applicable',
    contactSharingConsent: Boolean(this.contactSharingConsent),
    dietaryPreferences: this.dietaryPreferences || [],
    allergenRestrictions: this.allergenRestrictions || [],
    isActive: this.isActive,
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model('User', userSchema);
