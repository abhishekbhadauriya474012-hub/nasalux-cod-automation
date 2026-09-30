import { describe, it, expect, beforeEach } from 'vitest';
import { orderService } from '../src/services/order.service.js';
import { prisma } from '../src/db/client.js';

describe('Order Service Lifecycle & Idempotency', () => {
  beforeEach(async () => {
    await prisma.orderEvent.deleteMany();
    await prisma.message.deleteMany();
    await prisma.order.deleteMany();
  });

  it('should create a test order with PENDING status and generate mock WhatsApp message', async () => {
    const order = await orderService.createTestOrder({
      customerName: 'Kaphmingliana Hmingtea',
      customerPhone: '+916261234567',
      shopifyOrderNumber: '1001',
      totalAmount: 2598,
      isCOD: true,
      paymentMethod: 'Cash on Delivery',
    });

    expect(order).toBeDefined();
    expect(order?.customerName).toBe('Kaphmingliana Hmingtea');
    expect(order?.customerPhone).toBe('+916261234567');
    expect(order?.confirmationStatus).toBe('PENDING');
    expect(order?.whatsappMessageId).toMatch(/^mock_/);
    expect(order?.messages.length).toBeGreaterThan(0);
    expect(order?.messages[0].direction).toBe('OUTBOUND');
    expect(order?.messages[0].content).toContain('[ CONFIRM ORDER ]');
  });

  it('should handle webhook idempotency and avoid creating duplicate orders', async () => {
    const webhookPayload = {
      id: 9988776655,
      order_number: 1055,
      total_price: '2598.00',
      gateway: 'Cash on Delivery',
      customer: {
        first_name: 'Test',
        last_name: 'Customer',
        phone: '+919876543210',
      },
    };

    const firstCall = await orderService.processShopifyOrderWebhook(webhookPayload);
    expect(firstCall.isDuplicate).toBe(false);
    expect(firstCall.order?.shopifyOrderNumber).toBe('1055');

    const secondCall = await orderService.processShopifyOrderWebhook(webhookPayload);
    expect(secondCall.isDuplicate).toBe(true);
    expect(secondCall.order?.id).toBe(firstCall.order?.id);

    // Count should be exactly 1
    const count = await prisma.order.count({ where: { shopifyOrderId: 'gid://shopify/Order/9988776655' } });
    expect(count).toBe(1);
  });

  it('should confirm order, update status to CONFIRMED, apply Shopify tag, and record confirmed template', async () => {
    const order = await orderService.createTestOrder({
      customerName: 'Abhishek Bhadauriya',
      customerPhone: '9876543210',
      shopifyOrderNumber: '1010',
      totalAmount: 2499,
      isCOD: true,
      paymentMethod: 'Cash on Delivery',
    });

    const result = await orderService.confirmOrder(order!.id);
    expect(result.success).toBe(true);
    expect(result.order.confirmationStatus).toBe('CONFIRMED');
    expect(result.whatsappResponse).toContain('✅ Order Confirmed!');
    expect(result.whatsappResponse).toContain('Hi Abhishek, your Nasalux™ order has been successfully confirmed');
    expect(result.whatsappResponse).toContain('📦 Quantity: 1');
    expect(result.whatsappResponse).toContain('💰 Amount: ₹2,499');
    expect(result.whatsappResponse).toContain('💳 Payment: Cash on Delivery');

    // Verify events
    const events = await prisma.orderEvent.findMany({ where: { orderId: order!.id } });
    const tagEvent = events.find((e) => e.eventType === 'SHOPIFY_TAG_ADDED');
    expect(tagEvent).toBeDefined();
    expect(tagEvent?.payload).toContain('COD-CONFIRMED');

    const msgEvent = events.find((e) => e.eventType === 'WHATSAPP_MESSAGE_GENERATED' && e.payload?.includes('CONFIRMATION_REPLY'));
    expect(msgEvent).toBeDefined();

    // Confirm again (idempotency check)
    const secondConfirm = await orderService.confirmOrder(order!.id);
    expect(secondConfirm.success).toBe(true);
    expect(secondConfirm.message).toContain('already been confirmed');

    // Event count should not duplicate SHOPIFY_TAG_ADDED
    const tagEventsCount = await prisma.orderEvent.count({
      where: { orderId: order!.id, eventType: 'SHOPIFY_TAG_ADDED' },
    });
    expect(tagEventsCount).toBe(1);
  });

  it('should preserve CONFIRMED status even if WhatsApp confirmation template send fails', async () => {
    const order = await orderService.createTestOrder({
      customerName: 'Resilience Test',
      customerPhone: '9876543210',
      shopifyOrderNumber: '1015',
      totalAmount: 1999,
      isCOD: true,
    });

    // Temporarily mock whatsappProvider to throw
    const originalProvider = (orderService as any).whatsappProvider;
    const mockProvider = {
      ...originalProvider,
      sendConfirmationReply: async () => {
        throw new Error('Meta API network timeout');
      },
    };
    Object.defineProperty(orderService, 'whatsappProvider', {
      get: () => mockProvider,
      configurable: true,
    });

    try {
      const result = await orderService.confirmOrder(order!.id);
      expect(result.success).toBe(true);
      expect(result.order.confirmationStatus).toBe('CONFIRMED');

      // Check that failure was recorded safely without reverting state
      const events = await prisma.orderEvent.findMany({ where: { orderId: order!.id } });
      const failureEvent = events.find((e) => e.eventType === 'WHATSAPP_SEND_FAILED');
      expect(failureEvent).toBeDefined();
      expect(failureEvent?.payload).toContain('Meta API network timeout');

      // Check DB order is still CONFIRMED
      const dbOrder = await orderService.getOrderById(order!.id);
      expect(dbOrder?.confirmationStatus).toBe('CONFIRMED');
    } finally {
      // Restore provider
      delete (orderService as any).whatsappProvider;
    }
  });

  it('should cancel order, update status to CANCELLED, and record events', async () => {
    const order = await orderService.createTestOrder({
      customerName: 'Cancel Test',
      customerPhone: '9876543210',
      shopifyOrderNumber: '1020',
      totalAmount: 1800,
      isCOD: true,
    });

    const result = await orderService.cancelOrder(order!.id);
    expect(result.success).toBe(true);
    expect(result.order.confirmationStatus).toBe('CANCELLED');
    expect(result.whatsappResponse).toContain('cancellation request has been received');

    // Cancel again (idempotency check)
    const secondCancel = await orderService.cancelOrder(order!.id);
    expect(secondCancel.success).toBe(true);
    expect(secondCancel.message).toContain('already been cancelled');
  });

  it('should reject invalid state transitions (CONFIRMED -> CANCELLED & CANCELLED -> CONFIRMED)', async () => {
    const order = await orderService.createTestOrder({
      customerName: 'State Transition Test',
      customerPhone: '9876543210',
      shopifyOrderNumber: '1030',
      totalAmount: 2200,
      isCOD: true,
    });

    // Confirm it first
    await orderService.confirmOrder(order!.id);

    // Attempt to cancel after confirmed
    await expect(orderService.cancelOrder(order!.id)).rejects.toThrow(
      'Invalid state transition: Cannot cancel an order that has already been confirmed.'
    );

    // Create another order and cancel it
    const order2 = await orderService.createTestOrder({
      customerName: 'State Transition Test 2',
      customerPhone: '9876543211',
      shopifyOrderNumber: '1031',
      totalAmount: 2200,
      isCOD: true,
    });

    await orderService.cancelOrder(order2!.id);

    // Attempt to confirm after cancelled
    await expect(orderService.confirmOrder(order2!.id)).rejects.toThrow(
      'Invalid state transition: Cannot confirm an order that has already been cancelled.'
    );
  });

  it('should enforce resend cooldown period unless override is specified', async () => {
    const order = await orderService.createTestOrder({
      customerName: 'Cooldown Test',
      customerPhone: '9876543210',
      shopifyOrderNumber: '1040',
      totalAmount: 1200,
      isCOD: true,
    });

    // Immediate resend without force override should hit cooldown
    const resendAttempt = await orderService.resendConfirmation(order!.id, false);
    expect(resendAttempt.success).toBe(false);
    expect(resendAttempt.message).toContain('Confirmation was recently sent');
    expect(resendAttempt.cooldownRemainingMinutes).toBeDefined();

    // With force override it should succeed
    const forcedResend = await orderService.resendConfirmation(order!.id, true);
    expect(forcedResend.success).toBe(true);
    expect(forcedResend.message).toBe('Confirmation resent successfully.');
  });

  it('should handle simulated typed text messages (e.g. typing "CONFIRM" or "CANCEL")', async () => {
    const order = await orderService.createTestOrder({
      customerName: 'Text Chat Customer',
      customerPhone: '9876543210',
      shopifyOrderNumber: '1060',
      totalAmount: 2500,
      isCOD: true,
    });

    // Customer types "confirm"
    const confirmTextRes = await orderService.handleInboundMessage(order!.id, 'confirm');
    expect(confirmTextRes.success).toBe(true);
    expect(confirmTextRes.order.confirmationStatus).toBe('CONFIRMED');
    expect(confirmTextRes.whatsappResponse).toContain('✅ Order Confirmed!');
    expect(confirmTextRes.whatsappResponse).toContain('successfully confirmed');

    // Create another order and type "cancel"
    const order2 = await orderService.createTestOrder({
      customerName: 'Cancel Chat Customer',
      customerPhone: '9876543211',
      shopifyOrderNumber: '1061',
      totalAmount: 2500,
      isCOD: true,
    });

    const cancelTextRes = await orderService.handleInboundMessage(order2!.id, 'cancel order');
    expect(cancelTextRes.success).toBe(true);
    expect(cancelTextRes.order.confirmationStatus).toBe('CANCELLED');
    expect(cancelTextRes.whatsappResponse).toContain('cancellation request has been received');
  });
});
