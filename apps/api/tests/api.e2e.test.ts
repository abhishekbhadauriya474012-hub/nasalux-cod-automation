import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/client.js';
import { config } from '../src/config/index.js';

const app = createApp();

describe('API Endpoints & End-to-End Workflow', () => {
  beforeEach(async () => {
    await prisma.orderEvent.deleteMany();
    await prisma.message.deleteMany();
    await prisma.order.deleteMany();
  });

  it('GET /health should return 200 OK', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toContain('Nasalux');
  });

  it('GET /api/settings should return settings with MOCK_WHATSAPP status and masked secrets', async () => {
    const res = await request(app).get('/api/settings');
    expect(res.status).toBe(200);
    expect(res.body.whatsapp.mode).toBe('MOCK_WHATSAPP');
    expect(res.body.whatsapp.metaApiConnected).toBe(false);
    expect(res.body.shopify).toBeDefined();
    // Secrets must NOT be exposed
    expect(res.body.shopify.adminAccessToken).toBeUndefined();
    expect(res.body.shopify.webhookSecret).toBeUndefined();
  });

  it('POST /api/settings/test-whatsapp should reject when credentials are not configured', async () => {
    const originalToken = config.whatsapp.meta.accessToken;
    config.whatsapp.meta.accessToken = '';

    const res = await request(app)
      .post('/api/settings/test-whatsapp')
      .send({ phone: '+919876543210' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);

    config.whatsapp.meta.accessToken = originalToken;
  });

  it('POST /api/test-orders should create order and generate simulator message', async () => {
    const payload = {
      customerName: 'Kaphmingliana Hmingtea',
      customerPhone: '+916261234567',
      customerEmail: 'kaphmingliana@example.com',
      shopifyOrderNumber: '1001',
      totalAmount: 2598,
      isCOD: true,
      paymentMethod: 'Cash on Delivery',
    };

    const res = await request(app).post('/api/test-orders').send(payload);

    expect(res.status).toBe(201);
    expect(res.body.order).toBeDefined();
    expect(res.body.order.shopifyOrderNumber).toBe('1001');
    expect(res.body.order.confirmationStatus).toBe('PENDING');
    expect(res.body.order.whatsappMessageId).toBeDefined();

    // Verify messages endpoint
    const msgRes = await request(app).get(`/api/orders/${res.body.order.id}/messages`);
    expect(msgRes.status).toBe(200);
    expect(msgRes.body.length).toBe(1);
    expect(msgRes.body[0].content).toContain('[ CONFIRM ORDER ]');
  });

  it('POST /api/orders/:id/confirm should confirm order and update simulator messages', async () => {
    // 1. Create order
    const createRes = await request(app).post('/api/test-orders').send({
      customerName: 'Kaphmingliana Hmingtea',
      customerPhone: '+916261234567',
      shopifyOrderNumber: '1001',
      totalAmount: 2598,
      isCOD: true,
    });
    const orderId = createRes.body.order.id;

    // 2. Confirm order
    const confirmRes = await request(app).post(`/api/orders/${orderId}/confirm`);
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.order.confirmationStatus).toBe('CONFIRMED');
    expect(confirmRes.body.whatsappResponse).toContain('✅ Order Confirmed!');
    expect(confirmRes.body.whatsappResponse).toContain('successfully confirmed');

    // 3. Verify messages contain inbound click and outbound reply
    const messagesRes = await request(app).get(`/api/orders/${orderId}/messages`);
    expect(messagesRes.body.length).toBe(3); // Initial template + Customer click + Automated reply
    expect(messagesRes.body[1].direction).toBe('INBOUND');
    expect(messagesRes.body[1].content).toBe('CONFIRM ORDER');
    expect(messagesRes.body[2].direction).toBe('OUTBOUND');
    expect(messagesRes.body[2].content).toContain('✅ Order Confirmed!');

    // 4. Verify events
    const eventsRes = await request(app).get(`/api/events?orderId=${orderId}`);
    expect(eventsRes.status).toBe(200);
    const eventTypes = eventsRes.body.items.map((e: any) => e.eventType);
    expect(eventTypes).toContain('CONFIRM_CLICKED');
    expect(eventTypes).toContain('SHOPIFY_TAG_ADDED');
  });

  it('POST /api/orders/:id/cancel should cancel order and update simulator messages', async () => {
    // 1. Create order
    const createRes = await request(app).post('/api/test-orders').send({
      customerName: 'Cancel Customer',
      customerPhone: '+919876543210',
      shopifyOrderNumber: '1002',
      totalAmount: 1999,
      isCOD: true,
    });
    const orderId = createRes.body.order.id;

    // 2. Cancel order
    const cancelRes = await request(app).post(`/api/orders/${orderId}/cancel`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.order.confirmationStatus).toBe('CANCELLED');
    expect(cancelRes.body.whatsappResponse).toContain('cancellation request has been received');

    // 3. Verify messages
    const messagesRes = await request(app).get(`/api/orders/${orderId}/messages`);
    expect(messagesRes.body.length).toBe(3);
    expect(messagesRes.body[1].direction).toBe('INBOUND');
    expect(messagesRes.body[1].content).toBe('CANCEL ORDER');
    expect(messagesRes.body[2].direction).toBe('OUTBOUND');
    expect(messagesRes.body[2].content).toContain('cancellation request has been received');

    // 4. Verify events
    const eventsRes = await request(app).get(`/api/events?orderId=${orderId}`);
    const eventTypes = eventsRes.body.items.map((e: any) => e.eventType);
    expect(eventTypes).toContain('CANCEL_CLICKED');
    expect(eventTypes).toContain('SHOPIFY_TAG_ADDED');
  });

  it('POST /webhooks/shopify/orders-create should process incoming orders and trigger COD flow', async () => {
    const webhookBody = {
      id: 8877665544,
      order_number: 1088,
      total_price: '2598.00',
      gateway: 'Cash on Delivery',
      source_name: 'EasySell COD Form',
      customer: {
        first_name: 'Kaphmingliana',
        last_name: 'Hmingtea',
        phone: '+916261234567',
        email: 'kaphmingliana@example.com',
      },
    };

    const secret = config.shopify.webhookSecret || 'test_secret';
    const originalSecret = config.shopify.webhookSecret;
    config.shopify.webhookSecret = secret;

    const payloadString = JSON.stringify(webhookBody);
    const hmac = crypto
      .createHmac('sha256', secret)
      .update(payloadString, 'utf8')
      .digest('base64');

    const res = await request(app)
      .post('/webhooks/shopify/orders-create')
      .set('X-Shopify-Hmac-SHA256', hmac)
      .set('Content-Type', 'application/json')
      .send(payloadString);

    config.shopify.webhookSecret = originalSecret;

    expect(res.status).toBe(200);
    expect(res.body.received).toBe(true);
    expect(res.body.isDuplicate).toBe(false);

    // Verify order was created in DB with PENDING status
    const order = await prisma.order.findUnique({
      where: { shopifyOrderId: 'gid://shopify/Order/8877665544' },
      include: { events: true, messages: true },
    });

    expect(order).toBeDefined();
    expect(order?.customerName).toBe('Kaphmingliana Hmingtea');
    expect(order?.isCOD).toBe(true);
    expect(order?.confirmationStatus).toBe('PENDING');
    expect(order?.messages.length).toBe(1);
  });
});
