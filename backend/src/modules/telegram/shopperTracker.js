import prisma from '../../config/prisma.js';

let tableReadyPromise = null;

export async function ensureShoppersTable() {
  if (!tableReadyPromise) {
    tableReadyPromise = (async () => {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS bot_shoppers (
          telegram_id TEXT PRIMARY KEY,
          first_name TEXT NOT NULL DEFAULT '',
          last_name TEXT NOT NULL DEFAULT '',
          username TEXT NOT NULL DEFAULT '',
          is_admin BOOLEAN NOT NULL DEFAULT FALSE,
          visits_count INT NOT NULL DEFAULT 1,
          first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
    })().catch((err) => {
      tableReadyPromise = null;
      throw err;
    });
  }
  return tableReadyPromise;
}

export async function recordBotShopper(tgUser, isAdmin = false) {
  if (!tgUser?.id || process.env.NODE_ENV === 'test') return;
  try {
    await ensureShoppersTable();
    await prisma.$executeRawUnsafe(
      `INSERT INTO bot_shoppers (telegram_id, first_name, last_name, username, is_admin, visits_count, first_seen_at, last_seen_at)
       VALUES ($1, $2, $3, $4, $5, 1, NOW(), NOW())
       ON CONFLICT (telegram_id) DO UPDATE SET
         first_name = EXCLUDED.first_name,
         last_name = EXCLUDED.last_name,
         username = EXCLUDED.username,
         is_admin = EXCLUDED.is_admin,
         visits_count = bot_shoppers.visits_count + 1,
         last_seen_at = NOW()`,
      String(tgUser.id),
      tgUser.first_name || '',
      tgUser.last_name || '',
      tgUser.username || '',
      Boolean(isAdmin),
    );
  } catch {
    // Non-fatal: never block session auth if analytics write fails
  }
}
