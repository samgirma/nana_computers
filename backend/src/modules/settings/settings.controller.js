import prisma from '../../config/prisma.js';

function getDefaultSettings() {
  const adminUsername = (process.env.ADMIN_TELEGRAM_USERNAME || 'NahiNano').replace(/^@/, '');
  const botUsername = (process.env.TELEGRAM_BOT_USERNAME || 'NanocomputechBot').replace(/^@/, '');
  return {
    siteName: 'Nano Computech',
    whatsappNumber: '+251993818213',
    callNumber1: '0993818213',
    callNumber2: '0915528972',
    telegramHandle: 'NahiNano',
    adminTelegramUsername: adminUsername,
    adminUsername,
    inquiryTemplate:
      'Hi! I am interested in {title} listed at {price} {currency}. Is it still available?',
    currency: 'ETB',
    miniAppUrl: '',
    contactEmail: '',
    facebookUrl: '',
    instagramUrl: '',
    tiktokUrl: '',
    youtubeUrl: '',
    location: 'KKare Building | Mexico | ኬኬር ህንፃ | ሜክሲኮ',
    businessHours: 'Mon – Sat, 9:00 AM – 7:00 PM',
    shopGoogleMapUrl: 'https://maps.app.goo.gl/SzW1JdVqBqnQw8Ea7',
    shopMapAddress: 'KKare Building | Mexico | ኬኬር ህንፃ | ሜክሲኮ',
  };
}

function normalizeSettings(rows) {
  const defaults = getDefaultSettings();
  const settings = { ...defaults };
  for (const row of rows) {
    settings[row.key] = row.value;
  }
  const resolvedAdmin = (
    settings.adminUsername ||
    settings.adminTelegramUsername ||
    defaults.adminUsername
  )
    .toString()
    .replace(/^@/, '');
  settings.adminUsername = resolvedAdmin;
  settings.adminTelegramUsername = resolvedAdmin;
  if (!settings.telegramHandle) {
    settings.telegramHandle = resolvedAdmin;
  }
  return settings;
}

export async function getSettings(_req, res) {
  try {
    const rows = await prisma.setting.findMany();
    return res.json({ success: true, data: normalizeSettings(rows) });
  } catch (err) {
    console.error('[Settings] Fetch error:', err);
    return res.status(500).json({ success: false, error: 'Failed to fetch settings' });
  }
}

export async function updateSettings(req, res) {
  try {
    const updates = req.body;
    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
      return res.status(400).json({ success: false, error: 'Invalid request body' });
    }

    const normalizedUpdates = { ...updates };
    if (normalizedUpdates.adminUsername !== undefined) {
      const clean = String(normalizedUpdates.adminUsername).replace(/^@/, '').trim();
      normalizedUpdates.adminUsername = clean;
      normalizedUpdates.adminTelegramUsername = clean;
    } else if (normalizedUpdates.adminTelegramUsername !== undefined) {
      const clean = String(normalizedUpdates.adminTelegramUsername).replace(/^@/, '').trim();
      normalizedUpdates.adminUsername = clean;
      normalizedUpdates.adminTelegramUsername = clean;
    }

    const upserts = Object.entries(normalizedUpdates).map(([key, value]) =>
      prisma.setting.upsert({
        where: { key },
        update: { value },
        create: { key, value },
      }),
    );

    await Promise.all(upserts);

    const rows = await prisma.setting.findMany();
    return res.json({ success: true, data: normalizeSettings(rows) });
  } catch (err) {
    console.error('[Settings] Update error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update settings' });
  }
}
