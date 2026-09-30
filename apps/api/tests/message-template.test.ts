import { describe, it, expect } from 'vitest';
import { messageTemplateService } from '../src/services/message-template.service.js';

describe('Message Template Service', () => {
  it('should build formatted order confirmation message with correct placeholders', () => {
    const message = messageTemplateService.buildOrderConfirmationMessage({
      customerName: 'Kaphmingliana Hmingtea',
      shopifyOrderNumber: '1001',
      totalAmount: 2598,
      paymentMethod: 'Cash on Delivery',
    });

    expect(message).toContain('Hi Kaphmingliana 👋');
    expect(message).toContain('Aapka Nasalux order receive ho gaya hai.');
    expect(message).toContain('📦 Order: #1001');
    expect(message).toContain('💰 Amount: ₹2,598');
    expect(message).toContain('💳 Payment: Cash on Delivery');
    expect(message).toContain('[ CONFIRM ORDER ]');
    expect(message).toContain('[ CANCEL ORDER ]');
    expect(message).toContain('Nasalux');
  });

  it('should not contain any forbidden medical claims', () => {
    const confirmation = messageTemplateService.buildOrderConfirmationMessage({
      customerName: 'Test',
      shopifyOrderNumber: '1001',
      totalAmount: 1000,
    });
    const reply = messageTemplateService.buildConfirmationReplyMessage();
    const cancelReply = messageTemplateService.buildCancellationReplyMessage();

    const allContent = `${confirmation} ${reply} ${cancelReply}`.toLowerCase();

    expect(allContent).not.toContain('cures sinusitis');
    expect(allContent).not.toContain('guaranteed relief');
    expect(allContent).not.toContain('100% cure');
    expect(allContent).not.toContain('doctor recommended');
    expect(allContent).not.toContain('permanent cure');
  });

  it('should build polite confirmation reply message', () => {
    const reply = messageTemplateService.buildConfirmationReplyMessage({
      customerName: 'Abhishek Bhadauriya',
      shopifyOrderNumber: '1001',
      totalAmount: 2499,
      quantity: 1,
      paymentMethod: 'Cash on Delivery',
    });
    expect(reply).toContain('✅ Order Confirmed!');
    expect(reply).toContain('Hi Abhishek, your Nasalux™ order has been successfully confirmed over a call.');
    expect(reply).toContain('📦 Quantity: 1');
    expect(reply).toContain('💰 Amount: ₹2,499');
    expect(reply).toContain('💳 Payment: Cash on Delivery');
    expect(reply).toContain('Thank you for confirming your order with us!');
    expect(reply).toContain('Nasalux™');
  });

  it('should build clear cancellation reply message', () => {
    const reply = messageTemplateService.buildCancellationReplyMessage();
    expect(reply).toContain('Your Nasalux order cancellation request has been received.');
    expect(reply).toContain('If this was a mistake, please contact us.');
    expect(reply).toContain('Nasalux');
  });
});
