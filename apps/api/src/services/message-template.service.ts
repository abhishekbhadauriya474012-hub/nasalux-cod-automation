export interface OrderTemplateData {
  customerName: string;
  shopifyOrderNumber: string;
  totalAmount: number | string;
  currency?: string;
  paymentMethod?: string;
  quantity?: number | string;
}

export class MessageTemplateService {
  /**
   * Builds the initial outbound WhatsApp order confirmation template message.
   * Keeps tone strictly ecommerce-focused without medical claims.
   */
  buildOrderConfirmationMessage(order: OrderTemplateData): string {
    const formattedAmount =
      typeof order.totalAmount === 'number'
        ? order.totalAmount.toLocaleString('en-IN')
        : order.totalAmount;

    // Extract first name for friendly salutation
    const firstName = order.customerName.trim().split(' ')[0] || 'Customer';

    return `Hi ${firstName} 👋

Aapka Nasalux order receive ho gaya hai.

📦 Order: #${order.shopifyOrderNumber}
💰 Amount: ₹${formattedAmount}
💳 Payment: Cash on Delivery

Please confirm your order below.

[ CONFIRM ORDER ]

[ CANCEL ORDER ]

Thank you!
Nasalux`;
  }

  /**
   * Builds the automated reply message sent after the customer clicks CONFIRM ORDER.
   */
  buildConfirmationReplyMessage(order?: Partial<OrderTemplateData>): string {
    const firstName = order?.customerName ? order.customerName.trim().split(' ')[0] : 'Customer';
    const quantity = order?.quantity ?? 1;
    const amountStr = typeof order?.totalAmount === 'number'
      ? order.totalAmount.toLocaleString('en-IN')
      : order?.totalAmount || '0';
    const payment = order?.paymentMethod || 'Cash on Delivery';

    return `✅ Order Confirmed!

Hi ${firstName}, your Nasalux™ order has been successfully confirmed over a call. 📞

📦 Quantity: ${quantity}
💰 Amount: ₹${amountStr}
💳 Payment: ${payment}

Thank you for confirming your order with us! Your order will now be processed for dispatch. 🚚

Thank you for choosing Nasalux™ — Breathe Better. Live Brighter. 💙`;
  }

  /**
   * Builds the automated reply message sent after the customer clicks CANCEL ORDER.
   */
  buildCancellationReplyMessage(order?: Partial<OrderTemplateData>): string {
    return `Your Nasalux order cancellation request has been received.

If this was a mistake, please contact us.

Nasalux`;
  }

  /**
   * Message returned when customer attempts to click after already being in a final state.
   */
  buildAlreadyConfirmedMessage(): string {
    return `This Nasalux order has already been confirmed. ✅`;
  }

  buildAlreadyCancelledMessage(): string {
    return `This Nasalux order has already been cancelled.`;
  }
}

export const messageTemplateService = new MessageTemplateService();
