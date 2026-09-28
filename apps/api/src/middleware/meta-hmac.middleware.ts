import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { RequestWithRawBody } from './shopify-hmac.middleware.js';

/**
 * Validates Meta (Facebook / WhatsApp) webhook payloads using the X-Hub-Signature-256 header.
 */
export function verifyMetaWebhook(
  req: RequestWithRawBody,
  res: Response,
  next: NextFunction
): void {
  const metaAppSecret = config.whatsapp.meta.appSecret;
  const signatureHeader = req.get('X-Hub-Signature-256') || req.get('x-hub-signature-256');

  // If in DEMO_MODE and no secret or header is provided, permit test webhook payloads
  if (config.demoMode && (!metaAppSecret || !signatureHeader)) {
    logger.debug('[MetaHMAC] Allowing unverified webhook in DEMO_MODE (no secret or signature provided).');
    return next();
  }

  if (!metaAppSecret) {
    logger.error('[MetaHMAC] Verification failed: META_APP_SECRET is not configured on the server.');
    res.status(500).json({ error: 'Meta webhook secret is not configured on server' });
    return;
  }

  if (!signatureHeader) {
    logger.warn('[MetaHMAC] Missing X-Hub-Signature-256 header.');
    res.status(401).json({ error: 'Missing X-Hub-Signature-256 header' });
    return;
  }

  // Meta signature format: sha256=<hex_digest>
  const parts = signatureHeader.split('=');
  const signatureHash = parts.length === 2 ? parts[1] : parts[0];

  const rawBody = req.rawBody || (typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}));

  const expectedHash = crypto
    .createHmac('sha256', metaAppSecret)
    .update(rawBody)
    .digest('hex');

  const sigBuffer = Buffer.from(signatureHash, 'utf8');
  const expBuffer = Buffer.from(expectedHash, 'utf8');

  if (sigBuffer.length !== expBuffer.length || !crypto.timingSafeEqual(sigBuffer, expBuffer)) {
    logger.warn('[MetaHMAC] Signature mismatch for Meta WhatsApp webhook.');
    res.status(401).json({ error: 'Invalid Meta webhook signature' });
    return;
  }

  logger.debug('[MetaHMAC] Webhook signature verified successfully.');
  next();
}
