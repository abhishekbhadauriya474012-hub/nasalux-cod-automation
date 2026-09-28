import { Request, Response, NextFunction } from 'express';
import { orderService } from '../services/order.service.js';
import { shopifyOrderWebhookSchema } from '../schemas/webhook.schema.js';
import { logger } from '../utils/logger.js';

export class WebhookController {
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
}

export const webhookController = new WebhookController();
