import { Router } from 'express';
import { requireAdmin } from '../../middleware/telegramAuth.js';
import {
  getAllCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
} from './category.controller.js';

const router = Router();

// Public: anyone can read categories (public website needs this)
router.get('/', getAllCategories);
router.get('/:id', getCategoryById);

// Admin-only: write operations require Telegram admin auth
router.post('/', requireAdmin, createCategory);
router.patch('/:id', requireAdmin, updateCategory);
router.delete('/:id', requireAdmin, deleteCategory);

export default router;
