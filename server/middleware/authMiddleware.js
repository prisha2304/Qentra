import User, { USER_ROLES } from '../models/User.js';
import asyncHandler from '../utils/asyncHandler.js';
import { AUTH_COOKIE_NAME, verifyToken } from '../utils/jwt.js';

const VALID_ROLES = new Set(Object.values(USER_ROLES));

/**
 * Authenticate requests using the HTTP-only "token" cookie and load the user from MongoDB.
 */
export const protect = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.[AUTH_COOKIE_NAME];

  if (!token) {
    res.status(401);
    throw new Error('Not authenticated. Please sign in.');
  }

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch (error) {
    res.status(401);
    if (error.name === 'TokenExpiredError') {
      throw new Error('Session expired. Please sign in again.');
    }
    throw new Error('Invalid authentication token.');
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    res.status(401);
    throw new Error('Authenticated user no longer exists.');
  }

  if (!user.isActive) {
    res.status(403);
    throw new Error('Account is inactive. Please contact support.');
  }

  req.user = {
    id: user._id.toString(),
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
  };

  next();
});

/**
 * Restrict route access to users whose role is in the allowed list.
 */
export const authorizeRoles = (...allowedRoles) => {
  const invalidRoles = allowedRoles.filter((role) => !VALID_ROLES.has(role));
  if (invalidRoles.length > 0) {
    throw new Error(`Invalid role(s) in authorizeRoles: ${invalidRoles.join(', ')}`);
  }

  return (req, res, next) => {
    if (!req.user) {
      res.status(401);
      throw new Error('Not authenticated.');
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403);
      throw new Error('Access denied. Insufficient permissions.');
    }

    next();
  };
};
