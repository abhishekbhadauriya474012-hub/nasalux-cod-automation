import { PrismaClient } from '@prisma/client';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Standardize absolute database file path across environments and test runners
const defaultDbPath = path.resolve(__dirname, '../../prisma/dev.db').replace(/\\/g, '/');
const dbUrl = process.env.DATABASE_URL || `file:${defaultDbPath}`;

export const prisma = new PrismaClient({
  datasources: {
    db: {
      url: dbUrl.startsWith('file:') ? `file:${defaultDbPath}` : dbUrl,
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
