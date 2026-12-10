import mongoose from 'mongoose';

export const STAFF_ROLES = {
  MANAGER: 'MANAGER',
  RECEPTIONIST: 'RECEPTIONIST',
  SERVICE_PROVIDER: 'SERVICE_PROVIDER',
};

export const STAFF_STATUSES = {
  PENDING: 'PENDING',
  ACTIVE: 'ACTIVE',
  DEACTIVATED: 'DEACTIVATED',
};

const staffDaySchema = new mongoose.Schema(
  {
    isWorking: { type: Boolean, default: true },
    startTime: { type: String, default: '09:00' },
    endTime: { type: String, default: '18:00' },
  },
  { _id: false }
);

const staffLeaveSchema = new mongoose.Schema(
  {
    date: { type: String, required: true },
    reason: { type: String, trim: true, default: '', maxlength: 200 },
  },
  { _id: false }
);

const staffMembershipSchema = new mongoose.Schema(
  {
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    email: {
      type: String,
      required: [true, 'Staff email is required'],
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    name: {
      type: String,
      trim: true,
      default: '',
      maxlength: 100,
    },
    staffRole: {
      type: String,
      enum: Object.values(STAFF_ROLES),
      default: STAFF_ROLES.SERVICE_PROVIDER,
    },
    permissions: {
      canManageQueues: {
        type: Boolean,
        default: true,
      },
      canManageAppointments: {
        type: Boolean,
        default: true,
      },
      canViewAnalytics: {
        type: Boolean,
        default: false,
      },
    },
    assignedBranches: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Branch',
      },
    ],
    workingHours: {
      monday: { type: staffDaySchema, default: () => ({}) },
      tuesday: { type: staffDaySchema, default: () => ({}) },
      wednesday: { type: staffDaySchema, default: () => ({}) },
      thursday: { type: staffDaySchema, default: () => ({}) },
      friday: { type: staffDaySchema, default: () => ({}) },
      saturday: { type: staffDaySchema, default: () => ({}) },
      sunday: { type: staffDaySchema, default: () => ({}) },
    },
    leaveDates: {
      type: [staffLeaveSchema],
      default: [],
    },
    status: {
      type: String,
      enum: Object.values(STAFF_STATUSES),
      default: STAFF_STATUSES.PENDING,
    },
    invitationTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    invitationExpiresAt: {
      type: Date,
      default: null,
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    acceptedAt: {
      type: Date,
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
        delete ret.invitationTokenHash;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.invitationTokenHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

staffMembershipSchema.index({ business: 1, email: 1 }, { unique: true });
staffMembershipSchema.index({ business: 1, user: 1 });
staffMembershipSchema.index({ user: 1, status: 1 });
staffMembershipSchema.index({ invitationTokenHash: 1 });

const StaffMembership = mongoose.model('StaffMembership', staffMembershipSchema);

export default StaffMembership;
