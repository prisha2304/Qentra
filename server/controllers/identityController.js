import crypto from 'node:crypto';
import PhoneOtp from '../models/PhoneOtp.js';
import User from '../models/User.js';
import { geocodeAddressQuery, isGeocodingConfigured } from '../services/geocodingService.js';
import { isRoutingConfigured } from '../services/routingService.js';
import { getSmsProviderStatus, isSmsConfigured, sendOtpSms } from '../services/smsService.js';
import {
  deleteStoredAvatar,
  storeAvatarImage,
  validateAndDecodeAvatar,
} from '../services/storageService.js';
import asyncHandler from '../utils/asyncHandler.js';

const E164_REGEX = /^\+[1-9]\d{6,14}$/;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

export const normalizeE164Phone = (raw) => {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
};

const hashOtp = (userId, phone, otp) => {
  const secret = process.env.JWT_SECRET || 'qentra_otp_hmac_dev';
  return crypto
    .createHmac('sha256', secret)
    .update(`${userId}:${phone}:${otp}`)
    .digest('hex');
};

const formatUserIdentity = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  authProvider: user.authProvider || 'local',
  isActive: user.isActive,
  phone: user.phone || '',
  phoneVerified: Boolean(user.phoneVerified),
  phoneVerifiedAt: user.phoneVerifiedAt || null,
  avatarUrl: user.avatarUrl || '',
  address: user.address || {
    line1: '',
    apartment: '',
    city: '',
    state: '',
    postalCode: '',
    country: '',
    latitude: null,
    longitude: null,
  },
  favoriteBusinesses: (user.favoriteBusinesses || []).map((id) => id.toString()),
  notificationPreferences: user.notificationPreferences || {
    queueUpdates: true,
    appointmentUpdates: true,
    staffInvitations: true,
  },
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

/**
 * POST /api/auth/phone/request-otp
 */
export const requestPhoneOtp = asyncHandler(async (req, res) => {
  if (process.env.NODE_ENV === 'production' && !isSmsConfigured()) {
    res.status(503);
    throw new Error('SMS verification provider is not configured');
  }

  const normalized = normalizeE164Phone(req.body.phone);
  if (!E164_REGEX.test(normalized)) {
    res.status(400);
    throw new Error('Phone number must be in valid international E.164 format (e.g., +14155550199)');
  }

  const existingOwner = await User.findOne({
    phone: normalized,
    phoneVerified: true,
    _id: { $ne: req.user.id },
  }).select('_id');

  if (existingOwner) {
    res.status(409);
    throw new Error('This phone number is already verified on another account');
  }

  const recentOtp = await PhoneOtp.findOne({
    user: req.user.id,
    phone: normalized,
    consumedAt: null,
  }).sort({ createdAt: -1 });

  if (recentOtp && Date.now() - recentOtp.lastSentAt.getTime() < OTP_COOLDOWN_MS) {
    res.status(429);
    throw new Error('Please wait 60 seconds before requesting another verification code');
  }

  // Invalidate any previous unconsumed OTPs for this user
  await PhoneOtp.updateMany(
    { user: req.user.id, consumedAt: null },
    { $set: { consumedAt: new Date() } }
  );

  // In dev-mock (non-production) without live SMS provider, allow configurable DEV_STATIC_OTP (or 000000)
  // Never accepted or used in production.
  const useDevMock = process.env.NODE_ENV !== 'production' && !isSmsConfigured();
  const otp = useDevMock
    ? String(process.env.DEV_STATIC_OTP || '000000')
    : String(crypto.randomInt(100000, 999999));

  const otpHash = hashOtp(req.user.id, normalized, otp);
  await PhoneOtp.create({
    user: req.user.id,
    phone: normalized,
    otpHash,
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
    attempts: 0,
    lastSentAt: new Date(),
  });

  const dispatch = await sendOtpSms({ phone: normalized, otp });

  const user = await User.findById(req.user.id);
  if (user && user.phone !== normalized) {
    user.phone = normalized;
    user.phoneVerified = false;
    user.phoneVerifiedAt = null;
    await user.save();
  }

  return res.status(200).json({
    status: 'success',
    message:
      dispatch.mocked
        ? 'Verification code dispatched via development mock SMS provider (never logged or returned).'
        : 'Verification code sent via SMS.',
    provider: dispatch.provider,
    mocked: dispatch.mocked,
    expiresInSeconds: OTP_TTL_MS / 1000,
    cooldownSeconds: OTP_COOLDOWN_MS / 1000,
  });
});

