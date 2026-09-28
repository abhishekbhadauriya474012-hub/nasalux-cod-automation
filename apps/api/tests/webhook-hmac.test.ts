import { describe, it, expect, vi } from 'vitest';
import crypto from 'crypto';
import { verifyShopifyWebhook } from '../src/middleware/shopify-hmac.middleware.js';
import { config } from '../src/config/index.js';

describe('Shopify HMAC Webhook Verification', () => {
  it('should accept webhook when HMAC matches raw body with secret', () => {
    const originalSecret = config.shopify.webhookSecret;
    const originalDemo = config.demoMode;

    // Set test secret & disable demo bypass for strict testing
    config.shopify.webhookSecret = 'test_webhook_secret_key_12345';
    config.demoMode = false;

    const rawPayload = JSON.stringify({ id: 12345678, name: '#1005', total_price: '2500' });
    const expectedHmac = crypto
      .createHmac('sha256', config.shopify.webhookSecret)
      .update(rawPayload)
      .digest('base64');

    const req: any = {
      get: (header: string) => (header === 'X-Shopify-Hmac-SHA256' ? expectedHmac : null),
      rawBody: rawPayload,
      body: JSON.parse(rawPayload),
    };

    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };

    const next = vi.fn();

    verifyShopifyWebhook(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();

    // Restore config
    config.shopify.webhookSecret = originalSecret;
    config.demoMode = originalDemo;
  });

  it('should reject webhook with invalid signature when secret is set', () => {
    const originalSecret = config.shopify.webhookSecret;
    const originalDemo = config.demoMode;

    config.shopify.webhookSecret = 'test_webhook_secret_key_12345';
    config.demoMode = false;

    const rawPayload = JSON.stringify({ id: 12345678 });
    const req: any = {
      get: () => 'invalid_fake_signature_base64==',
      rawBody: rawPayload,
      body: { id: 12345678 },
    };

    const res: any = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };

    const next = vi.fn();

    verifyShopifyWebhook(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();

    config.shopify.webhookSecret = originalSecret;
    config.demoMode = originalDemo;
  });
});
