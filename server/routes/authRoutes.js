import { Router } from 'express';
import {
  getFavorites,
  getMe,
  login,
  logout,
  register,
  toggleFavoriteBusiness,
  updateProfile,
} from '../controllers/authController.js';
import {
  getGoogleOAuthStatus,
  handleGoogleOAuthCallback,
  startGoogleOAuth,
} from '../controllers/googleAuthController.js';
import {
  changePhoneNumber,
  deleteProfileAddress,
  deleteProfileAvatar,
  geocodeAddress,
  getLocationConfig,
  requestPhoneOtp,
  updateProfileAddress,
  uploadProfileAvatar,
  verifyPhoneOtp,
} from '../controllers/identityController.js';
import { protect } from '../middleware/authMiddleware.js';
import { createRateLimiter } from '../middleware/securityMiddleware.js';

const router = Router();
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX) || (process.env.NODE_ENV === 'production' ? 30 : 300),
  message: 'Too many authentication attempts. Please try again later.',
});

const otpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.OTP_RATE_LIMIT_MAX) || (process.env.NODE_ENV === 'production' ? 15 : 100),
  message: 'Too many verification attempts. Please try again later.',
});

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/logout', logout);
router.get('/google/status', getGoogleOAuthStatus);
router.get('/google/start', authLimiter, startGoogleOAuth);
router.get('/google/callback', handleGoogleOAuthCallback);
router.get('/me', protect, getMe);
router.patch('/profile', protect, updateProfile);
router.post('/profile/avatar', protect, uploadProfileAvatar);
router.delete('/profile/avatar', protect, deleteProfileAvatar);
router.patch('/profile/address', protect, updateProfileAddress);
router.delete('/profile/address', protect, deleteProfileAddress);
router.post('/phone/request-otp', protect, otpLimiter, requestPhoneOtp);
router.post('/phone/verify-otp', protect, otpLimiter, verifyPhoneOtp);
router.post('/phone/change', protect, changePhoneNumber);
router.get('/location/config', protect, getLocationConfig);
router.get('/location/geocode', protect, geocodeAddress);
router.get('/favorites', protect, getFavorites);
router.post('/favorites/:businessId', protect, toggleFavoriteBusiness);

export default router;
