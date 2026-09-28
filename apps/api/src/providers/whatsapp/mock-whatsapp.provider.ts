import {
  WhatsAppProvider,
  WhatsAppOrderPayload,
  SendMessageResult,
} from './whatsapp.provider.interface.js';
import { messageTemplateService } from '../../services/message-template.service.js';
import { logger } from '../../utils/logger.js';

export class MockWhatsAppProvider implements WhatsAppProvider {
  private generateMockMessageId(): string {
    const timestamp = Date.now();
    const randomSuffix = Math.floor(100000 + Math.random() * 900000);
    return `mock_${timestamp}_${randomSuffix}`;
  }

  async sendOrderConfirmation(order: WhatsAppOrderPayload): Promise<SendMessageResult> {
    const messageId = this.generateMockMessageId();
    const content = messageTemplateService.buildOrderConfirmationMessage(order);

    logger.info(`[MockWhatsAppProvider] Simulated Order Confirmation sent to ${order.customerPhone}`, {
      messageId,
      orderNumber: order.shopifyOrderNumber,
    });

    return {
      success: true,
      messageId,
      channel: 'MOCK_WHATSAPP',
      content,
      timestamp: new Date(),
    };
  }

  async sendMessage(phone: string, message: string): Promise<SendMessageResult> {
    const messageId = this.generateMockMessageId();

    logger.info(`[MockWhatsAppProvider] Simulated message sent to ${phone}`, {
      messageId,
    });

    return {
      success: true,
      messageId,
      channel: 'MOCK_WHATSAPP',
      content: message,
      timestamp: new Date(),
    };
  }

  async sendConfirmationReply(order: WhatsAppOrderPayload): Promise<SendMessageResult> {
    const messageId = this.generateMockMessageId();
    const content = messageTemplateService.buildConfirmationReplyMessage(order);

    logger.info(`[MockWhatsAppProvider] Simulated Confirmation Reply sent to ${order.customerPhone}`, {
      messageId,
      orderNumber: order.shopifyOrderNumber,
    });

    return {
      success: true,
      messageId,
      channel: 'MOCK_WHATSAPP',
      content,
      timestamp: new Date(),
    };
  }

  async sendCancellationReply(order: WhatsAppOrderPayload): Promise<SendMessageResult> {
    const messageId = this.generateMockMessageId();
    const content = messageTemplateService.buildCancellationReplyMessage(order);

    logger.info(`[MockWhatsAppProvider] Simulated Cancellation Reply sent to ${order.customerPhone}`, {
      messageId,
      orderNumber: order.shopifyOrderNumber,
    });

    return {
      success: true,
      messageId,
      channel: 'MOCK_WHATSAPP',
      content,
      timestamp: new Date(),
    };
  }
}

export const mockWhatsAppProvider = new MockWhatsAppProvider();
