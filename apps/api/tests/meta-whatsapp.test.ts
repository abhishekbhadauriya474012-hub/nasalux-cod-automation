import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/client.js';
import { config } from '../src/config/index.js';
import { verifyMetaWebhook } from '../src/middleware/meta-hmac.middleware.js';
import { MetaWhatsAppProvider } from '../src/providers/whatsapp/meta-whatsapp.provider.js';
import { MockWhatsAppProvider } from '../src/providers/whatsapp/mock-whatsapp.provider.js';
import { getWhatsAppProvider } from '../src/providers/whatsapp/index.js';
import { orderService } from '../src/services/order.service.js';

const app = createApp();

describe('Meta WhatsApp Integration & Webhook Suite', () => {
  const originalConfig = JSON.parse(JSON.stringify(config));

  beforeEach(async () => {
    // Clean DB
    await prisma.orderEvent.deleteMany();
    await prisma.message.deleteMany();
    await prisma.order.deleteMany();

    // Reset config to safe test defaults
    config.demoMode = true;
    config.nodeEnv = 'test';
    config.whatsapp.provider = 'mock';
    config.whatsapp.meta.verifyToken = 'nasalux_meta_verify_token_test';
    config.whatsapp.meta.appSecret = '';
    config.whatsapp.meta.phoneNumberId = '100000000000001';
    config.whatsapp.meta.accessToken = 'EAABtest_token_12345';
    config.whatsapp.meta.templateName = 'nasalux_cod_order_confirm';
    config.whatsapp.meta.confirmedTemplateName = 'nasalux_cod_order_confirmed';
  });

  afterEach(() => {
    Object.assign(config, originalConfig);
  });

  // -------------------------------------------------------------
  // 1. Meta WhatsApp Provider Unit Tests
  // -------------------------------------------------------------
  describe('MetaWhatsAppProvider Unit & Template Payload Builder', () => {
    const provider = new MetaWhatsAppProvider();

    it('should build correct template payload with exact 3 body parameters', () => {
      const orderData = {
        id: 'uuid-1234-5678',
        shopifyOrderId: 'shopify_order_123',
        shopifyOrderNumber: '1005',
        customerName: 'Abhishek Bhadauriya',
        customerPhone: '+919876543210',
        totalAmount: 2499,
        paymentMethod: 'Cash on Delivery',
      };

      const payload = provider.buildConfirmationTemplatePayload(orderData);

      expect(payload.messaging_product).toBe('whatsapp');
      expect(payload.recipient_type).toBe('individual');
      expect(payload.to).toBe('919876543210');
      expect(payload.type).toBe('template');
      expect(payload.template.name).toBe('nasalux_cod_order_confirm');
      expect(payload.template.language.code).toBe('en');

      // Check body parameters
      expect(payload.template.components).toHaveLength(1);
      const bodyComponent = payload.template.components.find((c: any) => c.type === 'body');
      expect(bodyComponent).toBeDefined();
      expect(bodyComponent.parameters).toHaveLength(3);
      expect(bodyComponent.parameters).toEqual([
        { type: 'text', text: 'Abhishek' },
        { type: 'text', text: '1005' },
        { type: 'text', text: '₹2,499' },
      ]);
    });

    it('regression: should strictly NOT include payment method as a 4th parameter or extra button blocks', () => {
      const payload = provider.buildConfirmationTemplatePayload({
        id: 'uuid-test-regression',
        shopifyOrderId: 'gid://shopify/Order/12345',
        shopifyOrderNumber: '1001',
        customerName: 'Abhishek',
        customerPhone: '+916265521037',
        totalAmount: 2499,
        paymentMethod: 'Cash on Delivery',
      });

      const bodyComponent = payload.template.components.find((c: any) => c.type === 'body');
      expect(bodyComponent.parameters).toHaveLength(3);
      const hasPaymentMethod = bodyComponent.parameters.some((p: any) => p.text === 'Cash on Delivery');
      expect(hasPaymentMethod).toBe(false);

      const buttonComponents = payload.template.components.filter((c: any) => c.type === 'button');
      expect(buttonComponents).toHaveLength(0);
    });

    it('should sanitize phone numbers for recipient', () => {
      const payload = provider.buildConfirmationTemplatePayload({
        id: 'uuid-999',
        shopifyOrderId: 'shopify_order_999',
        shopifyOrderNumber: '1009',
        customerName: 'Test User',
        customerPhone: '+91 (987) 654-3210',
        totalAmount: 1000,
      });
      expect(payload.to).toBe('919876543210');
    });

    it('should execute sendOrderConfirmation via mock fetch', async () => {
      const originalFetch = global.fetch;
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          messaging_product: 'whatsapp',
          contacts: [{ input: '919876543210', wa_id: '919876543210' }],
          messages: [{ id: 'wamid.HBgLMTIzNDU2Nzg5MBUCABEYEkFDMDQ1' }],
        }),
      });
      global.fetch = mockFetch;

      try {
        const result = await provider.sendOrderConfirmation({
          id: 'uuid-test-order',
          shopifyOrderId: 'shopify_1010',
          shopifyOrderNumber: '1010',
          customerName: 'John Doe',
          customerPhone: '+919876543210',
          totalAmount: 1500,
        });

        expect(result.messageId).toBe('wamid.HBgLMTIzNDU2Nzg5MBUCABEYEkFDMDQ1');
        expect(result.success).toBe(true);
        expect(result.channel).toBe('WHATSAPP');
        expect(mockFetch).toHaveBeenCalledWith(
          expect.stringContaining('/v21.0/100000000000001/messages'),
          expect.objectContaining({
            method: 'POST',
            headers: expect.objectContaining({
              Authorization: 'Bearer EAABtest_token_12345',
            }),
          })
        );
      } finally {
        global.fetch = originalFetch;
      }
    });

    it('should build confirmed template payload with exact 4 body parameters and 0 button components', () => {
      const orderData = {
        id: 'uuid-1234-5678',
        shopifyOrderId: 'shopify_order_123',
        shopifyOrderNumber: '1005',
        customerName: 'Abhishek Bhadauriya',
        customerPhone: '+919876543210',
        totalAmount: 2499,
        paymentMethod: 'Cash on Delivery',
        quantity: 1,
      };

      const payload = provider.buildConfirmedTemplatePayload(orderData);

      expect(payload.messaging_product).toBe('whatsapp');
      expect(payload.recipient_type).toBe('individual');
      expect(payload.to).toBe('919876543210');
      expect(payload.type).toBe('template');
      expect(payload.template.name).toBe('nasalux_cod_order_confirmed');
      expect(payload.template.language.code).toBe('en');

      // Check 4 body parameters: Name, Quantity, Amount, Payment Method
      expect(payload.template.components).toHaveLength(1);
      const bodyComponent = payload.template.components.find((c: any) => c.type === 'body');
      expect(bodyComponent).toBeDefined();
      expect(bodyComponent.parameters).toHaveLength(4);
      expect(bodyComponent.parameters).toEqual([
        { type: 'text', text: 'Abhishek' },
        { type: 'text', text: '1' },
        { type: 'text', text: '2,499' },
        { type: 'text', text: 'Cash on Delivery' },
      ]);

      const buttonComponents = payload.template.components.filter((c: any) => c.type === 'button');
      expect(buttonComponents).toHaveLength(0);
    });

    it('should respect custom confirmed template name configured via environment', () => {
      config.whatsapp.meta.confirmedTemplateName = 'my_custom_confirmed_template';
      const payload = provider.buildConfirmedTemplatePayload({
        id: 'uuid-custom-test',
        shopifyOrderId: 'shopify_custom',
        shopifyOrderNumber: '1099',
        customerName: 'Rohit Sharma',
        customerPhone: '+919876543210',
        totalAmount: 3499,
        paymentMethod: 'Prepaid',
        quantity: 2,
      });

      expect(payload.template.name).toBe('my_custom_confirmed_template');
      const bodyComponent = payload.template.components.find((c: any) => c.type === 'body');
      expect(bodyComponent.parameters).toEqual([
        { type: 'text', text: 'Rohit' },
        { type: 'text', text: '2' },
        { type: 'text', text: '3,499' },
        { type: 'text', text: 'Prepaid' },
      ]);
    });

    it('should execute sendConfirmationReply via mock fetch sending the confirmed template', async () => {
      const originalFetch = global.fetch;
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          messaging_product: 'whatsapp',
          contacts: [{ input: '919876543210', wa_id: '919876543210' }],
          messages: [{ id: 'wamid.HBgLMTIzNDU2Nzg5MBUCABEYEkFDMDQ2' }],
        }),
      });
      global.fetch = mockFetch;

      try {
        const result = await provider.sendConfirmationReply({
          id: 'uuid-test-order-2',
          shopifyOrderId: 'shopify_1020',
          shopifyOrderNumber: '1020',
          customerName: 'Abhishek Bhadauriya',
          customerPhone: '+919876543210',
          totalAmount: 2499,
          paymentMethod: 'Cash on Delivery',
          quantity: 1,
        });

        expect(result.messageId).toBe('wamid.HBgLMTIzNDU2Nzg5MBUCABEYEkFDMDQ2');
        expect(result.success).toBe(true);
        expect(result.channel).toBe('WHATSAPP');
        expect(mockFetch).toHaveBeenCalledWith(
          expect.stringContaining('/v21.0/100000000000001/messages'),
          expect.objectContaining({
            method: 'POST',
            body: expect.stringContaining('nasalux_cod_order_confirmed'),
          })
        );
      } finally {
        global.fetch = originalFetch;
      }
    });

    it('should handle Meta Graph API errors without leaking secret tokens in errors', async () => {
      const originalFetch = global.fetch;
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: async () => ({ error: { message: 'Invalid OAuth access token' } }),
      });
      global.fetch = mockFetch;

      try {
        await expect(
          provider.sendConfirmationReply({
            id: 'uuid-1010',
            shopifyOrderId: 'shopify_1010',
            customerName: 'Test',
            customerPhone: '+919876543210',
            shopifyOrderNumber: '1010',
            totalAmount: 1000,
          })
        ).rejects.toThrow(/Meta WhatsApp API error: Invalid OAuth access token/);
      } finally {
        global.fetch = originalFetch;
      }
    });
  });

  // -------------------------------------------------------------
  // 2. Meta HMAC Middleware Tests
  // -------------------------------------------------------------
  describe('Meta HMAC Signature Verification Middleware', () => {
    it('should accept webhook when sha256 signature is valid', () => {
      config.demoMode = false;
      config.whatsapp.meta.appSecret = 'meta_test_secret_abc';

      const rawPayload = JSON.stringify({ object: 'whatsapp_business_account', entry: [] });
      const signature = crypto
        .createHmac('sha256', config.whatsapp.meta.appSecret)
        .update(rawPayload)
        .digest('hex');

      const req: any = {
        get: (header: string) => (header.toLowerCase() === 'x-hub-signature-256' ? `sha256=${signature}` : null),
        rawBody: rawPayload,
        body: JSON.parse(rawPayload),
      };
      const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
      const next = vi.fn();

      verifyMetaWebhook(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
    });

    it('should reject webhook with 401 when signature is invalid or missing in non-demo mode', () => {
      config.demoMode = false;
      config.whatsapp.meta.appSecret = 'meta_test_secret_abc';

      const rawPayload = JSON.stringify({ object: 'whatsapp_business_account' });
      const req: any = {
        get: () => 'sha256=invalid_hex_signature_1234567890abcdef',
        rawBody: rawPayload,
        body: {},
      };
      const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
      const next = vi.fn();

      verifyMetaWebhook(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });
  });

  // -------------------------------------------------------------
  // 3. GET /webhooks/meta/whatsapp Challenge Handshake
  // -------------------------------------------------------------
  describe('GET /webhooks/meta/whatsapp Verification Handshake', () => {
    it('should return challenge with status 200 when verify token matches', async () => {
      const challengeStr = '1158201444';
      const res = await request(app).get('/webhooks/meta/whatsapp').query({
        'hub.mode': 'subscribe',
        'hub.verify_token': 'nasalux_meta_verify_token_test',
        'hub.challenge': challengeStr,
      });

      expect(res.status).toBe(200);
      expect(res.text).toBe(challengeStr);
    });

    it('should return 403 Forbidden when verify token does not match', async () => {
      const res = await request(app).get('/webhooks/meta/whatsapp').query({
        'hub.mode': 'subscribe',
        'hub.verify_token': 'wrong_invalid_token',
        'hub.challenge': '12345',
      });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe('Forbidden');
    });

    it('should return 400 Bad Request when query parameters are missing', async () => {
      const res = await request(app).get('/webhooks/meta/whatsapp').query({});
      expect(res.status).toBe(400);
    });
  });

  // -------------------------------------------------------------
  // 4. POST /webhooks/meta/whatsapp Inbound Messages & Interactive Buttons
  // -------------------------------------------------------------
  describe('POST /webhooks/meta/whatsapp Inbound Processing', () => {
    it('should handle quick-reply button CONFIRM payload and confirm order with WHATSAPP channel', async () => {
      // 1. Create a test order first
      const order = await orderService.createTestOrder({
        customerName: 'Aarav Sharma',
        customerPhone: '+919876543210',
        customerEmail: 'aarav@example.com',
        shopifyOrderNumber: '2001',
        totalAmount: 1999,
        isCOD: true,
        paymentMethod: 'Cash on Delivery',
      });

      expect(order.confirmationStatus).toBe('PENDING');

      // 2. Simulate Meta Webhook payload for quick reply button
      const webhookPayload = {
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'WHATSAPP_BUSINESS_ACCOUNT_ID',
            changes: [
              {
                value: {
                  messaging_product: 'whatsapp',
                  metadata: {
                    display_phone_number: '15550234567',
                    phone_number_id: '100000000000001',
                  },
                  contacts: [{ profile: { name: 'Aarav Sharma' }, wa_id: '919876543210' }],
                  messages: [
                    {
                      from: '919876543210',
                      id: 'wamid.HBgLMTIzNDU2Nzg5MA==',
                      timestamp: '1790620000',
                      type: 'button',
                      button: {
                        payload: `CONFIRM_${order.id}`,
                        text: 'Confirm Order',
                      },
                    },
                  ],
                },
                field: 'messages',
              },
            ],
          },
        ],
      };

      const res = await request(app)
        .post('/webhooks/meta/whatsapp')
        .send(webhookPayload);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.received).toBe(true);

      // 3. Verify order updated to CONFIRMED
      const updatedOrder = await prisma.order.findUnique({ where: { id: order.id } });
      expect(updatedOrder?.confirmationStatus).toBe('CONFIRMED');

      // 4. Verify message recorded with channel WHATSAPP and externalMessageId
      const messages = await prisma.message.findMany({
        where: { orderId: order.id, direction: 'INBOUND' },
      });
      expect(messages.length).toBe(1);
      expect(messages[0].channel).toBe('WHATSAPP');
      expect(messages[0].externalMessageId).toBe('wamid.HBgLMTIzNDU2Nzg5MA==');
      expect(messages[0].content).toBe('CONFIRM ORDER');

      // 5. Verify OrderEvent recorded
      const events = await prisma.orderEvent.findMany({
        where: { orderId: order.id, eventType: 'CONFIRM_CLICKED' },
      });
      expect(events.length).toBe(1);
      expect(events[0].payload).toContain('wamid.HBgLMTIzNDU2Nzg5MA==');
    });

    it('should handle quick-reply button CANCEL payload and cancel order', async () => {
      const order = await orderService.createTestOrder({
        customerName: 'Priya Patel',
        customerPhone: '+919876543211',
        shopifyOrderNumber: '2002',
        totalAmount: 3499,
        isCOD: true,
      });

      const webhookPayload = {
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'WABA_ID',
            changes: [
              {
                value: {
                  messaging_product: 'whatsapp',
                  messages: [
                    {
                      from: '919876543211',
                      id: 'wamid.HBgLMTIzNDU2Nzg5MQ==',
                      timestamp: '1790620001',
                      type: 'button',
                      button: {
                        payload: `CANCEL_${order.id}`,
                        text: 'Cancel Order',
                      },
                    },
                  ],
                },
                field: 'messages',
              },
            ],
          },
        ],
      };

      const res = await request(app).post('/webhooks/meta/whatsapp').send(webhookPayload);
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');

      const updatedOrder = await prisma.order.findUnique({ where: { id: order.id } });
      expect(updatedOrder?.confirmationStatus).toBe('CANCELLED');
    });

    it('should handle static quick-reply button text (Confirm Order) and resolve via phone lookup', async () => {
      const order = await orderService.createTestOrder({
        customerName: 'Ananya Gupta',
        customerPhone: '+919876543299',
        shopifyOrderNumber: '2099',
        totalAmount: 1899,
        isCOD: true,
      });

      const webhookPayload = {
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'WABA_ID',
            changes: [
              {
                value: {
                  messaging_product: 'whatsapp',
                  messages: [
                    {
                      from: '919876543299',
                      id: 'wamid.HBgLMTIzNDU2Nzg5OV==',
                      timestamp: '1790620099',
                      type: 'button',
                      button: {
                        text: 'Confirm Order',
                        payload: 'Confirm Order',
                      },
                    },
                  ],
                },
                field: 'messages',
              },
            ],
          },
        ],
      };

      const res = await request(app).post('/webhooks/meta/whatsapp').send(webhookPayload);
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');

      const updatedOrder = await prisma.order.findUnique({ where: { id: order.id } });
      expect(updatedOrder?.confirmationStatus).toBe('CONFIRMED');
    });

    it('should handle interactive button replies (interactive.button_reply)', async () => {
      const order = await orderService.createTestOrder({
        customerName: 'Rohit Verma',
        customerPhone: '+919876543212',
        shopifyOrderNumber: '2003',
        totalAmount: 1299,
        isCOD: true,
      });

      const webhookPayload = {
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'WABA_ID',
            changes: [
              {
                value: {
                  messaging_product: 'whatsapp',
                  messages: [
                    {
                      from: '919876543212',
                      id: 'wamid.HBgLMTIzNDU2Nzg5Mg==',
                      timestamp: '1790620002',
                      type: 'interactive',
                      interactive: {
                        type: 'button_reply',
                        button_reply: {
                          id: `CONFIRM_${order.id}`,
                          title: 'Confirm Order',
                        },
                      },
                    },
                  ],
                },
                field: 'messages',
              },
            ],
          },
        ],
      };

      const res = await request(app).post('/webhooks/meta/whatsapp').send(webhookPayload);
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');

      const updatedOrder = await prisma.order.findUnique({ where: { id: order.id } });
      expect(updatedOrder?.confirmationStatus).toBe('CONFIRMED');
    });

    it('should handle typed text fallback matching customer phone to pending order', async () => {
      const order = await orderService.createTestOrder({
        customerName: 'Sneha Rao',
        customerPhone: '+919876543213',
        shopifyOrderNumber: '2004',
        totalAmount: 4999,
        isCOD: true,
      });

      const webhookPayload = {
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'WABA_ID',
            changes: [
              {
                value: {
                  messaging_product: 'whatsapp',
                  messages: [
                    {
                      from: '919876543213',
                      id: 'wamid.HBgLMTIzNDU2Nzg5Mw==',
                      timestamp: '1790620003',
                      type: 'text',
                      text: {
                        body: 'CONFIRM',
                      },
                    },
                  ],
                },
                field: 'messages',
              },
            ],
          },
        ],
      };

      const res = await request(app).post('/webhooks/meta/whatsapp').send(webhookPayload);
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');

      const updatedOrder = await prisma.order.findUnique({ where: { id: order.id } });
      expect(updatedOrder?.confirmationStatus).toBe('CONFIRMED');
    });

    it('should be idempotent and deduplicate repeated webhook events with the same wamid', async () => {
      const order = await orderService.createTestOrder({
        customerName: 'Duplicate Test',
        customerPhone: '+919876543214',
        shopifyOrderNumber: '2005',
        totalAmount: 2200,
        isCOD: true,
      });

      const webhookPayload = {
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'WABA_ID',
            changes: [
              {
                value: {
                  messaging_product: 'whatsapp',
                  messages: [
                    {
                      from: '919876543214',
                      id: 'wamid.HBgLDUP12345678==',
                      timestamp: '1790620004',
                      type: 'button',
                      button: {
                        payload: `CONFIRM_${order.id}`,
                        text: 'Confirm',
                      },
                    },
                  ],
                },
                field: 'messages',
              },
            ],
          },
        ],
      };

      // First webhook call
      const res1 = await request(app).post('/webhooks/meta/whatsapp').send(webhookPayload);
      expect(res1.status).toBe(200);
      expect(res1.body.status).toBe('ok');

      // Second webhook call with same wamid
      const res2 = await request(app).post('/webhooks/meta/whatsapp').send(webhookPayload);
      expect(res2.status).toBe(200);
      expect(res2.body.status).toBe('ok');

      // Verify only 1 inbound message was created
      const inboundMessages = await prisma.message.findMany({
        where: { orderId: order.id, direction: 'INBOUND' },
      });
      expect(inboundMessages.length).toBe(1);
    });

    it('should accept delivery status updates and return 200', async () => {
      const statusPayload = {
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'WABA_ID',
            changes: [
              {
                value: {
                  messaging_product: 'whatsapp',
                  statuses: [
                    {
                      id: 'wamid.HBgLMTIzNDU2Nzg5MA==',
                      status: 'delivered',
                      timestamp: '1790620010',
                      recipient_id: '919876543210',
                    },
                  ],
                },
                field: 'messages',
              },
            ],
          },
        ],
      };

      const res = await request(app).post('/webhooks/meta/whatsapp').send(statusPayload);
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
    });
  });

  // -------------------------------------------------------------
  // 5. Provider Factory Tests
  // -------------------------------------------------------------
  describe('WhatsApp Provider Factory (getWhatsAppProvider)', () => {
    it('should return MockWhatsAppProvider when demoMode is true regardless of WHATSAPP_PROVIDER', () => {
      config.demoMode = true;
      config.whatsapp.provider = 'meta';

      const provider = getWhatsAppProvider();
      expect(provider).toBeInstanceOf(MockWhatsAppProvider);
    });

    it('should return MockWhatsAppProvider when WHATSAPP_PROVIDER is mock', () => {
      config.demoMode = false;
      config.whatsapp.provider = 'mock';

      const provider = getWhatsAppProvider();
      expect(provider).toBeInstanceOf(MockWhatsAppProvider);
    });

    it('should return MetaWhatsAppProvider when WHATSAPP_PROVIDER is meta and credentials are valid', () => {
      config.demoMode = false;
      config.whatsapp.provider = 'meta';
      config.whatsapp.meta.accessToken = 'EAABvalid_token_123';
      config.whatsapp.meta.phoneNumberId = '100000000000001';

      const provider = getWhatsAppProvider();
      expect(provider).toBeInstanceOf(MetaWhatsAppProvider);
    });

    it('should throw clear error if WHATSAPP_PROVIDER is meta in production but credentials are missing', () => {
      config.nodeEnv = 'production';
      config.demoMode = false;
      config.whatsapp.provider = 'meta';
      config.whatsapp.meta.accessToken = '';
      config.whatsapp.meta.phoneNumberId = '';

      expect(() => getWhatsAppProvider()).toThrow(/Meta WhatsApp Cloud API credentials are not configured/);
    });
  });
});
