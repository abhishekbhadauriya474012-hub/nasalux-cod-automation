import { Request, Response, NextFunction } from 'express';
import { config } from '../config/index.js';
import { shopifyService } from '../services/shopify.service.js';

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
}

export const settingsController = new SettingsController();
