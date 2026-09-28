import { WhatsAppProvider } from './whatsapp.provider.interface.js';
import { mockWhatsAppProvider } from './mock-whatsapp.provider.js';
import { metaWhatsAppProvider } from './meta-whatsapp.provider.js';
import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';

/**
 * Returns the active WhatsApp provider based on application configuration.
 *
 * Rules:
 * 1. If DEMO_MODE is true, always uses MockWhatsAppProvider.
 * 2. If WHATSAPP_PROVIDER === 'meta' and credentials exist, uses MetaWhatsAppProvider.
 * 3. Defaults safely to MockWhatsAppProvider.
 */
export function getWhatsAppProvider(): WhatsAppProvider {
  if (config.demoMode) {
    logger.debug('[WhatsAppFactory] DEMO_MODE active: using MockWhatsAppProvider.');
    return mockWhatsAppProvider;
  }

  if (config.whatsapp.provider === 'meta') {
    const hasCredentials = Boolean(
      config.whatsapp.meta.accessToken && config.whatsapp.meta.phoneNumberId
    );

    if (hasCredentials) {
      logger.debug('[WhatsAppFactory] Using live MetaWhatsAppProvider.');
      return metaWhatsAppProvider;
    }

    if (config.nodeEnv === 'production') {
      logger.error(
        '[WhatsAppFactory] WHATSAPP_PROVIDER=meta requested in production, but META_WHATSAPP_ACCESS_TOKEN or META_PHONE_NUMBER_ID is missing!'
      );
      throw new Error(
        'Meta WhatsApp Cloud API credentials are not configured. Set META_WHATSAPP_ACCESS_TOKEN and META_PHONE_NUMBER_ID.'
      );
    }

    logger.warn(
      '[WhatsAppFactory] WHATSAPP_PROVIDER=meta requested but credentials missing in dev; falling back to MockWhatsAppProvider.'
    );
    return mockWhatsAppProvider;
  }

  return mockWhatsAppProvider;
}

export * from './whatsapp.provider.interface.js';
export * from './mock-whatsapp.provider.js';
export * from './meta-whatsapp.provider.js';
