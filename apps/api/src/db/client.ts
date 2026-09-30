import { PrismaClient } from '@prisma/client';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Standardize absolute database file path across environments and test runners
const defaultDbPath = path.resolve(__dirname, '../../prisma/dev.db').replace(/\\/g, '/');
const isTestOrSqlite =
  process.env.NODE_ENV === 'test' ||
  process.env.VITEST === 'true' ||
  !process.env.DATABASE_URL ||
  process.env.DATABASE_URL.startsWith('file:');

const dbUrl = isTestOrSqlite ? `file:${defaultDbPath}` : process.env.DATABASE_URL!;
process.env.DATABASE_URL = dbUrl;

export const prisma = new PrismaClient({
  datasources: {
    db: {
      url: dbUrl,
    },
  },
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

export async function connectDatabase(): Promise<void> {
  try {
    await prisma.$connect();
  } catch (error) {
    console.error('Failed to connect to database:', error);
    throw error;
  }
}

/**
 * Executes a simple ping query to check database connectivity for readiness probes.
 */
export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch (error) {
    return false;
  }
}
