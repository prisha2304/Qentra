import mongoose from 'mongoose';

const queueSchema = new mongoose.Schema(
  {
    business: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
    },
    branch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      default: null,
    },
    name: {
      type: String,
      required: [true, 'Queue name is required'],
      trim: true,
      minlength: [2, 'Queue name must be at least 2 characters'],
      maxlength: [120, 'Queue name cannot exceed 120 characters'],
    },
    ticketPrefix: {
      type: String,
      default: 'Q',
      uppercase: true,
      trim: true,
      maxlength: 5,
    },
    averageServiceMinutes: {
      type: Number,
      default: 15,
      min: [1, 'Average service duration must be at least 1 minute'],
      max: [240, 'Average service duration cannot exceed 240 minutes'],
    },
    nextSequence: {
      type: Number,
      default: 0,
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
  }
);

queueSchema.index({ business: 1, branch: 1, isActive: 1 });
queueSchema.index({ branch: 1, createdAt: -1 });

const Queue = mongoose.model('Queue', queueSchema);

export default Queue;
