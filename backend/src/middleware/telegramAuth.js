import { verifyTelegramInitData } from '../utils/telegramInitData.js';

export function getAdminTelegramIds() {
  const raw = process.env.ADMIN_TELEGRAM_IDS || '';
  return raw
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

export function extractInitData(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('tma ')) {
    return authHeader.slice(4).trim();
  }
  const customHeader = req.headers['x-telegram-init-data'];
  if (typeof customHeader === 'string' && customHeader.trim()) {
    return customHeader.trim();
  }
  return null;
}

/**
 * Attaches `req.tgUser` and `req.isAdmin` when a valid `tma` initData header
 * is present. Public routes continue unaffected when no header is supplied.
 */
export function telegramAuthMiddleware() {
  return (req, _res, next) => {
    req.tgUser = null;
    req.isAdmin = false;
    req.tgAuthError = null;

    const rawInitData = extractInitData(req);
    if (!rawInitData) {
      return next();
    }

    const botToken = process.env.BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN || '';
    const maxAgeSec = Number(process.env.INIT_DATA_MAX_AGE_SEC || 86400);
    const result = verifyTelegramInitData(rawInitData, botToken, maxAgeSec);

    if (!result.valid) {
      req.tgAuthError = result.error || 'Invalid Telegram initData';
      return next();
    }

    const adminIds = getAdminTelegramIds();
    req.tgUser = result.user;
    req.isAdmin = adminIds.includes(String(result.user.id));
    return next();
  };
}

/**
 * Route guard for admin-only endpoints.
 * Returns 401 when unauthenticated/invalid initData, 403 when user is not in ADMIN_TELEGRAM_IDS.
 */
export function requireAdmin(req, res, next) {
  if (!req.tgUser) {
    return res.status(401).json({
      success: false,
      error: req.tgAuthError || 'Unauthorized: valid Telegram initData required',
    });
  }

  if (!req.isAdmin) {
    return res.status(403).json({
      success: false,
      error: 'Forbidden: Telegram user is not authorized as admin',
    });
  }

  return next();
}
