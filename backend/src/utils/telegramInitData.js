import crypto from 'crypto';

/**
 * Verify Telegram Mini App `initData` using HMAC-SHA-256 ("WebAppData" key).
 *
 * @param {string} initData - Raw `Telegram.WebApp.initData` query string.
 * @param {string} botToken - Telegram Bot token from @BotFather.
 * @param {number} [maxAgeSec=86400] - Maximum allowed age of `auth_date` in seconds.
 * @returns {{ valid: boolean, error?: string, user?: object, authDate?: number, queryId?: string|null, startParam?: string|null }}
 */
export function verifyTelegramInitData(initData, botToken, maxAgeSec = 86400) {
  if (!initData || typeof initData !== 'string') {
    return { valid: false, error: 'Missing initData' };
  }
  if (!botToken || typeof botToken !== 'string') {
    return { valid: false, error: 'BOT_TOKEN is not configured' };
  }

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) {
    return { valid: false, error: 'Missing or invalid initData hash' };
  }

  const authDateRaw = params.get('auth_date');
  const authDate = Number(authDateRaw);
  if (!authDateRaw || !Number.isFinite(authDate) || authDate <= 0) {
    return { valid: false, error: 'Missing or invalid auth_date' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (maxAgeSec > 0 && nowSec - authDate > maxAgeSec) {
    return { valid: false, error: 'initData has expired' };
  }
  if (authDate > nowSec + 300) {
    return { valid: false, error: 'initData auth_date is in the future' };
  }

  const pairs = [];
  for (const [key, value] of params.entries()) {
    if (key === 'hash') continue;
    pairs.push([key, value]);
  }
  pairs.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

  const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join('\n');

  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();

  const computedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const computedBuf = Buffer.from(computedHash, 'hex');
  const providedBuf = Buffer.from(hash, 'hex');

  if (
    computedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(computedBuf, providedBuf)
  ) {
    return { valid: false, error: 'Invalid initData signature' };
  }

  let user = null;
  const userRaw = params.get('user');
  if (userRaw) {
    try {
      user = JSON.parse(userRaw);
    } catch {
      return { valid: false, error: 'Malformed user payload in initData' };
    }
  }

  if (!user || typeof user.id === 'undefined') {
    return { valid: false, error: 'Missing Telegram user in initData' };
  }

  return {
    valid: true,
    user,
    authDate,
    queryId: params.get('query_id'),
    startParam: params.get('start_param'),
  };
}
