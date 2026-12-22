import { Router } from 'express';
import { recordBotShopper } from './shopperTracker.js';

const router = Router();

function buildSessionPayload(req) {
  if (!req.tgUser) {
    return {
      success: true,
      authenticated: false,
      isAdmin: false,
      user: null,
    };
  }

  return {
    success: true,
    authenticated: true,
    isAdmin: Boolean(req.isAdmin),
    user: {
      id: req.tgUser.id,
      firstName: req.tgUser.first_name || '',
      lastName: req.tgUser.last_name || '',
      username: req.tgUser.username || '',
      photoUrl: req.tgUser.photo_url || '',
    },
  };
}

router.get('/', async (req, res) => {
  if (req.tgUser) {
    await recordBotShopper(req.tgUser, req.isAdmin);
  }
  res.json(buildSessionPayload(req));
});

router.post('/', async (req, res) => {
  if (req.tgUser) {
    await recordBotShopper(req.tgUser, req.isAdmin);
  }
  res.json(buildSessionPayload(req));
});

export default router;
