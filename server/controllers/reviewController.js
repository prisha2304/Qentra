import mongoose from 'mongoose';
import Appointment, { APPOINTMENT_STATUSES } from '../models/Appointment.js';
import Business from '../models/Business.js';
import Review from '../models/Review.js';
import StaffMembership, { STAFF_STATUSES } from '../models/StaffMembership.js';
import { recordAuditLog } from '../services/auditService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { findOwnedBusiness } from '../utils/businessAuth.js';

/**
 * POST /api/reviews
 * Allow eligible customers with a COMPLETED appointment to rate and review a service.
 * Prevents owners and staff of the business from reviewing their own business.
 */
export const createReview = asyncHandler(async (req, res) => {
  const { appointmentId, rating, comment = '' } = req.body;

  if (!appointmentId || !mongoose.isValidObjectId(appointmentId)) {
    res.status(400);
    throw new Error('Valid appointmentId is required');
  }

  const parsedRating = Number(rating);
  if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
    res.status(400);
    throw new Error('Rating must be a whole number between 1 and 5');
  }

  const appointment = await Appointment.findById(appointmentId);
  if (!appointment) {
    res.status(404);
    throw new Error('Appointment not found');
  }

  if (appointment.customer.toString() !== req.user.id) {
    res.status(403);
    throw new Error('Access denied. You can only review your own appointments.');
  }

  const [business, staffMember] = await Promise.all([
    Business.findById(appointment.business).select('owner'),
    StaffMembership.findOne({
      business: appointment.business,
      user: req.user.id,
      status: STAFF_STATUSES.ACTIVE,
    }).select('_id'),
  ]);

  if (
    (business && business.owner.toString() === req.user.id) ||
    staffMember
  ) {
    res.status(403);
    throw new Error('Business owners and staff cannot review their own business.');
  }

  if (appointment.status !== APPOINTMENT_STATUSES.COMPLETED) {
    res.status(400);
    throw new Error('Only COMPLETED appointments are eligible for a review.');
  }

  const existing = await Review.findOne({ appointment: appointment._id });
  if (existing) {
    res.status(409);
    throw new Error('You have already submitted a review for this appointment.');
  }

  const review = await Review.create({
    business: appointment.business,
    service: appointment.service,
    appointment: appointment._id,
    customer: req.user.id,
    rating: parsedRating,
    comment: String(comment).trim(),
  });

  await review.populate([
    { path: 'customer', select: 'name' },
    { path: 'service', select: 'serviceName' },
  ]);

  return res.status(201).json({
    status: 'success',
    message: 'Review submitted',
    review,
  });
});

/**
 * GET /api/reviews/business/:businessId?sort=newest|highest|lowest&page=1&limit=10
 */
export const getBusinessReviews = asyncHandler(async (req, res) => {
  const { businessId } = req.params;
  const { sort = 'newest', page = '1', limit = '10' } = req.query;

  if (!mongoose.isValidObjectId(businessId)) {
    res.status(400);
    throw new Error('Invalid businessId');
  }

  const pageNum = Math.max(Number(page) || 1, 1);
  const limitNum = Math.min(Math.max(Number(limit) || 10, 1), 50);

  let sortObj = { createdAt: -1 };
  if (sort === 'highest') sortObj = { rating: -1, createdAt: -1 };
  if (sort === 'lowest') sortObj = { rating: 1, createdAt: -1 };

  const matchId = new mongoose.Types.ObjectId(businessId);

  const [reviews, total, summary, distRows] = await Promise.all([
    Review.find({ business: businessId })
      .populate('customer', 'name')
      .populate('service', 'serviceName')
      .populate('ownerResponse.respondedBy', 'name')
      .sort(sortObj)
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Review.countDocuments({ business: businessId }),
    Review.aggregate([
      { $match: { business: matchId } },
      {
        $group: {
          _id: '$business',
          averageRating: { $avg: '$rating' },
          reviewCount: { $sum: 1 },
        },
      },
    ]),
    Review.aggregate([
      { $match: { business: matchId } },
      { $group: { _id: '$rating', count: { $sum: 1 } } },
    ]),
  ]);

  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const row of distRows) {
    if (distribution[row._id] !== undefined) {
      distribution[row._id] = row.count;
    }
  }

  const stats = summary[0] || { averageRating: 0, reviewCount: 0 };

  return res.status(200).json({
    status: 'success',
    averageRating: Number((stats.averageRating || 0).toFixed(1)),
    reviewCount: stats.reviewCount || 0,
    distribution,
    page: pageNum,
    limit: limitNum,
    total,
    totalPages: Math.ceil(total / limitNum) || 1,
    reviews,
  });
});

/**
 * PATCH /api/reviews/:reviewId/respond
 * Business owner responds to a customer review on their own business.
 */
export const respondToReview = asyncHandler(async (req, res) => {
  const { reviewId } = req.params;
  const comment = String(req.body.comment || '').trim();

  if (!mongoose.isValidObjectId(reviewId)) {
    res.status(400);
    throw new Error('Invalid reviewId');
  }

  if (!comment) {
    res.status(400);
    throw new Error('Response comment is required');
  }

  const review = await Review.findById(reviewId);
  if (!review) {
    res.status(404);
    throw new Error('Review not found');
  }

  await findOwnedBusiness(review.business, req.user.id, res);

  review.ownerResponse = {
    comment,
    respondedBy: req.user.id,
    respondedAt: new Date(),
  };
  await review.save();

  await review.populate([
    { path: 'customer', select: 'name' },
    { path: 'service', select: 'serviceName' },
    { path: 'ownerResponse.respondedBy', select: 'name' },
  ]);

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'REVIEW_RESPONDED',
    entityType: 'Review',
    entityId: review._id,
    business: review.business,
    metadata: { rating: review.rating },
  });

  return res.status(200).json({
    status: 'success',
    message: 'Response posted',
    review,
  });
});
