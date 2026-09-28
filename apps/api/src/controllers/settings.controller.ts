import { Request, Response, NextFunction } from 'express';
import { config } from '../config/index.js';
import { shopifyService } from '../services/shopify.service.js';

export class SettingsController {
  getSettings(req: Request, res: Response, next: NextFunction): void {
    try {
      const isShopifyConfigured = shopifyService.isConfigured();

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
          mode: 'MOCK_WHATSAPP',
          providerName: 'Mock WhatsApp Simulator',
          metaApiConnected: false,
          statusMessage: 'Active (Simulated). Meta WhatsApp Cloud API not connected yet.',
          nextPhase: 'Replace MockWhatsAppProvider with MetaWhatsAppProvider in future phase.',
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
}

export const settingsController = new SettingsController();
