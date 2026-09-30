import { Request, Response, NextFunction } from 'express';
import { orderService } from '../services/order.service.js';
import { shopifyOrderWebhookSchema } from '../schemas/webhook.schema.js';
import { config } from '../config/index.js';
import { prisma } from '../db/client.js';
import { logger } from '../utils/logger.js';
import { setLatestInboundPhone } from '../providers/whatsapp/meta-whatsapp.provider.js';

export class WebhookController {
  /**
   * Processes incoming Shopify `orders/create` webhooks.
   */
  async handleShopifyOrdersCreate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsedBody = shopifyOrderWebhookSchema.parse(req.body);

      // Process order idempotently
      const result = await orderService.processShopifyOrderWebhook(parsedBody);

      logger.info(
        `[WebhookController] Shopify order webhook processed: Order #${result.order?.shopifyOrderNumber} (Duplicate: ${result.isDuplicate})`
      );

      // Return quickly with 200
      res.status(200).json({
        received: true,
        isDuplicate: result.isDuplicate,
        orderId: result.order?.id,
        status: result.order?.confirmationStatus,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Handles Meta WhatsApp webhook subscription verification challenge (hub.challenge).
   */
  handleMetaWebhookVerification(req: Request, res: Response): void {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (!mode || !token) {
      res.status(400).json({ error: 'Missing hub.mode or hub.verify_token' });
      return;
    }

    const expectedToken = config.whatsapp.meta.verifyToken;

    if (mode === 'subscribe' && token === expectedToken) {
      logger.info('[MetaWebhook] Subscription verification handshake passed successfully.');
      res.status(200).send(challenge);
      return;
    }

    logger.warn('[MetaWebhook] Verification challenge failed: invalid token or mode.', {
      mode,
      tokenMatch: token === expectedToken,
    });
    res.status(403).json({ error: 'Forbidden', message: 'Verification token mismatch' });
  }

  /**
   * Handles incoming Meta WhatsApp events (interactive buttons, quick replies, customer text).
   */
  async handleMetaWebhookEvent(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = req.body;

      if (body?.object !== 'whatsapp_business_account') {
        res.status(200).json({ status: 'ignored_object_type' });
        return;
      }

      const entries = body?.entry || [];

      for (const entry of entries) {
        const changes = entry?.changes || [];
        for (const change of changes) {
          const value = change?.value;
          const messages = value?.messages || [];

          for (const message of messages) {
            const wamid = message?.id;
            const fromPhone = message?.from || value?.contacts?.[0]?.wa_id;

            if (fromPhone) {
              setLatestInboundPhone(fromPhone);
            }

            // 1. Idempotency check: Deduplicate already processed WhatsApp message IDs
            if (wamid) {
              const existing = await prisma.message.findFirst({
                where: { externalMessageId: wamid },
              });
              if (existing) {
                logger.info(`[MetaWebhook] Skipping duplicate message event (WAMID: ${wamid})`);
                continue;
              }
            }

            // 2. Quick Reply Button Tap
            if (message?.type === 'button') {
              const payload: string = message.button?.payload || message.button?.text || '';
              await this.processButtonPayload(payload, fromPhone, wamid);
            }
            // 3. Interactive Button Reply
            else if (message?.type === 'interactive') {
              const buttonReply = message.interactive?.button_reply;
              const payload: string = buttonReply?.id || buttonReply?.title || '';
              await this.processButtonPayload(payload, fromPhone, wamid);
            }
            // 4. Inbound Customer Text Fallback
            else if (message?.type === 'text') {
              const text: string = message.text?.body || '';
              if (fromPhone && text) {
                const pendingOrder = await orderService.findLatestPendingOrderByPhone(fromPhone);
                if (pendingOrder) {
                  logger.info(
                    `[MetaWebhook] Routing inbound text "${text}" from ${fromPhone} to pending Order #${pendingOrder.shopifyOrderNumber}`
                  );
                  await orderService.handleInboundMessage(pendingOrder.id, text, 'WHATSAPP', wamid);
                } else {
                  logger.info(`[MetaWebhook] Inbound text from ${fromPhone} received with no active pending order.`);
                }
              }
            }
          }
        }
      }

      // Fast HTTP 200 acknowledgment for Meta Cloud API
      res.status(200).json({ status: 'ok', received: true });
    } catch (error) {
      logger.error('[MetaWebhook] Error processing incoming Meta WhatsApp webhook event:', error);
      next(error);
    }
  }

  /**
   * Helper to dispatch confirm/cancel actions from button payloads.
   */
  private async processButtonPayload(payload: string, fromPhone?: string, wamid?: string): Promise<void> {
    const normalized = (payload || '').trim().toUpperCase();

    if (normalized.startsWith('CONFIRM_')) {
      const orderId = payload.replace(/^CONFIRM_/i, '').trim();
      logger.info(`[MetaWebhook] Customer tapped CONFIRM ORDER for Order ID ${orderId}`);
      await orderService.confirmOrder(orderId, 'WHATSAPP', wamid);
    } else if (normalized.startsWith('CANCEL_')) {
      const orderId = payload.replace(/^CANCEL_/i, '').trim();
      logger.info(`[MetaWebhook] Customer tapped CANCEL ORDER for Order ID ${orderId}`);
      await orderService.cancelOrder(orderId, 'WHATSAPP', wamid);
    } else if (normalized.includes('CONFIRM') || normalized === 'CONFIRM ORDER' || normalized === 'CONFIRM_ORDER') {
      if (fromPhone) {
        const pendingOrder = await orderService.findLatestPendingOrderByPhone(fromPhone);
        if (pendingOrder) {
          logger.info(`[MetaWebhook] Customer tapped CONFIRM ORDER for pending Order #${pendingOrder.shopifyOrderNumber}`);
          await orderService.confirmOrder(pendingOrder.id, 'WHATSAPP', wamid);
        } else {
          logger.warn(`[MetaWebhook] Received CONFIRM button from ${fromPhone} with no active pending order.`);
        }
      }
    } else if (normalized.includes('CANCEL') || normalized === 'CANCEL ORDER' || normalized === 'CANCEL_ORDER') {
      if (fromPhone) {
        const pendingOrder = await orderService.findLatestPendingOrderByPhone(fromPhone);
        if (pendingOrder) {
          logger.info(`[MetaWebhook] Customer tapped CANCEL ORDER for pending Order #${pendingOrder.shopifyOrderNumber}`);
          await orderService.cancelOrder(pendingOrder.id, 'WHATSAPP', wamid);
        } else {
          logger.warn(`[MetaWebhook] Received CANCEL button from ${fromPhone} with no active pending order.`);
        }
      }
    } else {
      logger.warn(`[MetaWebhook] Unknown button payload format: "${payload}"`);
    }
  }
}

export const webhookController = new WebhookController();
