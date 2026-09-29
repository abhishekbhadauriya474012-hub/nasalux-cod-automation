import { Request, Response, NextFunction } from 'express';
import { config } from '../config/index.js';
import { shopifyService } from '../services/shopify.service.js';
import { metaWhatsAppProvider } from '../providers/whatsapp/meta-whatsapp.provider.js';
import { logger } from '../utils/logger.js';

export class SettingsController {
  getSettings(req: Request, res: Response, next: NextFunction): void {
    try {
      const isShopifyConfigured = shopifyService.isConfigured();

      const isMetaConfigured = Boolean(config.whatsapp.meta.accessToken && config.whatsapp.meta.phoneNumberId);
      const isMetaActive = config.whatsapp.provider === 'meta' && !config.demoMode && isMetaConfigured;

      res.json({
        demoMode: config.demoMode,
        environment: config.nodeEnv,
        resendCooldownMinutes: config.resendCooldownMinutes,
        autoCancelShopifyOrder: config.autoCancelShopifyOrder,
        shopify: {
          storeDomain: config.shopify.storeDomain,
          apiVersion: config.shopify.apiVersion,
          authMethod:
            config.shopify.clientId && config.shopify.clientSecret
              ? 'CLIENT_CREDENTIALS'
              : config.shopify.adminAccessToken
              ? 'STATIC_TOKEN'
              : 'NONE',
          hasClientId: Boolean(config.shopify.clientId),
          hasClientSecret: Boolean(config.shopify.clientSecret),
          hasAccessToken: Boolean(config.shopify.adminAccessToken),
          hasWebhookSecret: Boolean(config.shopify.webhookSecret),
          isConnected: isShopifyConfigured,
          webhookEndpoint: '/webhooks/shopify/orders-create',
        },
        whatsapp: {
          mode: isMetaActive ? 'WHATSAPP' : 'MOCK_WHATSAPP',
          providerName: isMetaActive ? 'Meta WhatsApp Cloud API' : 'Mock WhatsApp Simulator',
          metaApiConnected: isMetaActive,
          configuredProvider: config.whatsapp.provider,
          hasAccessToken: Boolean(config.whatsapp.meta.accessToken),
          hasPhoneNumberId: Boolean(config.whatsapp.meta.phoneNumberId),
          hasAppSecret: Boolean(config.whatsapp.meta.appSecret),
          hasVerifyToken: Boolean(config.whatsapp.meta.verifyToken),
          apiVersion: config.whatsapp.meta.apiVersion,
          templateName: config.whatsapp.meta.templateName,
          webhookEndpoint: '/webhooks/meta/whatsapp',
          statusMessage: isMetaActive
            ? 'Active (Live Meta WhatsApp Cloud API).'
            : 'Active (Simulated Mock WhatsApp).',
        },
        codRules: {
          paymentMethods: config.cod.paymentMethods,
          sourceNames: config.cod.sourceNames,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Safely tests outbound Meta WhatsApp message transmission using configured credentials.
   */
  async testMetaWhatsApp(req: Request, res: Response): Promise<void> {
    try {
      const recipientPhone = req.body?.phone || '+916261234567';
      const isConfigured = Boolean(
        config.whatsapp.meta.accessToken && config.whatsapp.meta.phoneNumberId
      );

      if (!isConfigured) {
        res.status(400).json({
          success: false,
          error: 'Meta WhatsApp credentials are not configured on the server.',
        });
        return;
      }

      if (req.body?.type === 'text') {
        const textMessage = req.body?.message || 'Nasalux COD Test Message';
        const result = await metaWhatsAppProvider.sendMessage(recipientPhone, textMessage);
        res.status(200).json({
          success: true,
          type: 'text',
          messageId: result.messageId,
          channel: result.channel,
        });
        return;
      }

      const result = await metaWhatsAppProvider.sendOrderConfirmation({
        id: 'test-preview-' + Date.now(),
        shopifyOrderId: 'gid://shopify/Order/9999999999',
        shopifyOrderNumber: req.body?.shopifyOrderNumber || 'TEST-1001',
        customerName: req.body?.customerName || 'Test Customer',
        customerPhone: recipientPhone,
        totalAmount: req.body?.totalAmount || 2499,
        paymentMethod: 'Cash on Delivery',
      });

      res.status(200).json({
        success: true,
        type: 'template',
        templateName: config.whatsapp.meta.templateName,
        messageId: result.messageId,
        channel: result.channel,
      });
    } catch (err: any) {
      logger.error(`[SettingsController] Meta WhatsApp outbound test failed: ${err.message}`);
      res.status(502).json({
        success: false,
        error: err.message,
      });
    }
  }
}

export const settingsController = new SettingsController();
