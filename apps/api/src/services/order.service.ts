import { prisma } from '../db/client.js';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { normalizePhoneNumber } from '../utils/phone.util.js';
import { isCODOrder } from '../utils/cod.util.js';
import { getWhatsAppProvider } from '../providers/whatsapp/index.js';
import { messageTemplateService } from './message-template.service.js';
import { shopifyService } from './shopify.service.js';
import {
  CreateTestOrderInput,
  ConfirmOrderResult,
  CancelOrderResult,
  ResendConfirmationResult,
} from '../types/index.js';

export class OrderService {
  private get whatsappProvider() {
    return getWhatsAppProvider();
  }

  /**
   * Creates a test order manually from Admin UI / Test Order Creator.
   */
  async createTestOrder(input: CreateTestOrderInput) {
    const customerPhone = normalizePhoneNumber(input.customerPhone);
    const shopifyOrderNumber = input.shopifyOrderNumber
      ? input.shopifyOrderNumber.replace(/^#/, '')
      : `${Math.floor(1000 + Math.random() * 9000)}`;
    const shopifyOrderId = input.shopifyOrderId || `gid://shopify/Order/test_${Date.now()}_${shopifyOrderNumber}`;
    const paymentMethod = input.paymentMethod || (input.isCOD !== false ? 'Cash on Delivery' : 'Prepaid (Credit Card)');
    const isCOD = typeof input.isCOD === 'boolean' ? input.isCOD : isCODOrder({ paymentMethod, isCOD: input.isCOD });

    // 1. Create order in Database
    const order = await prisma.order.create({
      data: {
        shopifyOrderId,
        shopifyOrderNumber,
        customerName: input.customerName.trim(),
        customerPhone,
        customerEmail: input.customerEmail?.trim() || null,
        totalAmount: Number(input.totalAmount),
        currency: input.currency || 'INR',
        paymentMethod,
        isCOD,
        confirmationStatus: 'PENDING',
      },
    });

    // 2. Log ORDER_RECEIVED event
    await this.logEvent(order.id, 'ORDER_RECEIVED', {
      source: 'TEST_ORDER_CREATOR',
      orderNumber: shopifyOrderNumber,
      amount: order.totalAmount,
      isCOD,
    });

    // 3. If COD, log COD_DETECTED and dispatch initial WhatsApp confirmation template
    if (isCOD) {
      await this.logEvent(order.id, 'COD_DETECTED', {
        paymentMethod,
        reason: 'Order identified as Cash on Delivery',
      });

      const messageResult = await this.whatsappProvider.sendOrderConfirmation({
        id: order.id,
        shopifyOrderId: order.shopifyOrderId,
        shopifyOrderNumber: order.shopifyOrderNumber,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        totalAmount: order.totalAmount,
        currency: order.currency,
        paymentMethod: order.paymentMethod,
      });

      // Save initial outbound message
      await prisma.message.create({
        data: {
          orderId: order.id,
          channel: messageResult.channel,
          direction: 'OUTBOUND',
          messageType: 'template_order_confirmation',
          externalMessageId: messageResult.messageId,
          content: messageResult.content,
        },
      });

      // Update order with initial whatsapp message ID
      await prisma.order.update({
        where: { id: order.id },
        data: { whatsappMessageId: messageResult.messageId },
      });

      await this.logEvent(order.id, 'CONFIRMATION_CREATED', {
        whatsappMessageId: messageResult.messageId,
        channel: messageResult.channel,
      });

      await this.logEvent(order.id, 'WHATSAPP_MESSAGE_GENERATED', {
        messageId: messageResult.messageId,
        type: 'ORDER_CONFIRMATION_TEMPLATE',
      });
    }

    logger.info(`[OrderService] Created test order #${shopifyOrderNumber} (ID: ${order.id})`);
    return this.getOrderById(order.id);
  }

  /**
   * Processes an incoming Shopify `orders/create` webhook idempotently.
   */
  async processShopifyOrderWebhook(payload: any) {
    if (!payload || !payload.id) {
      throw new Error('Invalid Shopify order webhook payload: missing order id.');
    }

    const rawShopifyId = String(payload.id);
    const shopifyOrderId = rawShopifyId.startsWith('gid://')
      ? rawShopifyId
      : `gid://shopify/Order/${rawShopifyId}`;

    // Idempotency check: Don't duplicate existing orders
    const existingOrder = await prisma.order.findUnique({
      where: { shopifyOrderId },
      include: { events: true, messages: true },
    });

    if (existingOrder) {
      logger.info(`[OrderService] Duplicate webhook ignored for existing Shopify order ${shopifyOrderId}`);
      await this.logEvent(existingOrder.id, 'ORDER_RECEIVED', {
        note: 'Duplicate webhook received — existing record preserved (Idempotent)',
        rawShopifyId,
      });
      return { order: existingOrder, isDuplicate: true };
    }

    // Extract customer details safely
    const customerName =
      payload.customer?.first_name || payload.customer?.last_name
        ? `${payload.customer.first_name || ''} ${payload.customer.last_name || ''}`.trim()
        : payload.shipping_address?.name || payload.billing_address?.name || 'Customer';

    const rawPhone =
      payload.phone ||
      payload.shipping_address?.phone ||
      payload.billing_address?.phone ||
      payload.customer?.phone ||
      '';

    let customerPhone = '+919999999999';
    try {
      if (rawPhone) {
        customerPhone = normalizePhoneNumber(rawPhone);
      }
    } catch (err: any) {
      logger.warn(`[OrderService] Phone normalization warning for Shopify order ${rawShopifyId}: ${err.message}`);
      customerPhone = rawPhone;
    }

    const customerEmail = payload.email || payload.customer?.email || null;
    const shopifyOrderNumber = String(payload.order_number || payload.name || rawShopifyId).replace(/^#/, '');
    const totalAmount = parseFloat(payload.total_price || payload.current_total_price || '0');
    const currency = payload.currency || 'INR';
    const paymentMethod =
      payload.gateway ||
      (Array.isArray(payload.payment_gateway_names) ? payload.payment_gateway_names.join(', ') : 'Cash on Delivery');

    const isCOD = isCODOrder(payload);

    const order = await prisma.order.create({
      data: {
        shopifyOrderId,
        shopifyOrderNumber,
        customerName,
        customerPhone,
        customerEmail,
        totalAmount,
        currency,
        paymentMethod,
        isCOD,
        confirmationStatus: 'PENDING',
      },
    });

    await this.logEvent(order.id, 'ORDER_RECEIVED', {
      source: 'SHOPIFY_WEBHOOK',
      shopifyOrderId,
      shopifyOrderNumber,
      totalAmount,
      isCOD,
    });

    if (isCOD) {
      await this.logEvent(order.id, 'COD_DETECTED', {
        gateway: payload.gateway,
        paymentGatewayNames: payload.payment_gateway_names,
        sourceName: payload.source_name,
      });

      const messageResult = await this.whatsappProvider.sendOrderConfirmation({
        id: order.id,
        shopifyOrderId: order.shopifyOrderId,
        shopifyOrderNumber: order.shopifyOrderNumber,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        totalAmount: order.totalAmount,
        currency: order.currency,
        paymentMethod: order.paymentMethod,
      });

      await prisma.message.create({
        data: {
          orderId: order.id,
          channel: messageResult.channel,
          direction: 'OUTBOUND',
          messageType: 'template_order_confirmation',
          externalMessageId: messageResult.messageId,
          content: messageResult.content,
        },
      });

      await prisma.order.update({
        where: { id: order.id },
        data: { whatsappMessageId: messageResult.messageId },
      });

      await this.logEvent(order.id, 'CONFIRMATION_CREATED', {
        whatsappMessageId: messageResult.messageId,
      });

      await this.logEvent(order.id, 'WHATSAPP_MESSAGE_GENERATED', {
        messageId: messageResult.messageId,
        type: 'ORDER_CONFIRMATION_TEMPLATE',
      });
    } else {
      logger.info(`[OrderService] Non-COD order #${shopifyOrderNumber} processed. No confirmation sent.`);
    }

    return { order: await this.getOrderById(order.id), isDuplicate: false };
  }

  /**
   * Handles customer confirming the order via WhatsApp interactive button.
   */
  async confirmOrder(
    orderId: string,
    channel: 'MOCK_WHATSAPP' | 'WHATSAPP' = 'MOCK_WHATSAPP',
    externalMessageId?: string
  ): Promise<ConfirmOrderResult> {
    const order = await this.getOrderById(orderId);
    if (!order) {
      throw new Error(`Order not found: ${orderId}`);
    }

    // Idempotent check
    if (order.confirmationStatus === 'CONFIRMED') {
      return {
        success: true,
        message: 'This Nasalux order has already been confirmed. ✅',
        order,
        whatsappResponse: messageTemplateService.buildConfirmationReplyMessage(order),
      };
    }

    // Validate state transition
    if (order.confirmationStatus === 'CANCELLED') {
      throw new Error('Invalid state transition: Cannot confirm an order that has already been cancelled.');
    }

    // 1. Update status to CONFIRMED
    const updatedOrder = await prisma.order.update({
      where: { id: order.id },
      data: {
        confirmationStatus: 'CONFIRMED',
      },
    });

    // 2. Log CONFIRM_CLICKED event
    await this.logEvent(order.id, 'CONFIRM_CLICKED', {
      customerPhone: order.customerPhone,
      confirmedAt: new Date().toISOString(),
      channel,
      externalMessageId,
    });

    // 3. Tag Shopify order with COD-CONFIRMED
    const tagResult = await shopifyService.addOrderTag(order.shopifyOrderId, 'COD-CONFIRMED');
    await this.logEvent(order.id, 'SHOPIFY_TAG_ADDED', {
      tag: 'COD-CONFIRMED',
      isSimulated: tagResult.isSimulated,
      success: tagResult.success,
      details: tagResult.message,
    });

    // 4. Record customer inbound click in messages table
    await prisma.message.create({
      data: {
        orderId: order.id,
        channel,
        direction: 'INBOUND',
        messageType: 'button_reply',
        externalMessageId: externalMessageId || null,
        content: 'CONFIRM ORDER',
      },
    });

    // 5. Send confirmed-order WhatsApp template
    let whatsappResponse: string = '';
    try {
      const replyResult = await this.whatsappProvider.sendConfirmationReply({
        id: order.id,
        shopifyOrderId: order.shopifyOrderId,
        shopifyOrderNumber: order.shopifyOrderNumber,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        totalAmount: order.totalAmount,
        currency: order.currency,
        paymentMethod: order.paymentMethod,
        quantity: 1,
      });

      whatsappResponse = replyResult.content;

      await prisma.message.create({
        data: {
          orderId: order.id,
          channel: replyResult.channel,
          direction: 'OUTBOUND',
          messageType: 'automated_reply_confirmed',
          externalMessageId: replyResult.messageId,
          content: replyResult.content,
        },
      });

      await this.logEvent(order.id, 'WHATSAPP_MESSAGE_GENERATED', {
        messageId: replyResult.messageId,
        type: 'CONFIRMATION_REPLY',
        channel: replyResult.channel,
      });
    } catch (whatsappErr: any) {
      logger.error(
        `[OrderService] Failed to send confirmed WhatsApp template for order #${order.shopifyOrderNumber}: ${whatsappErr.message}`
      );
      await this.logEvent(order.id, 'WHATSAPP_SEND_FAILED', {
        type: 'CONFIRMATION_REPLY',
        error: whatsappErr.message,
      });
    }

    logger.info(`[OrderService] Order #${order.shopifyOrderNumber} successfully CONFIRMED.`);

    return {
      success: true,
      message: 'Order confirmed successfully.',
      order: await this.getOrderById(order.id),
      whatsappResponse: whatsappResponse || messageTemplateService.buildConfirmationReplyMessage(order),
    };
  }

  /**
   * Handles customer cancelling the order via WhatsApp interactive button.
   */
  async cancelOrder(
    orderId: string,
    channel: 'MOCK_WHATSAPP' | 'WHATSAPP' = 'MOCK_WHATSAPP',
    externalMessageId?: string
  ): Promise<CancelOrderResult> {
    const order = await this.getOrderById(orderId);
    if (!order) {
      throw new Error(`Order not found: ${orderId}`);
    }

    // Idempotent check
    if (order.confirmationStatus === 'CANCELLED') {
      return {
        success: true,
        message: 'This Nasalux order has already been cancelled.',
        order,
        whatsappResponse: messageTemplateService.buildCancellationReplyMessage(order),
      };
    }

    // Validate state transition
    if (order.confirmationStatus === 'CONFIRMED') {
      throw new Error('Invalid state transition: Cannot cancel an order that has already been confirmed.');
    }

    // 1. Update status to CANCELLED
    const updatedOrder = await prisma.order.update({
      where: { id: order.id },
      data: {
        confirmationStatus: 'CANCELLED',
      },
    });

    // 2. Log CANCEL_CLICKED event
    await this.logEvent(order.id, 'CANCEL_CLICKED', {
      customerPhone: order.customerPhone,
      cancelledAt: new Date().toISOString(),
      channel,
      externalMessageId,
    });

    // 3. Tag Shopify order with COD-CANCELLED
    const tagResult = await shopifyService.addOrderTag(order.shopifyOrderId, 'COD-CANCELLED');
    await this.logEvent(order.id, 'SHOPIFY_TAG_ADDED', {
      tag: 'COD-CANCELLED',
      isSimulated: tagResult.isSimulated,
      success: tagResult.success,
      details: tagResult.message,
    });

    // Auto-cancel if configured
    if (config.autoCancelShopifyOrder) {
      await shopifyService.cancelOrder(order.shopifyOrderId, 'CUSTOMER');
    }

    // 4. Record customer inbound click in messages table
    await prisma.message.create({
      data: {
        orderId: order.id,
        channel,
        direction: 'INBOUND',
        messageType: 'button_reply',
        externalMessageId: externalMessageId || null,
        content: 'CANCEL ORDER',
      },
    });

    // 5. Generate automated WhatsApp cancellation reply
    const replyResult = await this.whatsappProvider.sendCancellationReply({
      id: order.id,
      shopifyOrderId: order.shopifyOrderId,
      shopifyOrderNumber: order.shopifyOrderNumber,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      totalAmount: order.totalAmount,
    });

    await prisma.message.create({
      data: {
        orderId: order.id,
        channel: replyResult.channel,
        direction: 'OUTBOUND',
        messageType: 'automated_reply_cancelled',
        externalMessageId: replyResult.messageId,
        content: replyResult.content,
      },
    });

    await this.logEvent(order.id, 'WHATSAPP_MESSAGE_GENERATED', {
      messageId: replyResult.messageId,
      type: 'CANCELLATION_REPLY',
      channel: replyResult.channel,
    });

    logger.info(`[OrderService] Order #${order.shopifyOrderNumber} successfully CANCELLED.`);

    return {
      success: true,
      message: 'Order cancelled successfully.',
      order: await this.getOrderById(order.id),
      whatsappResponse: replyResult.content,
    };
  }

  /**
   * Resends confirmation request to customer respecting cooldown limits.
   */
  async resendConfirmation(orderId: string, forceOverride: boolean = false): Promise<ResendConfirmationResult> {
    const order = await this.getOrderById(orderId);
    if (!order) {
      throw new Error(`Order not found: ${orderId}`);
    }

    if (order.confirmationStatus !== 'PENDING') {
      throw new Error(
        `Cannot resend confirmation for an order that is already ${order.confirmationStatus}.`
      );
    }

    // Check cooldown based on the most recent outbound confirmation message
    const lastOutboundMessage = await prisma.message.findFirst({
      where: {
        orderId: order.id,
        direction: 'OUTBOUND',
        messageType: { in: ['template_order_confirmation', 'resend_confirmation'] },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (lastOutboundMessage && !forceOverride) {
      const elapsedMinutes = (Date.now() - new Date(lastOutboundMessage.createdAt).getTime()) / (1000 * 60);
      if (elapsedMinutes < config.resendCooldownMinutes) {
        const remainingMinutes = Math.ceil(config.resendCooldownMinutes - elapsedMinutes);
        return {
          success: false,
          message: 'Confirmation was recently sent. Please wait before resending.',
          cooldownRemainingMinutes: remainingMinutes,
        };
      }
    }

    // Send confirmation
    const messageResult = await this.whatsappProvider.sendOrderConfirmation({
      id: order.id,
      shopifyOrderId: order.shopifyOrderId,
      shopifyOrderNumber: order.shopifyOrderNumber,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      totalAmount: order.totalAmount,
      currency: order.currency,
      paymentMethod: order.paymentMethod,
    });

    const newMessage = await prisma.message.create({
      data: {
        orderId: order.id,
        channel: messageResult.channel,
        direction: 'OUTBOUND',
        messageType: 'resend_confirmation',
        externalMessageId: messageResult.messageId,
        content: messageResult.content,
      },
    });

    await prisma.order.update({
      where: { id: order.id },
      data: { whatsappMessageId: messageResult.messageId },
    });

    await this.logEvent(order.id, 'RESEND_CLICKED', {
      forced: forceOverride,
      messageId: messageResult.messageId,
    });

    await this.logEvent(order.id, 'WHATSAPP_MESSAGE_GENERATED', {
      messageId: messageResult.messageId,
      type: 'RESEND_CONFIRMATION',
    });

    return {
      success: true,
      message: 'Confirmation resent successfully.',
      whatsappMessage: newMessage,
    };
  }

  /**
   * Handles customer sending an inbound text message in WhatsApp.
   * If customer types "confirm", "yes", "1", "confirm order" -> triggers confirmOrder
   * If customer types "cancel", "no", "2", "cancel order" -> triggers cancelOrder
   */
  async handleInboundMessage(
    orderId: string,
    text: string,
    channel: 'MOCK_WHATSAPP' | 'WHATSAPP' = 'MOCK_WHATSAPP',
    externalMessageId?: string
  ) {
    const order = await this.getOrderById(orderId);
    if (!order) {
      throw new Error(`Order not found: ${orderId}`);
    }

    const trimmed = text.trim().toLowerCase();

    // Check confirm triggers
    if (['confirm', 'confirm order', 'yes', 'haan', '1', 'ok', 'yes confirm'].includes(trimmed)) {
      return this.confirmOrder(order.id, channel, externalMessageId);
    }

    // Check cancel triggers
    if (['cancel', 'cancel order', 'no', 'nahi', '2', 'please cancel', 'cancel my order'].includes(trimmed)) {
      return this.cancelOrder(order.id, channel, externalMessageId);
    }

    // Record custom inbound message
    await prisma.message.create({
      data: {
        orderId: order.id,
        channel,
        direction: 'INBOUND',
        messageType: 'text',
        externalMessageId: externalMessageId || null,
        content: text.trim(),
      },
    });

    // Provide automated support reply
    const replyContent = `Hi ${order.customerName.split(' ')[0]} 👋\n\nThank you for your message. If you want to confirm your Nasalux COD order #${order.shopifyOrderNumber}, please click [ CONFIRM ORDER ] above or reply "CONFIRM".\n\nTo cancel, please click [ CANCEL ORDER ] or reply "CANCEL".\n\nNasalux Support`;

    await prisma.message.create({
      data: {
        orderId: order.id,
        channel,
        direction: 'OUTBOUND',
        messageType: 'support_reply',
        content: replyContent,
      },
    });

    return {
      success: true,
      message: 'Message processed.',
      order: await this.getOrderById(order.id),
      whatsappResponse: replyContent,
    };
  }

  /**
   * Finds the most recent PENDING COD order for a given customer phone number.
   */
  async findLatestPendingOrderByPhone(phone: string) {
    const rawDigits = phone.replace(/[^0-9]/g, '');
    const normalized = normalizePhoneNumber(phone);

    return prisma.order.findFirst({
      where: {
        customerPhone: { in: [phone, normalized, rawDigits, `+${rawDigits}`] },
        confirmationStatus: 'PENDING',
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Retrieves single order by UUID id or shopifyOrderId.
   */
  async getOrderById(idOrShopifyId: string) {
    return prisma.order.findFirst({
      where: {
        OR: [{ id: idOrShopifyId }, { shopifyOrderId: idOrShopifyId }],
      },
      include: {
        events: {
          orderBy: { createdAt: 'desc' },
        },
        messages: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  /**
   * Lists orders with optional filtering and pagination.
   */
  async listOrders(filters?: {
    status?: string;
    isCOD?: boolean;
    search?: string;
    limit?: number;
    offset?: number;
  }) {
    const where: any = {};

    if (filters?.status) {
      where.confirmationStatus = filters.status;
    }

    if (typeof filters?.isCOD === 'boolean') {
      where.isCOD = filters.isCOD;
    }

    if (filters?.search) {
      const q = filters.search.trim();
      where.OR = [
        { shopifyOrderNumber: { contains: q } },
        { customerName: { contains: q } },
        { customerPhone: { contains: q } },
        { customerEmail: { contains: q } },
      ];
    }

    const [total, items] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: filters?.limit || 50,
        skip: filters?.offset || 0,
        include: {
          events: {
            take: 3,
            orderBy: { createdAt: 'desc' },
          },
          messages: {
            take: 1,
            orderBy: { createdAt: 'desc' },
          },
        },
      }),
    ]);

    return { total, items };
  }

  /**
   * Retrieves all messages for a specific order.
   */
  async getOrderMessages(orderId: string) {
    return prisma.message.findMany({
      where: { orderId },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Lists audit events across the platform.
   */
  async listEvents(filters?: { orderId?: string; eventType?: string; limit?: number; offset?: number }) {
    const where: any = {};
    if (filters?.orderId) where.orderId = filters.orderId;
    if (filters?.eventType) where.eventType = filters.eventType;

    const [total, items] = await Promise.all([
      prisma.orderEvent.count({ where }),
      prisma.orderEvent.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: filters?.limit || 100,
        skip: filters?.offset || 0,
        include: {
          order: {
            select: {
              id: true,
              shopifyOrderNumber: true,
              customerName: true,
              customerPhone: true,
            },
          },
        },
      }),
    ]);

    return { total, items };
  }

  /**
   * Calculates dashboard summary statistics.
   */
  async getDashboardStats() {
    const [total, pending, confirmed, cancelled, failed] = await Promise.all([
      prisma.order.count(),
      prisma.order.count({ where: { confirmationStatus: 'PENDING' } }),
      prisma.order.count({ where: { confirmationStatus: 'CONFIRMED' } }),
      prisma.order.count({ where: { confirmationStatus: 'CANCELLED' } }),
      prisma.order.count({ where: { confirmationStatus: 'FAILED' } }),
    ]);

    return {
      total,
      pending,
      confirmed,
      cancelled,
      failed,
    };
  }

  /**
   * Records an audit event in OrderEvent table.
   */
  private async logEvent(orderId: string, eventType: string, payload?: any) {
    try {
      await prisma.orderEvent.create({
        data: {
          orderId,
          eventType,
          payload: payload ? JSON.stringify(payload) : null,
        },
      });
    } catch (err: any) {
      logger.error(`[OrderService] Failed to record OrderEvent ${eventType} for order ${orderId}`, err.message);
    }
  }
}

export const orderService = new OrderService();
