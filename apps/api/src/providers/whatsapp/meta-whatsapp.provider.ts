import {
  WhatsAppProvider,
  WhatsAppOrderPayload,
  SendMessageResult,
} from './whatsapp.provider.interface.js';
import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';
import { messageTemplateService } from '../../services/message-template.service.js';

export class MetaWhatsAppProvider implements WhatsAppProvider {
  private get accessToken(): string {
    return config.whatsapp.meta.accessToken;
  }

  private get phoneNumberId(): string {
    return config.whatsapp.meta.phoneNumberId;
  }

  private get apiVersion(): string {
    return config.whatsapp.meta.apiVersion || 'v21.0';
  }

  private get templateName(): string {
    return config.whatsapp.meta.templateName || 'nasalux_cod_order_confirm';
  }

  private get endpoint(): string {
    return `https://graph.facebook.com/${this.apiVersion}/${this.phoneNumberId}/messages`;
  }

  /**
   * Helper to construct the exact Meta Cloud API template payload.
   */
  public buildConfirmationTemplatePayload(order: WhatsAppOrderPayload): Record<string, any> {
    const firstName = order.customerName.trim().split(' ')[0] || 'Customer';
    const cleanPhone = order.customerPhone.replace(/[^0-9]/g, '');
    const amountStr = typeof order.totalAmount === 'number'
      ? order.totalAmount.toLocaleString('en-IN')
      : String(order.totalAmount);

    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: cleanPhone,
      type: 'template',
      template: {
        name: this.templateName,
        language: { code: 'en' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: firstName },
              { type: 'text', text: order.shopifyOrderNumber },
              { type: 'text', text: `₹${amountStr}` },
              { type: 'text', text: order.paymentMethod || 'Cash on Delivery' },
            ],
          },
          {
            type: 'button',
            sub_type: 'quick_reply',
            index: '0',
            parameters: [{ type: 'payload', payload: `CONFIRM_${order.id}` }],
          },
          {
            type: 'button',
            sub_type: 'quick_reply',
            index: '1',
            parameters: [{ type: 'payload', payload: `CANCEL_${order.id}` }],
          },
        ],
      },
    };
  }

  /**
   * Sends the initial Order Confirmation WhatsApp template message to the customer.
   */
  async sendOrderConfirmation(order: WhatsAppOrderPayload): Promise<SendMessageResult> {
    if (!this.accessToken || !this.phoneNumberId) {
      throw new Error(
        'Meta WhatsApp credentials unconfigured. Set META_WHATSAPP_ACCESS_TOKEN and META_PHONE_NUMBER_ID.'
      );
    }

    const payload = this.buildConfirmationTemplatePayload(order);
    const content = messageTemplateService.buildOrderConfirmationMessage(order);

    logger.info(`[MetaWhatsAppProvider] Sending order confirmation template to ${order.customerPhone}`, {
      orderNumber: order.shopifyOrderNumber,
      template: this.templateName,
    });

    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.accessToken}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        const errorMsg = data?.error?.message || `HTTP ${response.status} ${response.statusText}`;
        logger.error(`[MetaWhatsAppProvider] Meta API error sending template: ${errorMsg}`, {
          code: data?.error?.code,
          type: data?.error?.type,
        });
        throw new Error(`Meta WhatsApp API error: ${errorMsg}`);
      }

      const wamid = data?.messages?.[0]?.id || `wamid_${Date.now()}`;

      logger.info(`[MetaWhatsAppProvider] Successfully dispatched template message (ID: ${wamid})`);

      return {
        success: true,
        messageId: wamid,
        channel: 'WHATSAPP',
        content,
        timestamp: new Date(),
      };
    } catch (error: any) {
      logger.error(`[MetaWhatsAppProvider] Network or API exception sending WhatsApp confirmation: ${error.message}`);
      throw error;
    }
  }

  /**
   * Sends a general outbound text message to a phone number.
   */
  async sendMessage(phone: string, message: string): Promise<SendMessageResult> {
    if (!this.accessToken || !this.phoneNumberId) {
      throw new Error(
        'Meta WhatsApp credentials unconfigured. Set META_WHATSAPP_ACCESS_TOKEN and META_PHONE_NUMBER_ID.'
      );
    }

    const cleanPhone = phone.replace(/[^0-9]/g, '');
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: cleanPhone,
      type: 'text',
      text: { body: message },
    };

    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.accessToken}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        const errorMsg = data?.error?.message || `HTTP ${response.status} ${response.statusText}`;
        logger.error(`[MetaWhatsAppProvider] Meta API error sending text message: ${errorMsg}`);
        throw new Error(`Meta WhatsApp API error: ${errorMsg}`);
      }

      const wamid = data?.messages?.[0]?.id || `wamid_${Date.now()}`;

      return {
        success: true,
        messageId: wamid,
        channel: 'WHATSAPP',
        content: message,
        timestamp: new Date(),
      };
    } catch (error: any) {
      logger.error(`[MetaWhatsAppProvider] Failed to send text message: ${error.message}`);
      throw error;
    }
  }

  /**
   * Sends the automated response when customer confirms the order.
   */
  async sendConfirmationReply(order: WhatsAppOrderPayload): Promise<SendMessageResult> {
    const content = messageTemplateService.buildConfirmationReplyMessage(order);
    return this.sendMessage(order.customerPhone, content);
  }

  /**
   * Sends the automated response when customer cancels the order.
   */
  async sendCancellationReply(order: WhatsAppOrderPayload): Promise<SendMessageResult> {
    const content = messageTemplateService.buildCancellationReplyMessage(order);
    return this.sendMessage(order.customerPhone, content);
  }

  /**
   * Sends the standard Meta pre-approved 'hello_world' test template.
   */
  async sendHelloWorldTemplate(phone: string): Promise<SendMessageResult> {
    if (!this.accessToken || !this.phoneNumberId) {
      throw new Error(
        'Meta WhatsApp credentials unconfigured. Set META_WHATSAPP_ACCESS_TOKEN and META_PHONE_NUMBER_ID.'
      );
    }

    const cleanPhone = phone.replace(/[^0-9]/g, '');
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: cleanPhone,
      type: 'template',
      template: {
        name: 'hello_world',
        language: { code: 'en_US' },
      },
    };

    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.accessToken}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        const errorMsg = data?.error?.message || `HTTP ${response.status} ${response.statusText}`;
        logger.error(`[MetaWhatsAppProvider] Meta API error sending hello_world template: ${errorMsg}`);
        throw new Error(`Meta WhatsApp API error: ${errorMsg}`);
      }

      const wamid = data?.messages?.[0]?.id || `wamid_${Date.now()}`;

      return {
        success: true,
        messageId: wamid,
        channel: 'WHATSAPP',
        content: 'Hello World test template message',
        timestamp: new Date(),
      };
    } catch (error: any) {
      logger.error(`[MetaWhatsAppProvider] Failed to send hello_world template: ${error.message}`);
      throw error;
    }
  }
}

let latestInboundPhone: string | null = null;

export function setLatestInboundPhone(phone: string): void {
  if (phone && phone.trim()) {
    latestInboundPhone = phone.trim();
  }
}

export function getLatestInboundPhone(): string | null {
  return latestInboundPhone;
}

export const metaWhatsAppProvider = new MetaWhatsAppProvider();
