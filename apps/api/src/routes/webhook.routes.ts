import { Router } from 'express';
import { webhookController } from '../controllers/webhook.controller.js';
import { verifyShopifyWebhook } from '../middleware/shopify-hmac.middleware.js';

const router = Router();

router.post(
  '/shopify/orders-create',
  verifyShopifyWebhook,
  (req, res, next) => webhookController.handleShopifyOrdersCreate(req, res, next)
);

export default router;
