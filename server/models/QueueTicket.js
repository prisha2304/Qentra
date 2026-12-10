import mongoose from 'mongoose';

export const TICKET_STATUSES = {
  WAITING: 'WAITING',
  CALLED: 'CALLED',
  SERVING: 'SERVING',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  NO_SHOW: 'NO_SHOW',
};

export const ACTIVE_TICKET_STATUSES = [
  TICKET_STATUSES.WAITING,
  TICKET_STATUSES.CALLED,
  TICKET_STATUSES.SERVING,
];

const queueTicketSchema = new mongoose.Schema(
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
    queue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Queue',
      required: true,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      default: null,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    walkInName: {
      type: String,
      trim: true,
      default: '',
      maxlength: 100,
    },
    ticketNumber: {
      type: String,
      required: true,
      trim: true,
    },
    sequenceNumber: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(TICKET_STATUSES),
      default: TICKET_STATUSES.WAITING,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    calledAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    estimatedWaitMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    estimatedCompletionAt: {
      type: Date,
      default: null,
    },
    priority: {
      type: Number,
      default: 0,
      min: 0,
      max: 1,
    },
    transferredFromQueue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Queue',
      default: null,
    },
    idempotencyKey: {
      type: String,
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
  }
);

queueTicketSchema.index({ queue: 1, ticketNumber: 1 }, { unique: true });
queueTicketSchema.index({ queue: 1, status: 1, priority: -1, sequenceNumber: 1 });
queueTicketSchema.index({ customer: 1, status: 1, joinedAt: -1 });
queueTicketSchema.index(
  { queue: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);
queueTicketSchema.index(
  { queue: 1, customer: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ACTIVE_TICKET_STATUSES },
      customer: { $type: 'objectId' },
    },
  }
);

const QueueTicket = mongoose.model('QueueTicket', queueTicketSchema);

export default QueueTicket;
