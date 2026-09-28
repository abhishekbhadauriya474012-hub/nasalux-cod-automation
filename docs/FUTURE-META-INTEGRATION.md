# Meta WhatsApp Business Cloud API Integration Reference

This document outlines the architecture, configuration, and verification details for the **Meta WhatsApp Business Cloud API** integration (`MetaWhatsAppProvider`).

---

## 1. Architectural Overview

The application features a provider abstraction that supports dual-mode operation:

```
                  ┌──────────────────────┐
                  │   WhatsAppProvider   │ (Interface)
                  └──────────┬───────────┘
                             │
            ┌────────────────┴────────────────┐
            ▼                                 ▼
┌───────────────────────┐         ┌───────────────────────┐
│ MockWhatsAppProvider  │         │ MetaWhatsAppProvider  │
│ (Demo & Local Default)│         │(Meta Cloud API Active)│
└───────────────────────┘         └───────────────────────┘
```

The provider factory (`getWhatsAppProvider()`) dynamically routes traffic:
1. When `DEMO_MODE=true` or `WHATSAPP_PROVIDER=mock`: `MockWhatsAppProvider` is used for in-app UI simulation.
2. When `WHATSAPP_PROVIDER=meta` and credentials are configured: `MetaWhatsAppProvider` connects directly to Meta Graph API `v21.0`.

---

## 2. Environment Variables Configuration

To activate live Meta WhatsApp Cloud API messaging on Render or in production, configure the following variables:

```env
# Provider Selection
WHATSAPP_PROVIDER=meta

# Meta WhatsApp Business Cloud API Credentials
META_WHATSAPP_ACCESS_TOKEN=EAAB...your_system_user_access_token_here...
META_PHONE_NUMBER_ID=109876543210987
META_WABA_ID=987654321098765
META_VERIFY_TOKEN=your_custom_webhook_verify_token_here
META_APP_SECRET=your_meta_app_secret_here
META_GRAPH_API_VERSION=v21.0
META_TEMPLATE_NAME=nasalux_cod_order_confirm
```

---

## 3. Endpoints & Webhooks

### 3.1 Webhook Verification Handshake
- **URL**: `https://<your-render-app>.onrender.com/webhooks/meta/whatsapp`
- **Method**: `GET`
- **Meta Verification**: Handled with `hub.mode === 'subscribe'` and `hub.verify_token === META_VERIFY_TOKEN`, returning `hub.challenge`.

### 3.2 Inbound Message & Interactive Button Receiver
- **URL**: `https://<your-render-app>.onrender.com/webhooks/meta/whatsapp`
- **Method**: `POST`
- **Signature Verification**: Validated with `X-Hub-Signature-256` HMAC SHA-256 using `META_APP_SECRET` and constant-time buffer comparison (`crypto.timingSafeEqual`).
- **Events Supported**:
  - Quick Reply button taps (`message.type === 'button'`) with payloads `CONFIRM_<orderId>` and `CANCEL_<orderId>`.
  - Interactive button taps (`message.type === 'interactive'`) with `button_reply.id`.
  - Fallback text messages (`message.type === 'text'`) routed to customer's active pending order.
  - Delivery status updates (`statuses`) acknowledged with HTTP 200.
  - Event deduplication using Meta message ID (`wamid`).

---

## 4. Meta Approved Template Setup

When setting up your message template on the Meta WhatsApp Business Platform:

- **Template Name**: `nasalux_cod_order_confirm`
- **Category**: `UTILITY`
- **Language**: `en`
- **Body Text**:
  ```text
  Hello {{1}},

  Thank you for shopping with Nasalux! We received your Cash on Delivery (COD) order {{2}} for total {{3}} ({{4}}).

  Please tap below to confirm or cancel your order:
  ```
- **Buttons**:
  - Button 1: Quick Reply — `Confirm Order` (Payload: `CONFIRM_{{order_id}}`)
  - Button 2: Quick Reply — `Cancel Order` (Payload: `CANCEL_{{order_id}}`)

---

## 5. Security & Safety

- **No Secrets in Git**: No credentials, tokens, or app secrets are stored in repository source code or default configuration.
- **Constant-Time Comparison**: Webhook signatures are checked using `crypto.timingSafeEqual` to prevent timing attacks.
- **Idempotency**: All webhook events and state transitions are deduplicated and guarded against invalid state transitions.
- **Fail-Safe Fallback**: If credentials are missing in development, system falls back to `MockWhatsAppProvider` with descriptive warning logs.
