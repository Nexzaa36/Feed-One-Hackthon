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
      enum: ['donor', 'claimer', 'admin'],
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
    dietaryPreferences: this.dietaryPreferences || [],
    allergenRestrictions: this.allergenRestrictions || [],
    isActive: this.isActive,
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model('User', userSchema);
