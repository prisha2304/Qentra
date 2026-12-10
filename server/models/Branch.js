import mongoose from 'mongoose';
import { dayScheduleSchema } from './Business.js';

const holidaySchema = new mongoose.Schema(
  {
    date: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Holiday date must be YYYY-MM-DD'],
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    isClosed: {
      type: Boolean,
      default: true,
    },
    openTime: {
      type: String,
      default: '',
    },
    closeTime: {
      type: String,
      default: '',
    },
  },
  { _id: false }
);

const branchSchema = new mongoose.Schema(
  {
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: [true, 'Business reference is required'],
    },
    branchName: {
      type: String,
      required: [true, 'Branch name is required'],
      trim: true,
      minlength: [2, 'Branch name must be at least 2 characters'],
      maxlength: [120, 'Branch name cannot exceed 120 characters'],
    },
    address: {
      type: String,
      required: [true, 'Branch address is required'],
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
    location: {
      latitude: { type: Number, min: -90, max: 90, default: null },
      longitude: { type: Number, min: -180, max: 180, default: null },
    },
    contactNumber: {
      type: String,
      required: [true, 'Contact number is required'],
      trim: true,
      minlength: [7, 'Contact number must be at least 7 characters'],
      maxlength: [25, 'Contact number cannot exceed 25 characters'],
    },
    useBusinessHours: {
      type: Boolean,
      default: true,
    },
    timezone: {
      type: String,
      default: '',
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
    holidays: {
      type: [holidaySchema],
      default: [],
    },
    temporaryClosure: {
      isClosed: { type: Boolean, default: false },
      startDate: { type: String, default: '' },
      endDate: { type: String, default: '' },
      reason: { type: String, trim: true, default: '', maxlength: 250 },
    },
    isActive: {
      type: Boolean,
      default: true,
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

branchSchema.index({ business: 1, createdAt: -1 });
branchSchema.index({ business: 1, branchName: 1 });

const Branch = mongoose.model('Branch', branchSchema);

export default Branch;
