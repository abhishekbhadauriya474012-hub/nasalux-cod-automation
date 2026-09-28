# Future Meta WhatsApp Cloud API Integration Plan

This document outlines the exact architectural roadmap to transition from the **Mock WhatsApp Simulator** (`MockWhatsAppProvider`) to the live **Meta WhatsApp Business Cloud API** (`MetaWhatsAppProvider`).

---

## 1. Architectural Overview

The application was purposefully designed with a clean provider abstraction:

```
                  ┌──────────────────────┐
                  │   WhatsAppProvider   │ (Interface)
                  └──────────┬───────────┘
                             │
            ┌────────────────┴────────────────┐
            ▼                                 ▼
┌───────────────────────┐         ┌───────────────────────┐
│ MockWhatsAppProvider  │         │ MetaWhatsAppProvider  │
│  (Phase 1 - Active)   │         │ (Phase 2 - Ready)     │
└───────────────────────┘         └───────────────────────┘
```

Because the entire order confirmation and cancellation logic communicates solely through `WhatsAppProvider`, replacing the mock layer requires **zero changes** to the database models, order services, idempotency rules, or Shopify tagging logic.

---

## 2. Required Meta Developer App Credentials

When ready to connect Meta, configure these environment variables in `.env`:

```env
# Meta WhatsApp Cloud API Configuration
META_WHATSAPP_ACCESS_TOKEN=EAAG...your_permanent_system_user_token...
META_PHONE_NUMBER_ID=109876543210987
META_WABA_ID=987654321098765
META_VERIFY_TOKEN=nasalux_secure_meta_webhook_verify_token_2026
META_GRAPH_API_VERSION=v21.0
```

---

## 3. Implementation of `MetaWhatsAppProvider`

Create `apps/api/src/providers/whatsapp/meta-whatsapp.provider.ts`:

```typescript
import {
  WhatsAppProvider,
  WhatsAppOrderPayload,
  SendMessageResult,
} from './whatsapp.provider.interface.js';
import { logger } from '../../utils/logger.js';

export class MetaWhatsAppProvider implements WhatsAppProvider {
  private get accessToken(): string {
    return process.env.META_WHATSAPP_ACCESS_TOKEN || '';
  }

  private get phoneNumberId(): string {
    return process.env.META_PHONE_NUMBER_ID || '';
  }

  private get apiVersion(): string {
    return process.env.META_GRAPH_API_VERSION || 'v21.0';
  }

  private get endpoint(): string {
    return `https://graph.facebook.com/${this.apiVersion}/${this.phoneNumberId}/messages`;
  }

  async sendOrderConfirmation(order: WhatsAppOrderPayload): Promise<SendMessageResult> {
    const formattedAmount = order.totalAmount.toLocaleString('en-IN');
    const firstName = order.customerName.trim().split(' ')[0] || 'Customer';

    // Meta approved template payload (e.g. 'nasalux_cod_order_confirm')
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: order.customerPhone.replace('+', ''),
      type: 'template',
      template: {
        name: 'nasalux_cod_order_confirm',
        language: { code: 'en' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: firstName },
              { type: 'text', text: order.shopifyOrderNumber },
              { type: 'text', text: `₹${formattedAmount}` },
              { type: 'text', text: 'Cash on Delivery' },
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

    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    const wamid = data?.messages?.[0]?.id || `wamid_${Date.now()}`;

    return {
      success: response.ok,
      messageId: wamid,
      channel: 'WHATSAPP',
      content: `Template nasalux_cod_order_confirm dispatched to ${order.customerPhone}`,
      timestamp: new Date(),
    };
  }

  async sendMessage(phone: string, message: string): Promise<SendMessageResult> {
    const payload = {
      messaging_product: 'whatsapp',
      to: phone.replace('+', ''),
      type: 'text',
      text: { body: message },
    };

    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    return {
      success: response.ok,
      messageId: data?.messages?.[0]?.id || `wamid_${Date.now()}`,
      channel: 'WHATSAPP',
      content: message,
      timestamp: new Date(),
    };
  }

  async sendConfirmationReply(order: WhatsAppOrderPayload): Promise<SendMessageResult> {
    return this.sendMessage(
      order.customerPhone,
      `Thank you! Your Nasalux order #${order.shopifyOrderNumber} has been confirmed successfully. ✅\n\nWe will process your order for dispatch.\n\nNasalux`
    );
  }

  async sendCancellationReply(order: WhatsAppOrderPayload): Promise<SendMessageResult> {
    return this.sendMessage(
      order.customerPhone,
      `Your Nasalux order #${order.shopifyOrderNumber} cancellation request has been received.\n\nIf this was a mistake, please contact us.\n\nNasalux`
    );
  }
}
```

---

## 4. Meta Webhook Receiver Endpoint

When customer taps `CONFIRM ORDER` or `CANCEL ORDER` on real WhatsApp, Meta Cloud API sends a webhook to your backend.

### 4.1 Verification Endpoint (`GET /webhooks/whatsapp`)
Meta sends a GET request during webhook setup to verify the endpoint:
```typescript
router.get('/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.META_VERIFY_TOKEN) {
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});
```

### 4.2 Inbound Message Receiver (`POST /webhooks/whatsapp`)
When customer presses a quick reply button:
```typescript
router.post('/whatsapp', async (req, res) => {
  const body = req.body;
  const message = body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];

  if (message?.type === 'button') {
    const payload = message.button.payload; // e.g. "CONFIRM_<orderId>" or "CANCEL_<orderId>"
    if (payload.startsWith('CONFIRM_')) {
      const orderId = payload.replace('CONFIRM_', '');
      await orderService.confirmOrder(orderId);
    } else if (payload.startsWith('CANCEL_')) {
      const orderId = payload.replace('CANCEL_', '');
      await orderService.cancelOrder(orderId);
    }
  }

  res.sendStatus(200);
});
```

---

## 5. Summary of Transition Checklist

| Step | Action | Status in Phase 1 | Status in Phase 2 |
|---|---|---|---|
| 1 | Create Meta App & WhatsApp Business Account | Skipped | To configure in Meta Developer Portal |
| 2 | Add permanent System User Access Token | Skipped | Add `META_WHATSAPP_ACCESS_TOKEN` in `.env` |
| 3 | Create Message Template on Meta | Mock Template Service | Submit `nasalux_cod_order_confirm` for approval |
| 4 | Switch Provider Factory | Uses `MockWhatsAppProvider` | Return `MetaWhatsAppProvider` in `getWhatsAppProvider()` |
| 5 | Verify Inbound Webhook | UI simulator calls `/api/orders/:id/confirm` | Meta webhook receives button payload |
