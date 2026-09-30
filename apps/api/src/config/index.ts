import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from .env files
dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export interface AppConfig {
  nodeEnv: string;
  port: number;
  corsOrigins: string[];
  databaseUrl: string;
  demoMode: boolean;
  shopify: {
    storeDomain: string;
    clientId: string;
    clientSecret: string;
    adminAccessToken: string;
    apiVersion: string;
    webhookSecret: string;
  };
  whatsapp: {
    provider: 'mock' | 'meta';
    meta: {
      accessToken: string;
      phoneNumberId: string;
      wabaId: string;
      verifyToken: string;
      appSecret: string;
      apiVersion: string;
      templateName: string;
      confirmedTemplateName: string;
    };
  };
  cod: {
    paymentMethods: string[];
    sourceNames: string[];
  };
  resendCooldownMinutes: number;
  autoCancelShopifyOrder: boolean;
}

const parseCommaSeparated = (val?: string): string[] => {
  if (!val) return [];
  return val
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

const resolveDatabaseUrl = (): string => {
  if (process.env.NODE_ENV === 'test' || process.env.VITEST === 'true') {
    const dbPath = path.resolve(__dirname, '../../prisma/dev.db').replace(/\\/g, '/');
    return `file:${dbPath}`;
  }
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl || rawUrl.startsWith('file:')) {
    const dbPath = path.resolve(__dirname, '../../prisma/dev.db').replace(/\\/g, '/');
    return `file:${dbPath}`;
  }
  return rawUrl;
};

const resolveDemoMode = (nodeEnv: string): boolean => {
  if (process.env.DEMO_MODE !== undefined) {
    return process.env.DEMO_MODE === 'true';
  }
  // Production defaults to DEMO_MODE=false, development/test default to true
  return nodeEnv !== 'production';
};

const nodeEnv = process.env.NODE_ENV || 'development';

export const config: AppConfig = {
  nodeEnv,
  port: parseInt(process.env.PORT || '3000', 10),
  corsOrigins: parseCommaSeparated(process.env.CORS_ORIGIN || '*'),
  databaseUrl: resolveDatabaseUrl(),
  demoMode: resolveDemoMode(nodeEnv),
  shopify: {
    storeDomain: process.env.SHOPIFY_STORE_DOMAIN || 'nasalux-demo.myshopify.com',
    clientId: process.env.SHOPIFY_CLIENT_ID || '',
    clientSecret: process.env.SHOPIFY_CLIENT_SECRET || '',
    adminAccessToken: process.env.SHOPIFY_ADMIN_ACCESS_TOKEN || '',
    apiVersion: process.env.SHOPIFY_API_VERSION || '2026-07',
    webhookSecret: process.env.SHOPIFY_WEBHOOK_SECRET || '',
  },
  whatsapp: {
    provider: (process.env.WHATSAPP_PROVIDER === 'meta' ? 'meta' : 'mock') as 'mock' | 'meta',
    meta: {
      accessToken: process.env.META_WHATSAPP_ACCESS_TOKEN || '',
      phoneNumberId: process.env.META_PHONE_NUMBER_ID || '',
      wabaId: process.env.META_WABA_ID || '',
      verifyToken: process.env.META_VERIFY_TOKEN || '',
      appSecret: process.env.META_APP_SECRET || '',
      apiVersion: process.env.META_GRAPH_API_VERSION || 'v21.0',
      templateName: process.env.META_TEMPLATE_NAME || 'nasalux_cod_order_confirm',
      confirmedTemplateName:
        process.env.META_WHATSAPP_CONFIRMED_ORDER_TEMPLATE ||
        process.env.META_CONFIRMED_TEMPLATE_NAME ||
        'nasalux_cod_order_confirmed',
    },
  },
  cod: {
    paymentMethods: parseCommaSeparated(
      process.env.COD_PAYMENT_METHODS || 'Cash on Delivery,COD,Cash on Delivery (COD),cash_on_delivery'
    ),
    sourceNames: parseCommaSeparated(
      process.env.COD_SOURCE_NAMES || 'EasySell COD Form,web,shopify_draft_order'
    ),
  },
  resendCooldownMinutes: parseInt(process.env.RESEND_COOLDOWN_MINUTES || '30', 10),
  autoCancelShopifyOrder: process.env.AUTO_CANCEL_SHOPIFY_ORDER === 'true',
};

// Ensure process.env.DATABASE_URL is set to the resolved path for Prisma Client
process.env.DATABASE_URL = config.databaseUrl;

export interface ConfigValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Validates configuration and environment variables for production reliability.
 */
export function validateConfig(cfg: AppConfig = config): ConfigValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // In live production mode (non-demo)
  if (cfg.nodeEnv === 'production' && !cfg.demoMode) {
    if (!cfg.databaseUrl || cfg.databaseUrl.includes('file:')) {
      warnings.push('DATABASE_URL is using SQLite. For high-concurrency production deployments, PostgreSQL is strongly recommended.');
    }

    if (!cfg.shopify.storeDomain || cfg.shopify.storeDomain.includes('nasalux-demo.myshopify.com')) {
      errors.push('SHOPIFY_STORE_DOMAIN must be set to your real Shopify store domain.');
    }

    const hasClientCredentials = Boolean(cfg.shopify.clientId && cfg.shopify.clientSecret);
    const hasStaticToken = Boolean(cfg.shopify.adminAccessToken);

    if (!hasClientCredentials && !hasStaticToken) {
      errors.push('Shopify credentials missing: either (SHOPIFY_CLIENT_ID + SHOPIFY_CLIENT_SECRET) or SHOPIFY_ADMIN_ACCESS_TOKEN is required.');
    }

    if (!cfg.shopify.webhookSecret) {
      errors.push('SHOPIFY_WEBHOOK_SECRET is required in production for HMAC webhook validation.');
    }

    if (cfg.whatsapp.provider === 'meta') {
      if (!cfg.whatsapp.meta.accessToken) {
        errors.push('META_WHATSAPP_ACCESS_TOKEN is required when WHATSAPP_PROVIDER=meta.');
      }
      if (!cfg.whatsapp.meta.phoneNumberId) {
        errors.push('META_PHONE_NUMBER_ID is required when WHATSAPP_PROVIDER=meta.');
      }
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Asserts that configuration is valid, throwing an error on critical missing variables.
 */
export function assertValidConfig(cfg: AppConfig = config): void {
  const result = validateConfig(cfg);
  if (!result.isValid) {
    throw new Error(`Critical configuration error(s):\n - ${result.errors.join('\n - ')}`);
  }
}

