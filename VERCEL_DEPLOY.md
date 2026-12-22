# Vercel Independent Deployment Guide (Frontend + Backend)

Deploy **two separate Vercel projects** from the same GitHub repository (`samgirma/nana_computers`):

---

## 1. Backend Project (`backend/`)
- **Root Directory**: `backend`
- **Build Command**: `npm run vercel-build` (runs `npx prisma generate`)
- **Output Directory**: *(leave empty — uses `backend/vercel.json` + `backend/api/index.js`)*

### Required Environment Variables (Backend)
- `DATABASE_URL` — Supabase Transaction Pooler URL (`postgresql://...pooler.supabase.com:6543/postgres?pgbouncer=true`)
- `DIRECT_URL` — Supabase Session Pooler URL (`postgresql://...pooler.supabase.com:5432/postgres`)
- `BOT_TOKEN` — Telegram Bot token (`9291063056:AAER_WeNUd9CnwYwLlciH4FqiWbze1hNw10`)
- `TELEGRAM_BOT_USERNAME` — `NanocomputechBot`
- `ADMIN_TELEGRAM_USERNAME` — `Code_Architect01`
- `ADMIN_TELEGRAM_IDS` — Comma-separated numeric Telegram user IDs (from `@userinfobot`)
- `ALLOWED_ORIGINS` — Your deployed frontend URL (e.g. `https://nano-computech.vercel.app`)
- `STORAGE_PROVIDER` — `cloudinary` *(recommended on Vercel Serverless since local disk is ephemeral)*
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER` (`nanocomputech/listings`)

---

## 2. Frontend Project (`public-website/`)
- **Root Directory**: `public-website`
- **Framework Preset**: `Vite` (configured in `public-website/vercel.json`)
- **Build Command**: `npm run build`
- **Output Directory**: `dist`

### Required Environment Variables (Frontend)
- `VITE_API_URL` — Your deployed Vercel Backend URL (e.g. `https://nano-computech-api.vercel.app`, no trailing slash)
- `VITE_TELEGRAM_BOT_USERNAME` — `NanocomputechBot`
- `VITE_SITE_URL` — Your deployed Vercel Frontend URL (e.g. `https://nano-computech.vercel.app`)

---

## 3. Connect to Telegram (`@BotFather`)
1. Open `@BotFather` -> `/mybots` -> `@NanocomputechBot` -> **Bot Settings** -> **Menu Button** (or `/setmenubutton`).
2. Set the Mini App URL to your **Frontend Vercel HTTPS URL** (`https://...vercel.app`).
