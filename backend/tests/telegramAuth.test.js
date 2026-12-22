import crypto from 'crypto';
import request from 'supertest';
import { jest } from '@jest/globals';
import { verifyTelegramInitData } from '../src/utils/telegramInitData.js';
import app from '../src/app.js';

function signInitData(paramsObj, botToken) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(paramsObj)) {
    params.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
  }
  const pairs = [];
  for (const [k, v] of params.entries()) {
    pairs.push([k, v]);
  }
  pairs.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

describe('Telegram initData verification & admin guards', () => {
  const TEST_BOT_TOKEN = '999999:TEST_BOT_TOKEN_FOR_UNIT_TESTS';
  const ADMIN_ID = 111222333;
  const NON_ADMIN_ID = 444555666;

  beforeAll(() => {
    process.env.BOT_TOKEN = TEST_BOT_TOKEN;
    process.env.ADMIN_TELEGRAM_IDS = String(ADMIN_ID);
  });

  test('verifyTelegramInitData accepts a valid signature', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const initData = signInitData(
      {
        auth_date: nowSec,
        query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
        user: { id: ADMIN_ID, first_name: 'Admin', username: 'nanoadmin' },
      },
      TEST_BOT_TOKEN,
    );

    const result = verifyTelegramInitData(initData, TEST_BOT_TOKEN);
    expect(result.valid).toBe(true);
    expect(result.user.id).toBe(ADMIN_ID);
  });

  test('verifyTelegramInitData rejects tampered hash', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const initData = signInitData(
      {
        auth_date: nowSec,
        user: { id: ADMIN_ID, first_name: 'Admin' },
      },
      TEST_BOT_TOKEN,
    );
    const tampered = initData.replace(/hash=[0-9a-f]{64}/, `hash=${'0'.repeat(64)}`);

    const result = verifyTelegramInitData(tampered, TEST_BOT_TOKEN);
    expect(result.valid).toBe(false);
  });

  test('verifyTelegramInitData rejects expired auth_date', () => {
    const oldSec = Math.floor(Date.now() / 1000) - 90000;
    const initData = signInitData(
      {
        auth_date: oldSec,
        user: { id: ADMIN_ID, first_name: 'Admin' },
      },
      TEST_BOT_TOKEN,
    );

    const result = verifyTelegramInitData(initData, TEST_BOT_TOKEN, 86400);
    expect(result.valid).toBe(false);
  });

  test('GET /api/session returns unauthenticated when no initData is sent', async () => {
    const res = await request(app).get('/api/session');
    expect(res.status).toBe(200);
    expect(res.body.authenticated).toBe(false);
    expect(res.body.isAdmin).toBe(false);
  });

  test('GET /api/session returns isAdmin=true for allowlisted admin', async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const initData = signInitData(
      {
        auth_date: nowSec,
        user: { id: ADMIN_ID, first_name: 'Nano', username: 'nanoadmin' },
      },
      TEST_BOT_TOKEN,
    );

    const res = await request(app)
      .get('/api/session')
      .set('Authorization', `tma ${initData}`);
    expect(res.status).toBe(200);
    expect(res.body.authenticated).toBe(true);
    expect(res.body.isAdmin).toBe(true);
    expect(res.body.user.id).toBe(ADMIN_ID);
  });

  test('POST /api/products returns 401 for missing/forged initData', async () => {
    const res = await request(app)
      .post('/api/products')
      .set('Authorization', 'tma user=%7B%22id%22%3A111222333%7D&auth_date=9999999999&hash=bad')
      .send({ title: 'Spoofed Laptop', price: 1000 });
    expect(res.status).toBe(401);
  });

  test('POST /api/products and PATCH /api/shop-settings return 403 for non-admin Telegram user', async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const nonAdminInitData = signInitData(
      {
        auth_date: nowSec,
        user: { id: NON_ADMIN_ID, first_name: 'Shopper', username: 'shopper' },
      },
      TEST_BOT_TOKEN,
    );

    const prodRes = await request(app)
      .post('/api/products')
      .set('Authorization', `tma ${nonAdminInitData}`)
      .send({ title: 'Unauthorized Laptop', price: 1000 });
    expect(prodRes.status).toBe(403);

    const settingsRes = await request(app)
      .patch('/api/shop-settings')
      .set('Authorization', `tma ${nonAdminInitData}`)
      .send({ adminUsername: 'hijacker' });
    expect(settingsRes.status).toBe(403);

    const statsRes = await request(app)
      .get('/api/admin/system-stats')
      .set('Authorization', `tma ${nonAdminInitData}`);
    expect(statsRes.status).toBe(403);
  });
});
