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
import { protect } from '../middleware/authMiddleware.js';
import { createRateLimiter } from '../middleware/securityMiddleware.js';

const router = Router();
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX) || (process.env.NODE_ENV === 'production' ? 30 : 300),
  message: 'Too many authentication attempts. Please try again later.',
});

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/logout', logout);
router.get('/me', protect, getMe);
router.patch('/profile', protect, updateProfile);
router.get('/favorites', protect, getFavorites);
router.post('/favorites/:businessId', protect, toggleFavoriteBusiness);

export default router;
