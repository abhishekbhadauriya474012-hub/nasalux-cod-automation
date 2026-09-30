export interface SendMessageResult {
  success: boolean;
  messageId: string;
  channel: 'MOCK_WHATSAPP' | 'WHATSAPP';
  content: string;
  timestamp: Date;
}

export interface WhatsAppOrderPayload {
  id: string;
  shopifyOrderId: string;
  shopifyOrderNumber: string;
  customerName: string;
  customerPhone: string;
  totalAmount: number;
  currency?: string;
  paymentMethod?: string;
  quantity?: number | string;
}

export interface WhatsAppProvider {
  /**
   * Sends the initial Order Confirmation WhatsApp template message to the customer.
   */
  sendOrderConfirmation(order: WhatsAppOrderPayload): Promise<SendMessageResult>;

  /**
   * Sends a general outbound text message to a phone number.
   */
  sendMessage(phone: string, message: string): Promise<SendMessageResult>;

  /**
   * Sends the automated response when customer confirms the order.
   */
  sendConfirmationReply(order: WhatsAppOrderPayload): Promise<SendMessageResult>;

  /**
   * Sends the automated response when customer cancels the order.
   */
  sendCancellationReply(order: WhatsAppOrderPayload): Promise<SendMessageResult>;
}
