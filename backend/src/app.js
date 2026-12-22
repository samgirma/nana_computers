import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import { telegramAuthMiddleware } from './middleware/telegramAuth.js';
import sessionRoutes from './modules/telegram/session.routes.js';
import adminStatsRoutes from './modules/telegram/adminStats.routes.js';
import dmRoutes from './modules/telegram/dm.routes.js';
import userRoutes from './modules/users/user.routes.js';
import agentCodeRoutes from './modules/users/agentCode.routes.js';
import categoryRoutes from './modules/properties/category.routes.js';
import listingRoutes from './modules/properties/listing.routes.js';
import productRoutes from './modules/properties/product.routes.js';
import publicRoutes from './modules/properties/public.routes.js';
import syndicationRoutes from './modules/syndication/syndication.routes.js';
import notificationRoutes from './modules/notifications/notification.routes.js';
import commissionRoutes from './modules/commissions/commission.routes.js';
import settingsRoutes from './modules/settings/settings.routes.js';
import shopSettingsRoutes from './modules/settings/shopSettings.routes.js';
import seedCategoriesRoutes from './modules/properties/seedCategories.routes.js';
import { DynamicValidationError } from './modules/properties/dynamic.validation.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.set('etag', false);

// Prevent caching of API responses while allowing static assets to cache normally.
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const allowedOriginsEnv = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map((origin) => origin.trim())
  : [];

const devOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:5173',
  'http://localhost:5174',
];

const allowedOrigins = [...new Set([...allowedOriginsEnv, ...devOrigins])];

// CORS for independent frontend & backend deployments (Vercel, Telegram Web, local dev)
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const isVercelPreview =
    typeof origin === 'string' && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin);
  const allowed =
    allowedOrigins.includes(origin) ||
    isVercelPreview ||
    origin === 'https://web.telegram.org' ||
    /^http:\/\/192\.168\.\d+\.\d+:\d+$/.test(origin) ||
    /^http:\/\/10\.\d+\.\d+\.\d+:\d+$/.test(origin) ||
    (!origin && process.env.NODE_ENV !== 'production');

  if (allowed && origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type,Authorization,X-Requested-With,X-Telegram-Init-Data',
  );
  res.setHeader('Vary', 'Origin');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return next();
});

// Telegram Mini Apps run inside an iframe on web.telegram.org and load telegram-web-app.js
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    frameguard: false,
  }),
);

app.use(morgan('dev'));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', brand: 'Nano Computech', timestamp: new Date().toISOString() });
});

// Attach verified Telegram user & admin flag to every request
app.use(telegramAuthMiddleware());

// Telegram Mini App primary endpoints
app.use('/api/session', sessionRoutes);
app.use('/api/auth/telegram', sessionRoutes);
app.use('/api/admin', adminStatsRoutes);
app.use('/api/dm', dmRoutes);
app.use('/api/products', productRoutes);
app.use('/api/shop-settings', shopSettingsRoutes);

// Existing domain routes (preserved)
app.use('/api/auth', userRoutes);
app.use('/api/auth', agentCodeRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/listings', listingRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/syndication', syndicationRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/commissions', commissionRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/admin/seed-categories', seedCategoriesRoutes);

if (process.env.STORAGE_PROVIDER !== 'cloudinary') {
  app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));
}

// Serve compiled React SPA in production (or whenever dist/ exists)
const distPath = process.env.FRONTEND_DIST_PATH
  ? path.resolve(process.env.FRONTEND_DIST_PATH)
  : path.resolve(__dirname, '../../public-website/dist');

if (fs.existsSync(path.join(distPath, 'index.html'))) {
  app.use(express.static(distPath, { index: false }));
  app.get(/^(?!\/api|\/uploads|\/health).*/, (_req, res, next) => {
    const indexFile = path.join(distPath, 'index.html');
    if (!fs.existsSync(indexFile)) {
      return next();
    }
    return res.sendFile(indexFile);
  });
}

app.use((err, _req, res, _next) => {
  if (err instanceof DynamicValidationError) {
    return res.status(err.statusCode).json({
      success: false,
      error: err.message,
      details: err.errors,
    });
  }

  if (err.code === 'P2002') {
    return res.status(409).json({
      success: false,
      error: 'A record with that value already exists',
    });
  }

  if (err.code === 'P2025') {
    return res.status(404).json({
      success: false,
      error: 'Record not found',
    });
  }

  if (err.name === 'MulterError') {
    return res.status(400).json({
      success: false,
      error: `Upload error: ${err.message}`,
    });
  }

  console.error('[Server] Unhandled error:', err);
  return res.status(err.statusCode || 500).json({
    success: false,
    error:
      process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err.message || 'Internal server error',
  });
});

export default app;
