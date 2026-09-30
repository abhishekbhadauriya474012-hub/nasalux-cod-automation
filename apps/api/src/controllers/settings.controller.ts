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

      const explicitWabaId = (req.query?.wabaId as string) || (req.query?.waba_id as string);
      let wabaId = explicitWabaId || config.whatsapp.meta.wabaId;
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

      let wabaName: string | null = null;
      let wabaAccountsFound: any[] = [];
      let discoveryLogs: string[] = [];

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
                discoveryLogs.push(`Found WABA ${wabaId} in debug_token granular_scopes for scope ${s.scope}`);
                break;
              }
            }

            const appId = debugData.data.app_id;

            // Strategy A: me/businesses
            try {
              const bizEndpoint = `https://graph.facebook.com/${apiVersion}/me/businesses?fields=id,name,owned_whatsapp_business_accounts{id,name,currency,phone_numbers{id,display_phone_number,verified_name}},client_whatsapp_business_accounts{id,name,currency,phone_numbers{id,display_phone_number,verified_name}}`;
              const bizRes = await fetch(bizEndpoint, { headers: { Authorization: `Bearer ${accessToken}` } });
              const bizData = await bizRes.json();
              if (bizData?.data && bizData.data.length > 0) {
                for (const b of bizData.data) {
                  const owned = b.owned_whatsapp_business_accounts?.data || [];
                  const client = b.client_whatsapp_business_accounts?.data || [];
                  for (const acc of [...owned, ...client]) {
                    wabaAccountsFound.push({
                      id: acc.id,
                      name: acc.name,
                      businessName: b.name,
                      phoneNumbers: acc.phone_numbers?.data || [],
                    });
                  }
                }
              } else if (bizData?.error) {
                discoveryLogs.push(`me/businesses: ${bizData.error.message} (code ${bizData.error.code})`);
              } else {
                discoveryLogs.push(`me/businesses: 0 businesses found for this token`);
              }
            } catch (e: any) {
              discoveryLogs.push(`me/businesses error: ${e.message}`);
            }

            // Strategy B: me/whatsapp_business_accounts & me/assigned_whatsapp_business_accounts
            for (const ep of ['me/whatsapp_business_accounts', 'me/assigned_whatsapp_business_accounts']) {
              try {
                const meWabaEndpoint = `https://graph.facebook.com/${apiVersion}/${ep}?fields=id,name,currency,phone_numbers{id,display_phone_number,verified_name}`;
                const meWabaRes = await fetch(meWabaEndpoint, { headers: { Authorization: `Bearer ${accessToken}` } });
                const meWabaData = await meWabaRes.json();
                if (meWabaData?.data && meWabaData.data.length > 0) {
                  for (const acc of meWabaData.data) {
                    if (!wabaAccountsFound.some((x) => x.id === acc.id)) {
                      wabaAccountsFound.push({
                        id: acc.id,
                        name: acc.name,
                        phoneNumbers: acc.phone_numbers?.data || [],
                      });
                    }
                  }
                } else if (meWabaData?.error) {
                  discoveryLogs.push(`${ep}: ${meWabaData.error.message} (code ${meWabaData.error.code})`);
                } else {
                  discoveryLogs.push(`${ep}: 0 accounts found`);
                }
              } catch (e: any) {
                discoveryLogs.push(`${ep} error: ${e.message}`);
              }
            }

            // Strategy C: appId/whatsapp_business_accounts
            if (appId) {
              try {
                const appWabaEndpoint = `https://graph.facebook.com/${apiVersion}/${appId}/whatsapp_business_accounts?fields=id,name,currency,phone_numbers{id,display_phone_number,verified_name}`;
                const appWabaRes = await fetch(appWabaEndpoint, { headers: { Authorization: `Bearer ${accessToken}` } });
                const appWabaData = await appWabaRes.json();
                if (appWabaData?.data && appWabaData.data.length > 0) {
                  for (const acc of appWabaData.data) {
                    if (!wabaAccountsFound.some((x) => x.id === acc.id)) {
                      wabaAccountsFound.push({
                        id: acc.id,
                        name: acc.name,
                        phoneNumbers: acc.phone_numbers?.data || [],
                      });
                    }
                  }
                } else if (appWabaData?.error) {
                  discoveryLogs.push(`app/whatsapp_business_accounts: ${appWabaData.error.message} (code ${appWabaData.error.code})`);
                } else {
                  discoveryLogs.push(`app/whatsapp_business_accounts: 0 accounts found`);
                }
              } catch (e: any) {
                discoveryLogs.push(`app/whatsapp_business_accounts error: ${e.message}`);
              }
            }

            // Match phone number ID across discovered WABAs
            const targetPhoneId = config.whatsapp.meta.phoneNumberId;
            if (targetPhoneId && wabaAccountsFound.length > 0) {
              const matchedByPhone = wabaAccountsFound.find((w) =>
                w.phoneNumbers?.some((p: any) => String(p.id) === String(targetPhoneId))
              );
              if (matchedByPhone) {
                wabaId = matchedByPhone.id;
                wabaName = matchedByPhone.name;
                discoveryLogs.push(`Phone ${targetPhoneId} matched WABA ${wabaId} (${wabaName})`);
              } else if (!wabaId && wabaAccountsFound.length === 1) {
                wabaId = wabaAccountsFound[0].id;
                wabaName = wabaAccountsFound[0].name;
                discoveryLogs.push(`Defaulted to single accessible WABA ${wabaId} (${wabaName})`);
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
          wabaAccountsFound,
          discoveryLogs,
        });
        return;
      }

      let wabaNodeDetails: any = null;
      let wabaPhoneNumbers: any[] = [];

      // Query WABA details directly
      try {
        const wabaNodeEndpoint = `https://graph.facebook.com/${apiVersion}/${wabaId}?fields=id,name,currency,timezone_id,account_review_status`;
        const wabaNodeRes = await fetch(wabaNodeEndpoint, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const wabaNodeData = await wabaNodeRes.json();
        if (wabaNodeData?.id) {
          wabaNodeDetails = wabaNodeData;
          wabaName = wabaNodeData.name || wabaName;
        } else if (wabaNodeData?.error) {
          wabaNodeDetails = { error: wabaNodeData.error.message, code: wabaNodeData.error.code, type: wabaNodeData.error.type };
        }
      } catch (e: any) {
        wabaNodeDetails = { error: e.message };
      }

      // Query phone numbers under this WABA
      try {
        const wabaPhonesEndpoint = `https://graph.facebook.com/${apiVersion}/${wabaId}/phone_numbers?fields=id,display_phone_number,verified_name,quality_rating,code_verification_status,name_status`;
        const wabaPhonesRes = await fetch(wabaPhonesEndpoint, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const wabaPhonesData = await wabaPhonesRes.json();
        if (wabaPhonesData?.data) {
          wabaPhoneNumbers = wabaPhonesData.data;
        }
      } catch (e: any) {
        logger.debug('[SettingsController] WABA phone numbers query failed:', e);
      }

      const isTargetPhoneInWaba = Boolean(
        config.whatsapp.meta.phoneNumberId &&
          wabaPhoneNumbers.some((p) => String(p.id) === String(config.whatsapp.meta.phoneNumberId))
      );

      const templateEndpoint = `https://graph.facebook.com/${apiVersion}/${wabaId}/message_templates?limit=100`;
      const templateRes = await fetch(templateEndpoint, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const templateData = await templateRes.json();

      if (!templateRes.ok) {
        const errorMsg = templateData?.error?.message || `HTTP ${templateRes.status}`;
        res.status(502).json({
          success: false,
          error: `Meta WhatsApp API error: ${errorMsg}`,
          metaHttpCode: templateRes.status,
          metaErrorCode: templateData?.error?.code,
          wabaId,
          wabaName,
          wabaDetails: wabaNodeDetails,
          wabaPhoneNumbers,
          isTargetPhoneInWaba,
          phoneNumberDetails: phoneDiagnostic,
        });
        return;
      }

      const templateId = (req.query?.templateId as string) || (req.query?.id as string) || '1629833388614368';
      let templateByIdDetails: any = null;

      if (templateId) {
        try {
          const directTemplateEndpoint = `https://graph.facebook.com/${apiVersion}/${templateId}?fields=id,name,status,category,language,components,quality_score`;
          const directRes = await fetch(directTemplateEndpoint, {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          const directData = await directRes.json();
          if (directData?.id) {
            templateByIdDetails = directData;
          } else if (directData?.error) {
            templateByIdDetails = {
              valid: false,
              error: directData.error.message,
              code: directData.error.code,
              type: directData.error.type,
            };
          }
        } catch (e: any) {
          templateByIdDetails = { error: e.message };
        }
      }

      const templates: any[] = templateData?.data || [];
      const templateSummaries = templates.map((t: any) => ({
        id: t.id,
        name: t.name,
        status: t.status,
        category: t.category,
        language: t.language,
        components: t.components,
      }));

      const matched =
        templates.find(
          (t: any) => t.name === templateName || t.name?.toLowerCase() === templateName?.toLowerCase()
        ) || (templateByIdDetails?.id ? templateByIdDetails : null);

      if (!matched) {
        res.status(200).json({
          success: true,
          exists: false,
          templateName,
          templateId,
          templateByIdDetails,
          status: 'NOT_FOUND',
          totalTemplatesOnAccount: templates.length,
          allTemplatesOnAccount: templateSummaries,
          availableTemplateNames: templates.map((t: any) => t.name),
          wabaId,
          wabaName,
          wabaDetails: wabaNodeDetails,
          wabaPhoneNumbers,
          isTargetPhoneInWaba,
          phoneNumberDetails: phoneDiagnostic,
        });
        return;
      }

      res.status(200).json({
        success: true,
        exists: true,
        templateName: matched.name,
        templateId: matched.id || templateId,
        templateByIdDetails,
        status: matched.status,
        category: matched.category,
        language: matched.language,
        components: matched.components,
        wabaId,
        wabaName,
        wabaDetails: wabaNodeDetails,
        wabaPhoneNumbers,
        isTargetPhoneInWaba,
        phoneNumberDetails: phoneDiagnostic,
        wabaAccountsFound,
        allTemplatesOnAccount: templateSummaries,
      });
    } catch (err: any) {
      logger.error(`[SettingsController] Check Meta template failed: ${err.message}`);
      res.status(502).json({
        success: false,
        error: err.message,
      });
    }
  }

  /**
   * Registers a WhatsApp Business phone number node on Meta Cloud API with a 6-digit PIN.
   */
  async registerPhoneNumber(req: Request, res: Response): Promise<void> {
    try {
      const pin = req.body?.pin || '123456';
      const accessToken = config.whatsapp.meta.accessToken;
      const phoneNumberId = config.whatsapp.meta.phoneNumberId;
      const apiVersion = config.whatsapp.meta.apiVersion || 'v21.0';

      if (!accessToken || !phoneNumberId) {
        res.status(400).json({ success: false, error: 'Meta WhatsApp credentials are not configured.' });
        return;
      }

      const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/register`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          pin,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        res.status(502).json({
          success: false,
          error: data?.error?.message || `HTTP ${response.status}`,
          code: data?.error?.code,
          type: data?.error?.type,
        });
        return;
      }

      res.status(200).json({
        success: true,
        data,
        message: 'Phone number successfully registered with Meta WhatsApp Cloud API.',
      });
    } catch (err: any) {
      logger.error(`[SettingsController] Register phone number failed: ${err.message}`);
      res.status(502).json({ success: false, error: err.message });
    }
  }
}

export const settingsController = new SettingsController();
