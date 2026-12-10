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

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.post('/logout', logout);
router.get('/me', protect, getMe);
router.patch('/profile', protect, updateProfile);
router.get('/favorites', protect, getFavorites);
router.post('/favorites/:businessId', protect, toggleFavoriteBusiness);

export default router;
