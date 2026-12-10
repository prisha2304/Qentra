import mongoose from 'mongoose';
import Appointment, { APPOINTMENT_STATUSES } from '../models/Appointment.js';
import Review from '../models/Review.js';
import asyncHandler from '../utils/asyncHandler.js';

/**
 * POST /api/reviews
 * Allow a customer to rate and review a service only after a COMPLETED appointment.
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
 * GET /api/reviews/business/:businessId
 */
export const getBusinessReviews = asyncHandler(async (req, res) => {
  const { businessId } = req.params;
  if (!mongoose.isValidObjectId(businessId)) {
    res.status(400);
    throw new Error('Invalid businessId');
  }

  const [reviews, summary] = await Promise.all([
    Review.find({ business: businessId })
      .populate('customer', 'name')
      .populate('service', 'serviceName')
      .sort({ createdAt: -1 })
      .limit(50),
    Review.aggregate([
      { $match: { business: new mongoose.Types.ObjectId(businessId) } },
      {
        $group: {
          _id: '$business',
          averageRating: { $avg: '$rating' },
          reviewCount: { $sum: 1 },
        },
      },
    ]),
  ]);

  const stats = summary[0] || { averageRating: 0, reviewCount: 0 };

  return res.status(200).json({
    status: 'success',
    averageRating: Number((stats.averageRating || 0).toFixed(1)),
    reviewCount: stats.reviewCount || 0,
    reviews,
  });
});
