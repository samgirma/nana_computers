# Stage 1: Build React SPA frontend
FROM node:22-alpine AS frontend-builder
WORKDIR /app/public-website

COPY public-website/package*.json ./
RUN npm ci

COPY public-website/ ./
RUN node node_modules/vite/bin/vite.js build

# Stage 2: Production Express + Prisma + Static Frontend
FROM node:22-alpine AS production
WORKDIR /app/backend

ENV NODE_ENV=production

COPY backend/package*.json ./
RUN npm ci --omit=dev

COPY backend/prisma ./prisma
RUN npx prisma generate

COPY backend/src ./src
COPY --from=frontend-builder /app/public-website/dist /app/public-website/dist

ENV PORT=5000
EXPOSE 5000

CMD ["node", "src/server.js"]
