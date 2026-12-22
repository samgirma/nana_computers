import { Router } from 'express';
import { processImages, optimizeImages } from '../../utils/imageProcessor.js';
import { validateListingAttributes } from './dynamic.validation.js';
import { requireAdmin } from '../../middleware/telegramAuth.js';
import {
  createListing,
  getListings,
  getListingById,
  updateListing,
  deleteListing,
} from './listing.controller.js';

const router = Router();

router.get('/', requireAdmin, getListings);
router.get('/:id', requireAdmin, getListingById);

const protectedWriteMiddleware = [
  requireAdmin,
  processImages,
  optimizeImages,
  validateListingAttributes(),
];

router.post('/', ...protectedWriteMiddleware, createListing);
router.patch('/:id', ...protectedWriteMiddleware, updateListing);
router.delete('/:id', requireAdmin, deleteListing);

export default router;
