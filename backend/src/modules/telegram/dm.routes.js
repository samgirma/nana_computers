import { Router } from 'express';
import crypto from 'crypto';
import axios from 'axios';
import prisma from '../../config/prisma.js';
import { requireAdmin, getAdminTelegramIds } from '../../middleware/telegramAuth.js';

const router = Router();

let tableReadyPromise = null;

async function ensureDmTable() {
  if (!tableReadyPromise) {
    tableReadyPromise = (async () => {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS dm_messages (
          id TEXT PRIMARY KEY,
          shopper_id TEXT NOT NULL,
          shopper_name TEXT NOT NULL DEFAULT '',
          shopper_username TEXT NOT NULL DEFAULT '',
          sender_role TEXT NOT NULL,
          product_title TEXT,
          product_image TEXT,
          product_price DOUBLE PRECISION,
          message TEXT NOT NULL,
          is_read_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
          is_read_by_shopper BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await prisma.$executeRawUnsafe(
        `CREATE INDEX IF NOT EXISTS idx_dm_messages_shopper_id ON dm_messages (shopper_id, created_at)`,
      );
    })().catch((err) => {
      tableReadyPromise = null;
      throw err;
    });
  }
  return tableReadyPromise;
}

function requireTelegramUser(req, res, next) {
  if (!req.tgUser) {
    return res.status(401).json({
      success: false,
      error: req.tgAuthError || 'Unauthorized: valid Telegram initData required',
    });
  }
  return next();
}

async function notifyAdminsOnTelegram(shopperName, shopperUsername, productTitle, message) {
  const botToken = process.env.BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN;
  const adminIds = getAdminTelegramIds();
  if (!botToken || adminIds.length === 0) return;

  const senderLabel = shopperUsername ? `${shopperName} (@${shopperUsername})` : shopperName;
  const header = productTitle ? `New DM about ${productTitle}` : 'New Customer DM';
  const text = `${header}\nFrom: ${senderLabel}\n\n${message}`;

  await Promise.allSettled(
    adminIds.map((chatId) =>
      axios.post(
        `https://api.telegram.org/bot${botToken}/sendMessage`,
        { chat_id: chatId, text },
        { timeout: 5000 },
      ),
    ),
  );
}

// Shopper: list my DM thread with Admin
router.get('/messages', requireTelegramUser, async (req, res, next) => {
  try {
    await ensureDmTable();
    const shopperId = String(req.tgUser.id);

    const messages = await prisma.$queryRawUnsafe(
      `SELECT id, shopper_id AS "shopperId", shopper_name AS "shopperName", shopper_username AS "shopperUsername",
              sender_role AS "senderRole", product_title AS "productTitle", product_image AS "productImage",
              product_price AS "productPrice", message, is_read_by_admin AS "isReadByAdmin",
              is_read_by_shopper AS "isReadByShopper", created_at AS "createdAt"
       FROM dm_messages
       WHERE shopper_id = $1
       ORDER BY created_at ASC
       LIMIT 200`,
      shopperId,
    );

    await prisma.$executeRawUnsafe(
      `UPDATE dm_messages SET is_read_by_shopper = TRUE WHERE shopper_id = $1 AND is_read_by_shopper = FALSE`,
      shopperId,
    );

    return res.json({ success: true, data: messages });
  } catch (err) {
    return next(err);
  }
});

// Shopper: send a DM or product inquiry to Admin
router.post('/messages', requireTelegramUser, async (req, res, next) => {
  try {
    await ensureDmTable();
    const { message, productTitle, productImage, productPrice } = req.body || {};
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ success: false, error: 'Message text is required' });
    }

    const id = crypto.randomUUID();
    const shopperId = String(req.tgUser.id);
    const shopperName = [req.tgUser.first_name, req.tgUser.last_name].filter(Boolean).join(' ') || 'Customer';
    const shopperUsername = req.tgUser.username || '';

    await prisma.$executeRawUnsafe(
      `INSERT INTO dm_messages
        (id, shopper_id, shopper_name, shopper_username, sender_role, product_title, product_image, product_price, message, is_read_by_admin, is_read_by_shopper)
       VALUES ($1, $2, $3, $4, 'SHOPPER', $5, $6, $7, $8, FALSE, TRUE)`,
      id,
      shopperId,
      shopperName,
      shopperUsername,
      productTitle ? String(productTitle) : null,
      productImage ? String(productImage) : null,
      productPrice !== undefined && productPrice !== null ? Number(productPrice) : null,
      message.trim(),
    );

    // Best-effort Telegram push notification to admins
    notifyAdminsOnTelegram(shopperName, shopperUsername, productTitle, message.trim()).catch(() => {});

    const [created] = await prisma.$queryRawUnsafe(
      `SELECT id, shopper_id AS "shopperId", shopper_name AS "shopperName", shopper_username AS "shopperUsername",
              sender_role AS "senderRole", product_title AS "productTitle", product_image AS "productImage",
              product_price AS "productPrice", message, created_at AS "createdAt"
       FROM dm_messages WHERE id = $1`,
      id,
    );

    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    return next(err);
  }
});

