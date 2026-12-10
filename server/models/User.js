import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

export const USER_ROLES = {
  PLATFORM_ADMIN: 'PLATFORM_ADMIN',
  BUSINESS_OWNER: 'BUSINESS_OWNER',
  BUSINESS_STAFF: 'BUSINESS_STAFF',
  CUSTOMER: 'CUSTOMER',
};

export const PUBLIC_REGISTRATION_ROLES = [
  USER_ROLES.CUSTOMER,
  USER_ROLES.BUSINESS_OWNER,
];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: [
        function passwordRequired() {
          return this.authProvider !== 'google';
        },
        'Password is required',
      ],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false,
    },
    authProvider: {
      type: String,
      enum: ['local', 'google', 'both'],
      default: 'local',
    },
    googleId: {
      type: String,
      default: null,
      select: false,
    },
    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      default: USER_ROLES.CUSTOMER,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      maxlength: 25,
    },
    phoneVerified: {
      type: Boolean,
      default: false,
    },
    phoneVerifiedAt: {
      type: Date,
      default: null,
    },
    avatarUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2000,
    },
    avatarStorageKey: {
      type: String,
      trim: true,
      default: '',
      select: false,
    },
    address: {
      line1: { type: String, trim: true, default: '', maxlength: 200 },
      apartment: { type: String, trim: true, default: '', maxlength: 80 },
      city: { type: String, trim: true, default: '', maxlength: 100 },
      state: { type: String, trim: true, default: '', maxlength: 100 },
      postalCode: { type: String, trim: true, default: '', maxlength: 20 },
      country: { type: String, trim: true, default: '', maxlength: 100 },
      latitude: { type: Number, min: -90, max: 90, default: null },
      longitude: { type: Number, min: -180, max: 180, default: null },
    },
    favoriteBusinesses: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Business',
      },
    ],
    favoriteServices: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Service',
      },
    ],
    notificationPreferences: {
      queueUpdates: { type: Boolean, default: true },
      appointmentUpdates: { type: Boolean, default: true },
      staffInvitations: { type: Boolean, default: true },
    },
    isDemo: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.password;
        delete ret.avatarStorageKey;
        delete ret.googleId;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.password;
        delete ret.avatarStorageKey;
        delete ret.googleId;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

/**
 * Compare a plaintext password candidate against the stored bcrypt hash.
 */
userSchema.methods.comparePassword = async function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.index(
  { phone: 1 },
  {
    unique: true,
    partialFilterExpression: { phoneVerified: true, phone: { $gt: '' } },
  }
);

userSchema.index(
  { googleId: 1 },
  {
    unique: true,
    partialFilterExpression: { googleId: { $type: 'string' } },
  }
);

const User = mongoose.model('User', userSchema);

export default User;
