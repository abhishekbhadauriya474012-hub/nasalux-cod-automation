import { Router } from 'express';
import { webhookController } from '../controllers/webhook.controller.js';
import { verifyShopifyWebhook } from '../middleware/shopify-hmac.middleware.js';
import { verifyMetaWebhook } from '../middleware/meta-hmac.middleware.js';

const router = Router();

// Shopify Webhook Endpoint (Orders Create)
router.post(
  '/shopify/orders-create',
  verifyShopifyWebhook,
  (req, res, next) => webhookController.handleShopifyOrdersCreate(req, res, next)
);

// Meta WhatsApp Webhook Subscription Verification (GET handshake)
router.get(
  '/meta/whatsapp',
  (req, res) => webhookController.handleMetaWebhookVerification(req, res)
);

// Meta WhatsApp Webhook Inbound Events (POST messages, button taps)
router.post(
  '/meta/whatsapp',
  verifyMetaWebhook,
  (req, res, next) => webhookController.handleMetaWebhookEvent(req, res, next)
);

export default router;
