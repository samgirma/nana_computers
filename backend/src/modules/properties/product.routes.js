import { Router } from 'express';
import { requireAdmin } from '../../middleware/telegramAuth.js';
import { processImages, optimizeImages } from '../../utils/imageProcessor.js';
import {
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
} from './product.controller.js';

const router = Router();

function optionalMultipartUpload(req, res, next) {
  if (req.is('multipart/form-data')) {
    return processImages(req, res, (err) => {
      if (err) return next(err);
      return optimizeImages(req, res, next);
    });
  }
  return next();
}

router.get('/', listProducts);
router.get('/:id', getProduct);
router.post('/', requireAdmin, optionalMultipartUpload, createProduct);
router.patch('/:id', requireAdmin, optionalMultipartUpload, updateProduct);
router.delete('/:id', requireAdmin, deleteProduct);

export default router;
