import { WhatsAppProvider } from './whatsapp.provider.interface.js';
import { mockWhatsAppProvider } from './mock-whatsapp.provider.js';

/**
 * Returns active WhatsApp provider.
 * Currently uses MockWhatsAppProvider.
 * In the future, this factory will return MetaWhatsAppProvider when configured.
 */
export function getWhatsAppProvider(): WhatsAppProvider {
  return mockWhatsAppProvider;
}

export * from './whatsapp.provider.interface.js';
export * from './mock-whatsapp.provider.js';
