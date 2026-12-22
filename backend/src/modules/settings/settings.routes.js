import { Router } from 'express';
import { getSettings, updateSettings } from './settings.controller.js';
import { requireAdmin } from '../../middleware/telegramAuth.js';

const router = Router();

router.get('/', getSettings);
router.put('/', requireAdmin, updateSettings);
router.patch('/', requireAdmin, updateSettings);

export default router;