// Unread DM count for current user (shopper or admin)
router.get('/unread', requireTelegramUser, async (req, res, next) => {
  try {
    await ensureDmTable();
    if (req.isAdmin) {
      const rows = await prisma.$queryRawUnsafe(
        `SELECT COUNT(*)::int AS count FROM dm_messages WHERE is_read_by_admin = FALSE`,
      );
      return res.json({ success: true, unreadCount: rows[0]?.count || 0 });
    }

    const shopperId = String(req.tgUser.id);
    const rows = await prisma.$queryRawUnsafe(
      `SELECT COUNT(*)::int AS count FROM dm_messages WHERE shopper_id = $1 AND is_read_by_shopper = FALSE`,
      shopperId,
    );
    return res.json({ success: true, unreadCount: rows[0]?.count || 0 });
  } catch (err) {
    return next(err);
  }
});

// Admin: list all customer DM threads
router.get('/threads', requireAdmin, async (_req, res, next) => {
  try {
    await ensureDmTable();
    const threads = await prisma.$queryRawUnsafe(`
      SELECT DISTINCT ON (shopper_id)
        shopper_id AS "shopperId",
        shopper_name AS "shopperName",
        shopper_username AS "shopperUsername",
        message AS "lastMessage",
        product_title AS "lastProductTitle",
        created_at AS "lastMessageAt",
        (SELECT COUNT(*)::int FROM dm_messages u WHERE u.shopper_id = dm_messages.shopper_id AND u.is_read_by_admin = FALSE) AS "unreadCount"
      FROM dm_messages
      ORDER BY shopper_id, created_at DESC
    `);

    threads.sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
    return res.json({ success: true, data: threads });
  } catch (err) {
    return next(err);
  }
});

// Admin: get messages for a specific shopper thread & mark read
router.get('/threads/:shopperId', requireAdmin, async (req, res, next) => {
  try {
    await ensureDmTable();
    const { shopperId } = req.params;

    const messages = await prisma.$queryRawUnsafe(
      `SELECT id, shopper_id AS "shopperId", shopper_name AS "shopperName", shopper_username AS "shopperUsername",
              sender_role AS "senderRole", product_title AS "productTitle", product_image AS "productImage",
              product_price AS "productPrice", message, created_at AS "createdAt"
       FROM dm_messages
       WHERE shopper_id = $1
       ORDER BY created_at ASC
       LIMIT 300`,
      shopperId,
    );

    await prisma.$executeRawUnsafe(
      `UPDATE dm_messages SET is_read_by_admin = TRUE WHERE shopper_id = $1 AND is_read_by_admin = FALSE`,
      shopperId,
    );

    return res.json({ success: true, data: messages });
  } catch (err) {
    return next(err);
  }
});

// Admin: reply to a shopper thread
router.post('/threads/:shopperId/reply', requireAdmin, async (req, res, next) => {
  try {
    await ensureDmTable();
    const { shopperId } = req.params;
    const { message } = req.body || {};
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ success: false, error: 'Reply message is required' });
    }

    const id = crypto.randomUUID();
    const existing = await prisma.$queryRawUnsafe(
      `SELECT shopper_name AS "shopperName", shopper_username AS "shopperUsername"
       FROM dm_messages WHERE shopper_id = $1 ORDER BY created_at DESC LIMIT 1`,
      shopperId,
    );

    await prisma.$executeRawUnsafe(
      `INSERT INTO dm_messages
        (id, shopper_id, shopper_name, shopper_username, sender_role, message, is_read_by_admin, is_read_by_shopper)
       VALUES ($1, $2, $3, $4, 'ADMIN', $5, TRUE, FALSE)`,
      id,
      shopperId,
      existing[0]?.shopperName || 'Customer',
      existing[0]?.shopperUsername || '',
      message.trim(),
    );

    const [created] = await prisma.$queryRawUnsafe(
      `SELECT id, shopper_id AS "shopperId", shopper_name AS "shopperName", shopper_username AS "shopperUsername",
              sender_role AS "senderRole", product_title AS "productTitle", product_image AS "productImage",
              product_price AS "productPrice", message, created_at AS "createdAt"
       FROM dm_messages WHERE id = $1`,
      id,
    );

    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    return next(err);
  }
});

export default router;
