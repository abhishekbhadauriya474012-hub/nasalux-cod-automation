import { Request, Response, NextFunction } from 'express';
import { config } from '../config/index.js';
import { shopifyService } from '../services/shopify.service.js';
import { metaWhatsAppProvider, getLatestInboundPhone } from '../providers/whatsapp/meta-whatsapp.provider.js';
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

      let recipientPhone = req.body?.phone;
      if (!recipientPhone) {
        recipientPhone = process.env.META_TEST_PHONE || process.env.META_RECIPIENT_PHONE || getLatestInboundPhone() || '';
      }

      if (!recipientPhone) {
        res.status(400).json({
          success: false,
          error: 'Recipient phone number not specified. Pass a verified test number or send a WhatsApp message to the business number first.',
        });
        return;
      }

      const templateName = req.body?.templateName || req.body?.template || config.whatsapp.meta.templateName;

      // If user wants hello_world template
      if (templateName === 'hello_world') {
        const result = await metaWhatsAppProvider.sendHelloWorldTemplate(recipientPhone);
        res.status(200).json({
          success: true,
          type: 'template',
          templateName: 'hello_world',
          messageId: result.messageId,
          channel: result.channel,
        });
        return;
      }

      // If user wants raw text message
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

      // Default: send order confirmation template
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

  /**
   * Checks the status and availability of message templates on Meta WhatsApp Business Platform.
   */
  async checkMetaTemplate(req: Request, res: Response): Promise<void> {
    try {
      const templateName = (req.query?.name as string) || config.whatsapp.meta.templateName || 'nasalux_cod_order_confirm';
      const accessToken = config.whatsapp.meta.accessToken;
      const apiVersion = config.whatsapp.meta.apiVersion || 'v21.0';

      if (!accessToken) {
        res.status(400).json({
          success: false,
          error: 'META_WHATSAPP_ACCESS_TOKEN is not configured.',
        });
        return;
      }

      let wabaId = config.whatsapp.meta.wabaId;
      let phoneDiagnostic: any = null;
      let debugTokenDiagnostic: any = null;

      if (config.whatsapp.meta.phoneNumberId) {
        // Method 1: Check phone number node directly with standard fields
        try {
          const phoneEndpoint = `https://graph.facebook.com/${apiVersion}/${config.whatsapp.meta.phoneNumberId}?fields=id,display_phone_number,verified_name,quality_rating,code_verification_status,name_status`;
          const phoneRes = await fetch(phoneEndpoint, {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          const phoneData = await phoneRes.json();
          if (phoneData?.error) {
            phoneDiagnostic = {
              valid: false,
              phoneNumberId: config.whatsapp.meta.phoneNumberId,
              error: phoneData.error.message || `Meta error code ${phoneData.error.code}`,
              code: phoneData.error.code,
              type: phoneData.error.type,
            };
          } else {
            phoneDiagnostic = {
              valid: true,
              phoneNumberId: phoneData.id || config.whatsapp.meta.phoneNumberId,
              displayPhoneNumber: phoneData.display_phone_number,
              verifiedName: phoneData.verified_name,
              qualityRating: phoneData.quality_rating,
              codeVerificationStatus: phoneData.code_verification_status,
              nameStatus: phoneData.name_status,
            };
          }
        } catch (e: any) {
          logger.debug('[SettingsController] phone endpoint resolution attempt failed:', e);
          phoneDiagnostic = { valid: false, error: e.message };
        }
      }

      if (!wabaId) {
        // Method 2: Check debug_token granular_scopes for WABA target_ids
        try {
          const debugEndpoint = `https://graph.facebook.com/${apiVersion}/debug_token?input_token=${accessToken}&access_token=${accessToken}`;
          const debugRes = await fetch(debugEndpoint);
          const debugData = await debugRes.json();
          if (debugData?.data) {
            debugTokenDiagnostic = {
              appId: debugData.data.app_id,
              type: debugData.data.type,
              isValid: debugData.data.is_valid,
              scopes: debugData.data.scopes,
            };
            const granularScopes = debugData.data.granular_scopes || [];
            for (const s of granularScopes) {
              if (s.target_ids && s.target_ids.length > 0) {
                wabaId = s.target_ids[0];
                debugTokenDiagnostic.resolvedWabaId = wabaId;
                break;
              }
            }

            // If still not resolved, query app's or user's whatsapp_business_accounts
            if (!wabaId && debugData.data.app_id) {
              const wabaEndpoint = `https://graph.facebook.com/${apiVersion}/${debugData.data.app_id}/whatsapp_business_accounts`;
              const wabaRes = await fetch(wabaEndpoint, {
                headers: { Authorization: `Bearer ${accessToken}` },
              });
              const wabaData = await wabaRes.json();
              if (wabaData?.data && wabaData.data.length > 0) {
                wabaId = wabaData.data[0].id;
                debugTokenDiagnostic.resolvedWabaId = wabaId;
              }
            }
          } else if (debugData?.error) {
            debugTokenDiagnostic = {
              isValid: false,
              error: debugData.error.message || `Meta error code ${debugData.error.code}`,
              code: debugData.error.code,
            };
          }
        } catch (e: any) {
          logger.debug('[SettingsController] debug_token resolution attempt skipped:', e);
        }
      }

      if (!wabaId) {
        res.status(400).json({
          success: false,
          error: 'Could not resolve WhatsApp Business Account ID (WABA_ID). Set META_WABA_ID in environment or verify phone permissions.',
          phoneNumberCheck: phoneDiagnostic,
          debugTokenCheck: debugTokenDiagnostic,
        });
        return;
      }

      const templateEndpoint = `https://graph.facebook.com/${apiVersion}/${wabaId}/message_templates?name=${encodeURIComponent(templateName)}`;
      const templateRes = await fetch(templateEndpoint, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const templateData = await templateRes.json();

      if (!templateRes.ok) {
        const errorMsg = templateData?.error?.message || `HTTP ${templateRes.status}`;
        res.status(502).json({
          success: false,
          error: `Meta WhatsApp API error: ${errorMsg}`,
        });
        return;
      }

      const templates = templateData?.data || [];
      const matched = templates.find((t: any) => t.name === templateName);

      if (!matched) {
        res.status(200).json({
          success: true,
          exists: false,
          templateName,
          status: 'NOT_FOUND',
          totalTemplatesOnAccount: templates.length,
          availableTemplateNames: templates.map((t: any) => t.name),
        });
        return;
      }

      res.status(200).json({
        success: true,
        exists: true,
        templateName: matched.name,
        status: matched.status,
        category: matched.category,
        language: matched.language,
        wabaId,
        phoneNumberDetails: phoneDiagnostic,
      });
    } catch (err: any) {
      logger.error(`[SettingsController] Check Meta template failed: ${err.message}`);
      res.status(502).json({
        success: false,
        error: err.message,
      });
    }
  }
}

export const settingsController = new SettingsController();