/**
 * POST /api/auth/phone/verify-otp
 */
export const verifyPhoneOtp = asyncHandler(async (req, res) => {
  if (process.env.NODE_ENV === 'production' && !isSmsConfigured()) {
    res.status(503);
    throw new Error('SMS verification provider is not configured');
  }

  const normalized = normalizeE164Phone(req.body.phone);
  const otp = String(req.body.otp || '').trim();

  if (!E164_REGEX.test(normalized) || !/^\d{6}$/.test(otp)) {
    res.status(400);
    throw new Error('Valid E.164 phone number and 6-digit verification code are required');
  }

  const record = await PhoneOtp.findOne({
    user: req.user.id,
    phone: normalized,
    consumedAt: null,
  }).sort({ createdAt: -1 });

  if (!record) {
    res.status(400);
    throw new Error('No active verification request found. Please request a new code.');
  }

  if (record.expiresAt.getTime() <= Date.now()) {
    record.consumedAt = new Date();
    await record.save();
    res.status(400);
    throw new Error('Verification code has expired. Please request a new code.');
  }

  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    record.consumedAt = new Date();
    await record.save();
    res.status(429);
    throw new Error('Too many failed verification attempts. Please request a new code.');
  }

  const candidateHash = hashOtp(req.user.id, normalized, otp);
  const match = crypto.timingSafeEqual(
    Buffer.from(candidateHash, 'hex'),
    Buffer.from(record.otpHash, 'hex')
  );

  if (!match) {
    record.attempts += 1;
    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      record.consumedAt = new Date();
    }
    await record.save();
    res.status(400);
    throw new Error('Invalid verification code');
  }

  const existingOwner = await User.findOne({
    phone: normalized,
    phoneVerified: true,
    _id: { $ne: req.user.id },
  }).select('_id');

  if (existingOwner) {
    res.status(409);
    throw new Error('This phone number is already verified on another account');
  }

  record.consumedAt = new Date();
  await record.save();

  const user = await User.findById(req.user.id);
  user.phone = normalized;
  user.phoneVerified = true;
  user.phoneVerifiedAt = new Date();
  await user.save();

  return res.status(200).json({
    status: 'success',
    message: 'Phone number verified successfully',
    user: formatUserIdentity(user),
  });
});

/**
 * POST /api/auth/phone/change
 */
export const changePhoneNumber = asyncHandler(async (req, res) => {
  const rawPhone = req.body.phone;
  const user = await User.findById(req.user.id);
  if (!user) {
    res.status(404);
    throw new Error('User not found');
  }

  if (!rawPhone || !String(rawPhone).trim()) {
    user.phone = '';
    user.phoneVerified = false;
    user.phoneVerifiedAt = null;
    await user.save();
    await PhoneOtp.updateMany(
      { user: req.user.id, consumedAt: null },
      { $set: { consumedAt: new Date() } }
    );
    return res.status(200).json({
      status: 'success',
      message: 'Phone number removed.',
      user: formatUserIdentity(user),
    });
  }

  const normalized = normalizeE164Phone(rawPhone);
  if (!E164_REGEX.test(normalized)) {
    res.status(400);
    throw new Error('Phone number must be in valid international E.164 format (e.g., +14155550199)');
  }

  const existingOwner = await User.findOne({
    phone: normalized,
    phoneVerified: true,
    _id: { $ne: req.user.id },
  }).select('_id');

  if (existingOwner) {
    res.status(409);
    throw new Error('This phone number is already verified on another account');
  }

  if (user.phone !== normalized) {
    user.phone = normalized;
    user.phoneVerified = false;
    user.phoneVerifiedAt = null;
    await user.save();
    await PhoneOtp.updateMany(
      { user: req.user.id, consumedAt: null },
      { $set: { consumedAt: new Date() } }
    );
  }

  return res.status(200).json({
    status: 'success',
    message: 'Phone number updated. Please verify with an OTP code.',
    user: formatUserIdentity(user),
  });
});

/**
 * POST /api/auth/profile/avatar
 */
