import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const resolvedDatabaseUrl =
  process.env.DATABASE_URL ||
  process.env.DATABASE_URL_POOLED ||
  process.env.PRISMA_DATABASE_URL ||
  process.env.POSTGRES_URL;

if (!process.env.DATABASE_URL && resolvedDatabaseUrl) {
  process.env.DATABASE_URL = resolvedDatabaseUrl;
}

if (!process.env.DIRECT_URL) {
  process.env.DIRECT_URL =
    process.env.PRISMA_DATABASE_URL ||
    process.env.POSTGRES_URL ||
    resolvedDatabaseUrl;
}

const globalForPrisma = globalThis;

const prisma = globalForPrisma.prisma ?? new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  datasources: {
    db: {
      url: resolvedDatabaseUrl,
    },
  },
});

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

// Handle cleanup for serverless environments
if (process.env.NODE_ENV === 'production') {
  process.on('beforeExit', async () => {
    await prisma.$disconnect();
  });
}

export default prisma;
