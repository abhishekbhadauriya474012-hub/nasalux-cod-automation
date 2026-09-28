import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

export interface RequestWithRawBody extends Request {
  rawBody?: Buffer | string;
}

/**
 * Express middleware to verify Shopify Webhook HMAC-SHA256 signature using raw request body.
 */
export function verifyShopifyWebhook(
  req: RequestWithRawBody,
  res: Response,
  next: NextFunction
): void {
  const hmacHeader = req.get('X-Shopify-Hmac-SHA256');
  const secret = config.shopify.webhookSecret;

  // If in DEMO_MODE and no secret or header is provided, permit test webhook payloads
  if (config.demoMode && (!secret || !hmacHeader)) {
    logger.warn('[ShopifyHMAC] Allowing unverified webhook in DEMO_MODE (no secret or signature provided).');
    return next();
  }

  if (!secret) {
    logger.error('[ShopifyHMAC] Verification failed: SHOPIFY_WEBHOOK_SECRET is not configured on the server.');
    res.status(500).json({
      error: 'Webhook secret is not configured on server',
    });
    return;
  }

  if (!hmacHeader) {
    logger.warn('[ShopifyHMAC] Missing X-Shopify-Hmac-SHA256 header.');
    res.status(401).json({
      error: 'Missing Shopify HMAC signature header',
    });
    return;
  }

  const rawBody = req.rawBody || (typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
  if (!rawBody) {
    logger.error('[ShopifyHMAC] Raw body missing for HMAC verification.');
    res.status(400).json({
      error: 'Cannot verify webhook without raw request body',
    });
    return;
  }

  try {
    const generatedHash = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('base64');

    const generatedBuffer = Buffer.from(generatedHash);
    const receivedBuffer = Buffer.from(hmacHeader);

    if (
      generatedBuffer.length !== receivedBuffer.length ||
      !crypto.timingSafeEqual(generatedBuffer, receivedBuffer)
    ) {
      logger.warn('[ShopifyHMAC] Signature mismatch for Shopify webhook.');
      res.status(401).json({
        error: 'Invalid Shopify HMAC signature',
      });
      return;
    }

    // Signature valid
    return next();
  } catch (err: any) {
    logger.error('[ShopifyHMAC] HMAC validation exception:', err.message);
    res.status(401).json({
      error: 'HMAC verification failed',
    });
    return;
  }
}
