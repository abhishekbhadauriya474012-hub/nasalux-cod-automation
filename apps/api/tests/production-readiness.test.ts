import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { validateConfig, assertValidConfig, AppConfig } from '../src/config/index.js';
import * as dbClient from '../src/db/client.js';

const app = createApp();

describe('Production Readiness & Health Probes', () => {
  describe('Configuration Validation', () => {
    it('should validate development/demo mode configuration without strict production requirements', () => {
      const devConfig: AppConfig = {
        nodeEnv: 'development',
        port: 3000,
        corsOrigins: ['*'],
        databaseUrl: 'file:./dev.db',
        demoMode: true,
        shopify: {
          storeDomain: 'nasalux-demo.myshopify.com',
          clientId: '',
          clientSecret: '',
          adminAccessToken: '',
          apiVersion: '2026-07',
          webhookSecret: '',
        },
        whatsapp: {
          provider: 'mock',
          meta: { accessToken: '', phoneNumberId: '', wabaId: '', verifyToken: '', appSecret: '', apiVersion: 'v21.0', templateName: 'nasalux_cod_order_confirm' },
        },
        cod: {
          paymentMethods: ['Cash on Delivery'],
          sourceNames: ['web'],
        },
        resendCooldownMinutes: 30,
        autoCancelShopifyOrder: false,
      };

      const result = validateConfig(devConfig);
      expect(result.isValid).toBe(true);
      expect(result.errors.length).toBe(0);
    });

    it('should fail production validation when required production variables are missing', () => {
      const invalidProdConfig: AppConfig = {
        nodeEnv: 'production',
        port: 3000,
        corsOrigins: ['https://nasalux.in'],
        databaseUrl: 'postgresql://user:pass@localhost:5432/nasalux_cod',
        demoMode: false,
        shopify: {
          storeDomain: 'nasalux-demo.myshopify.com', // Demo domain rejected in prod
          clientId: '',
          clientSecret: '',
          adminAccessToken: '',
          apiVersion: '2026-07',
          webhookSecret: '',
        },
        whatsapp: {
          provider: 'mock',
          meta: { accessToken: '', phoneNumberId: '', wabaId: '', verifyToken: '', appSecret: '', apiVersion: 'v21.0', templateName: 'nasalux_cod_order_confirm' },
        },
        cod: {
          paymentMethods: ['Cash on Delivery'],
          sourceNames: ['web'],
        },
        resendCooldownMinutes: 30,
        autoCancelShopifyOrder: false,
      };

      const result = validateConfig(invalidProdConfig);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('SHOPIFY_STORE_DOMAIN must be set to your real Shopify store domain.');
      expect(result.errors).toContain(
        'Shopify credentials missing: either (SHOPIFY_CLIENT_ID + SHOPIFY_CLIENT_SECRET) or SHOPIFY_ADMIN_ACCESS_TOKEN is required.'
      );
      expect(result.errors).toContain('SHOPIFY_WEBHOOK_SECRET is required in production for HMAC webhook validation.');
    });

    it('should pass production validation when all required production variables are supplied', () => {
      const validProdConfig: AppConfig = {
        nodeEnv: 'production',
        port: 3000,
        corsOrigins: ['https://nasalux.in', 'https://admin.nasalux.in'],
        databaseUrl: 'postgresql://nasalux_app:prod_pass@pg.internal:5432/nasalux_production',
        demoMode: false,
        shopify: {
          storeDomain: 'nasalux-official.myshopify.com',
          clientId: 'shpat_client_id_example',
          clientSecret: 'shpss_client_secret_example',
          adminAccessToken: '',
          apiVersion: '2026-07',
          webhookSecret: 'shpw_webhook_secret_example',
        },
        whatsapp: {
          provider: 'mock',
          meta: { accessToken: '', phoneNumberId: '', wabaId: '', verifyToken: '', appSecret: '', apiVersion: 'v21.0', templateName: 'nasalux_cod_order_confirm' },
        },
        cod: {
          paymentMethods: ['Cash on Delivery', 'COD'],
          sourceNames: ['web', 'EasySell COD Form'],
        },
        resendCooldownMinutes: 30,
        autoCancelShopifyOrder: true,
      };

      const result = validateConfig(validProdConfig);
      expect(result.isValid).toBe(true);
      expect(result.errors.length).toBe(0);
      expect(() => assertValidConfig(validProdConfig)).not.toThrow();
    });

    it('should throw Error in assertValidConfig when critical variables are missing in production', () => {
      const invalidProdConfig: AppConfig = {
        nodeEnv: 'production',
        port: 3000,
        corsOrigins: ['*'],
        databaseUrl: 'postgresql://localhost:5432/db',
        demoMode: false,
        shopify: {
          storeDomain: '',
          clientId: '',
          clientSecret: '',
          adminAccessToken: '',
          apiVersion: '2026-07',
          webhookSecret: '',
        },
        whatsapp: {
          provider: 'mock',
          meta: { accessToken: '', phoneNumberId: '', wabaId: '', verifyToken: '', appSecret: '', apiVersion: 'v21.0', templateName: 'nasalux_cod_order_confirm' },
        },
        cod: { paymentMethods: [], sourceNames: [] },
        resendCooldownMinutes: 30,
        autoCancelShopifyOrder: false,
      };

      expect(() => assertValidConfig(invalidProdConfig)).toThrow(/Critical configuration error/);
    });
  });

  describe('Health and Readiness Endpoints', () => {
    it('GET / should return service info and endpoint map', async () => {
      const res = await request(app).get('/');
      expect(res.status).toBe(200);
      expect(res.body.service).toContain('Nasalux COD Order Confirmation Backend API');
      expect(res.body.status).toBe('online');
      expect(res.body.endpoints).toBeDefined();
      expect(res.body.endpoints.health).toBe('/health');
      expect(res.body.endpoints.ready).toBe('/ready');
      expect(res.body.endpoints.shopifyWebhook).toBe('POST /webhooks/shopify/orders-create');
    });

    it('GET /health should return 200 OK with liveness info', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.service).toBe('Nasalux COD Automation API');
      expect(res.body.timestamp).toBeDefined();
      expect(res.body.environment).toBeDefined();
    });

    it('GET /ready should return 200 OK when database is connected', async () => {
      const res = await request(app).get('/ready');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ready');
      expect(res.body.database).toBe('connected');
      expect(res.body.timestamp).toBeDefined();
    });

    it('GET /ready should return 503 Service Unavailable when database check fails', async () => {
      const spy = vi.spyOn(dbClient, 'checkDatabaseHealth').mockResolvedValueOnce(false);

      const res = await request(app).get('/ready');
      expect(res.status).toBe(503);
      expect(res.body.status).toBe('error');
      expect(res.body.database).toBe('disconnected');
      expect(res.body.error).toBe('Database is unreachable');

      spy.mockRestore();
    });
  });
});
