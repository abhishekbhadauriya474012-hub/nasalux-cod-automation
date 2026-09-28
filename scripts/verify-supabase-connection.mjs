import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../apps/api/.env') });

const dbUrl = process.env.DATABASE_URL;
const directUrl = process.env.DIRECT_URL;

const isConfigured = (val) => {
  return Boolean(val && !val.includes('[YOUR-PASSWORD]') && val.startsWith('postgresql://'));
};

const hasDatabaseUrl = isConfigured(dbUrl);
const hasDirectUrl = isConfigured(directUrl);

console.log(JSON.stringify({
  databaseUrlConfigured: hasDatabaseUrl,
  directUrlConfigured: hasDirectUrl,
}));

if (!hasDatabaseUrl) {
  console.error('DATABASE_URL is missing or contains placeholder.');
  process.exit(1);
}

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: dbUrl,
    },
  },
});

async function testConnection() {
  try {
    const startTime = Date.now();
    const result = await prisma.$queryRawUnsafe('SELECT 1 as connected, current_database() as db_name, version() as pg_version');
    const elapsed = Date.now() - startTime;
    
    // Direct URL test
    const prismaDirect = new PrismaClient({
      datasources: {
        db: {
          url: directUrl,
        },
      },
    });

    const directStart = Date.now();
    const directResult = await prismaDirect.$queryRawUnsafe('SELECT 1 as direct_connected');
    const directElapsed = Date.now() - directStart;
    await prismaDirect.$disconnect();

    console.log(JSON.stringify({
      pooledConnection: 'PASS',
      directConnection: 'PASS',
      select1: 'PASS',
      pooledLatencyMs: elapsed,
      directLatencyMs: directElapsed,
      dbName: result[0]?.db_name || 'unknown',
      isPostgres: (result[0]?.pg_version || '').toLowerCase().includes('postgresql')
    }));

    await prisma.$disconnect();
    process.exit(0);
  } catch (err) {
    console.error(JSON.stringify({
      connection: 'FAIL',
      select1: 'FAIL',
      errorMessage: err.message ? err.message.replace(/postgresql:\/\/[^@]+@/g, 'postgresql://***:***@') : 'Unknown error'
    }));
    await prisma.$disconnect().catch(() => {});
    process.exit(1);
  }
}

testConnection();
