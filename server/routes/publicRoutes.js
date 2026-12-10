import { Router } from 'express';
import {
  discoverBusinesses,
  getPublicBusinessProfile,
} from '../controllers/publicController.js';

const router = Router();

router.get('/businesses', discoverBusinesses);
router.get('/businesses/:slugOrId', getPublicBusinessProfile);

export default router;
