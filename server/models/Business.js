import mongoose from 'mongoose';

export const APPROVAL_STATUSES = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
};

export const BUSINESS_CATEGORIES = [
  'CLINIC',
  'SALON',
  'BANK',
  'DIAGNOSTIC_CENTRE',
  'OTHER',
];

export const WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

const timeStringValidator = {
  validator(v) {
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  },
  message: 'Time must be in HH:MM 24-hour format',
};

export const dayScheduleSchema = new mongoose.Schema(
  {
    isOpen: { type: Boolean, default: true },
    openTime: { type: String, default: '09:00', validate: timeStringValidator },
    closeTime: { type: String, default: '18:00', validate: timeStringValidator },
    breaks: [
      {
        startTime: { type: String, required: true, validate: timeStringValidator },
        endTime: { type: String, required: true, validate: timeStringValidator },
      },
    ],
  },
  { _id: false }
);

export const defaultOperatingHours = () => ({
  monday: { isOpen: true, openTime: '09:00', closeTime: '18:00', breaks: [] },
  tuesday: { isOpen: true, openTime: '09:00', closeTime: '18:00', breaks: [] },
  wednesday: { isOpen: true, openTime: '09:00', closeTime: '18:00', breaks: [] },
  thursday: { isOpen: true, openTime: '09:00', closeTime: '18:00', breaks: [] },
  friday: { isOpen: true, openTime: '09:00', closeTime: '18:00', breaks: [] },
  saturday: { isOpen: true, openTime: '09:00', closeTime: '18:00', breaks: [] },
  sunday: { isOpen: true, openTime: '09:00', closeTime: '18:00', breaks: [] },
});

const businessSchema = new mongoose.Schema(
  {
    businessName: {
      type: String,
      required: [true, 'Business name is required'],
      trim: true,
      minlength: [2, 'Business name must be at least 2 characters'],
      maxlength: [120, 'Business name cannot exceed 120 characters'],
    },
    slug: {
      type: String,
      required: [true, 'Business slug is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Business category is required'],
      enum: {
        values: BUSINESS_CATEGORIES,
        message: `Category must be one of: ${BUSINESS_CATEGORIES.join(', ')}`,
      },
      uppercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: [true, 'Business description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    email: {
      type: String,
      required: [true, 'Business email is required'],
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid business email'],
    },
    phone: {
      type: String,
      required: [true, 'Business phone is required'],
      trim: true,
      minlength: [7, 'Phone number must be at least 7 characters'],
      maxlength: [25, 'Phone number cannot exceed 25 characters'],
    },
    website: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator(value) {
          if (!value) return true;
          return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(value);
        },
        message: 'Website must be a valid http:// or https:// URL',
      },
    },
    address: {
      type: String,
      required: [true, 'Street address is required'],
      trim: true,
      maxlength: [250, 'Address cannot exceed 250 characters'],
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
      maxlength: [100, 'City cannot exceed 100 characters'],
    },
    state: {
      type: String,
      required: [true, 'State is required'],
      trim: true,
      maxlength: [100, 'State cannot exceed 100 characters'],
    },
    country: {
      type: String,
      required: [true, 'Country is required'],
      trim: true,
      maxlength: [100, 'Country cannot exceed 100 characters'],
    },
    postalCode: {
      type: String,
      required: [true, 'Postal code is required'],
      trim: true,
      maxlength: [20, 'Postal code cannot exceed 20 characters'],
    },
    timezone: {
      type: String,
      default: 'UTC',
      trim: true,
    },
    operatingHours: {
      monday: { type: dayScheduleSchema, default: () => ({}) },
      tuesday: { type: dayScheduleSchema, default: () => ({}) },
      wednesday: { type: dayScheduleSchema, default: () => ({}) },
      thursday: { type: dayScheduleSchema, default: () => ({}) },
      friday: { type: dayScheduleSchema, default: () => ({}) },
      saturday: { type: dayScheduleSchema, default: () => ({}) },
      sunday: { type: dayScheduleSchema, default: () => ({}) },
    },
    bookingPolicies: {
      slotIntervalMinutes: { type: Number, default: 60, min: 5, max: 120 },
      maxDailyAppointmentsPerBranch: { type: Number, default: 8, min: 1, max: 100 },
      bufferMinutes: { type: Number, default: 0, min: 0, max: 120 },
      minAdvanceMinutes: { type: Number, default: 0, min: 0, max: 10080 },
      maxAdvanceDays: { type: Number, default: 60, min: 1, max: 365 },
      cancellationDeadlineMinutes: { type: Number, default: 0, min: 0, max: 10080 },
      reschedulingDeadlineMinutes: { type: Number, default: 0, min: 0, max: 10080 },
    },
    defaultQueueSettings: {
      ticketPrefix: { type: String, default: 'Q', uppercase: true, trim: true, maxlength: 5 },
      averageServiceMinutes: { type: Number, default: 15, min: 1, max: 240 },
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Business owner is required'],
    },
    approvalStatus: {
      type: String,
      enum: Object.values(APPROVAL_STATUSES),
      default: APPROVAL_STATUSES.PENDING,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Rejection reason cannot exceed 500 characters'],
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isSuspended: {
      type: Boolean,
      default: false,
    },
    suspensionReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    suspendedAt: {
      type: Date,
      default: null,
    },
    suspendedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

businessSchema.index({ owner: 1, createdAt: -1 });
businessSchema.index({ approvalStatus: 1, createdAt: -1 });
businessSchema.index({ approvalStatus: 1, isActive: 1, isSuspended: 1 });
businessSchema.index({ email: 1 });

const Business = mongoose.model('Business', businessSchema);

export default Business;