export const uploadProfileAvatar = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('+avatarStorageKey');
  if (!user) {
    res.status(404);
    throw new Error('User not found');
  }

  let decoded;
  try {
    decoded = validateAndDecodeAvatar({
      dataUrl: req.body.dataUrl,
      mimeType: req.body.mimeType,
      imageBase64: req.body.imageBase64,
    });
  } catch (err) {
    res.status(400);
    throw err;
  }

  const oldKey = user.avatarStorageKey;
  const stored = await storeAvatarImage({
    userId: user._id.toString(),
    buffer: decoded.buffer,
    ext: decoded.ext,
    mime: decoded.mime,
  });

  user.avatarUrl = stored.avatarUrl;
  user.avatarStorageKey = stored.storageKey;
  await user.save();

  if (oldKey) {
    await deleteStoredAvatar(oldKey);
  }

  return res.status(200).json({
    status: 'success',
    message: 'Profile photo updated',
    user: formatUserIdentity(user),
  });
});

/**
 * DELETE /api/auth/profile/avatar
 */
export const deleteProfileAvatar = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('+avatarStorageKey');
  if (!user) {
    res.status(404);
    throw new Error('User not found');
  }

  const oldKey = user.avatarStorageKey;
  user.avatarUrl = '';
  user.avatarStorageKey = '';
  await user.save();

  if (oldKey) {
    await deleteStoredAvatar(oldKey);
  }

  return res.status(200).json({
    status: 'success',
    message: 'Profile photo removed',
    user: formatUserIdentity(user),
  });
});

/**
 * PATCH /api/auth/profile/address
 */
export const updateProfileAddress = asyncHandler(async (req, res) => {
  const { line1, apartment = '', city, state = '', postalCode = '', country, latitude, longitude } =
    req.body;

  if (!line1 || !String(line1).trim() || !city || !String(city).trim() || !country || !String(country).trim()) {
    res.status(400);
    throw new Error('Address line, city, and country are required');
  }

  let parsedLat = null;
  let parsedLng = null;

  if (latitude !== undefined && latitude !== null && latitude !== '') {
    parsedLat = Number(latitude);
    if (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90) {
      res.status(400);
      throw new Error('Latitude must be a valid number between -90 and 90');
    }
  }

  if (longitude !== undefined && longitude !== null && longitude !== '') {
    parsedLng = Number(longitude);
    if (!Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180) {
      res.status(400);
      throw new Error('Longitude must be a valid number between -180 and 180');
    }
  }

  const user = await User.findById(req.user.id);
  if (!user) {
    res.status(404);
    throw new Error('User not found');
  }

  user.address = {
    line1: String(line1).trim(),
    apartment: String(apartment).trim(),
    city: String(city).trim(),
    state: String(state).trim(),
    postalCode: String(postalCode).trim(),
    country: String(country).trim(),
    latitude: parsedLat,
    longitude: parsedLng,
  };
  await user.save();

  return res.status(200).json({
    status: 'success',
    message: 'Saved address updated',
    user: formatUserIdentity(user),
  });
});

/**
 * DELETE /api/auth/profile/address
 */
export const deleteProfileAddress = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) {
    res.status(404);
    throw new Error('User not found');
  }

  user.address = {
    line1: '',
    apartment: '',
    city: '',
    state: '',
    postalCode: '',
    country: '',
    latitude: null,
    longitude: null,
  };
  await user.save();

  return res.status(200).json({
    status: 'success',
    message: 'Saved address removed',
    user: formatUserIdentity(user),
  });
});

/**
 * GET /api/auth/location/config
 */
export const getLocationConfig = asyncHandler(async (_req, res) => {
  return res.status(200).json({
    status: 'success',
    geocodingEnabled: isGeocodingConfigured(),
    routingEnabled: isRoutingConfigured(),
    sms: getSmsProviderStatus(),
  });
});

/**
 * GET /api/auth/location/geocode?query=...
 */
export const geocodeAddress = asyncHandler(async (req, res) => {
  const query = String(req.query.query || '').trim();
  if (query.length < 3) {
    res.status(400);
    throw new Error('Search query must be at least 3 characters');
  }

  const result = await geocodeAddressQuery(query);
  return res.status(200).json({
    status: 'success',
    ...result,
  });
});
