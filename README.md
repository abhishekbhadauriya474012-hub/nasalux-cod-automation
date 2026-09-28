# 📦 Nasalux COD Order Confirmation Automation

> **Production-ready Cash on Delivery (COD) order confirmation system for Shopify with a built-in Mock WhatsApp Simulator.**

---

## 🌟 Table of Contents
1. [Overview](#-overview)
2. [Prerequisites](#-prerequisites)
3. [Quick Start (Zero Configuration Demo)](#-quick-start-zero-configuration-demo)
4. [Environment Variables Explained](#-environment-variables-explained)
5. [Database Setup & Migrations](#-database-setup--migrations)
6. [Running the Application](#-running-the-application)
7. [How to Test the End-to-End Workflow](#-how-to-test-the-end-to-end-workflow)
8. [Shopify Integration Guide](#-shopify-integration-guide)
9. [Automated Testing](#-automated-testing)
10. [Future Meta WhatsApp Integration Roadmap](#-future-meta-whatsapp-integration-roadmap)

---

## 🚀 Overview

Nasalux COD Automation solves the high Return-to-Origin (RTO) rate for ecommerce COD orders by sending an instant WhatsApp confirmation request to the customer.

```
Shopify COD Order (or Test Order)
        ↓
Backend captures order & detects COD
        ↓
Outbound WhatsApp Template generated
        ↓
Customer views message in Mock WhatsApp Simulator
        ↓
Customer clicks [ CONFIRM ORDER ] or [ CANCEL ORDER ]
        ↓
Backend processes confirmation & prevents duplicate states
        ↓
Shopify Order tagged with "COD-CONFIRMED" or "COD-CANCELLED"
        ↓
Admin Dashboard & Audit Event Log updated in real time
```

> **Note on Meta WhatsApp Integration:**
> In this Phase 1 foundation, **Meta WhatsApp Cloud API is intentionally NOT required**. The system includes a full-featured **Mock WhatsApp Simulator** (`/mock-whatsapp`) that runs locally with zero external API dependencies.

---

## 📋 Prerequisites

Make sure you have the following installed on your machine:
- **Node.js**: v18+ or v20+ (Node v24 LTS recommended)
- **NPM**: v9+ or v10+

---

## ⚡ Quick Start (Zero Configuration Demo)

You can run and test the complete system locally in under 60 seconds!

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Initialize Database & Seed Demo Data
```bash
npm run db:push
npm run db:seed
```

### Step 3: Start the Backend and Frontend
In terminal 1 (or root):
```bash
npm run dev
```

Or run them individually:
```bash
# Start Backend API (runs at http://localhost:3000)
npm run dev:api

# Start Frontend Dashboard & Simulator (runs at http://localhost:5173)
npm run dev:web
```

### Step 4: Open in Your Browser
- **Admin Dashboard**: [http://localhost:5173](http://localhost:5173)
- **Mock WhatsApp Simulator**: [http://localhost:5173/mock-whatsapp](http://localhost:5173/mock-whatsapp)
- **Test Order Creator**: [http://localhost:5173/test-orders](http://localhost:5173/test-orders)
- **Event Audit Log**: [http://localhost:5173/admin/events](http://localhost:5173/admin/events)
- **Settings**: [http://localhost:5173/admin/settings](http://localhost:5173/admin/settings)
- **Backend Health Check**: [http://localhost:3000/health](http://localhost:3000/health)

---

## ⚙️ Environment Variables Explained

The repository includes `.env.example` at the root and in `apps/api/.env`.

| Variable | Default Value | Description |
|---|---|---|
| `NODE_ENV` | `development` | Application environment mode. |
| `PORT` | `3000` | Port for the Express backend server. |
| `DATABASE_URL` | `file:./dev.db` | Database connection string (SQLite for local demo, or PostgreSQL for production). |
| `DEMO_MODE` | `true` | When `true`, allows testing without live Shopify or Meta credentials. |
| `SHOPIFY_STORE_DOMAIN` | `nasalux-demo.myshopify.com` | Your Shopify store domain (`yourstore.myshopify.com`). |
| `SHOPIFY_ADMIN_ACCESS_TOKEN` | `""` | Shopify Custom App Admin API Access Token (`shpat_...`). |
| `SHOPIFY_API_VERSION` | `2026-07` | Shopify Admin GraphQL API version. |
| `SHOPIFY_WEBHOOK_SECRET` | `""` | Shopify Webhook signing secret for HMAC-SHA256 verification. |
| `COD_PAYMENT_METHODS` | `Cash on Delivery,COD,...` | Comma-separated list of payment gateway strings to treat as COD. |
| `COD_SOURCE_NAMES` | `EasySell COD Form,web,...` | Comma-separated source names to treat as COD. |
| `RESEND_COOLDOWN_MINUTES`| `30` | Minimum minutes to wait before allowing another confirmation resend. |
| `AUTO_CANCEL_SHOPIFY_ORDER`| `false` | If `false`, customer cancellation only tags `COD-CANCELLED` without cancelling the Shopify order. |

---

## 🗄️ Database Setup & Migrations

### Local Zero-Config Demo (SQLite)
By default, the application is configured to run on SQLite (`DATABASE_URL="file:./dev.db"`). No database server installation is needed.

To sync the schema and seed demo orders:
```bash
npm run db:push
npm run db:seed
```

### Production Setup (PostgreSQL)
To use PostgreSQL in production or staging:
1. Update `DATABASE_URL` in `.env`:
   ```env
   DATABASE_URL="postgresql://postgres:yourpassword@localhost:5432/nasalux_cod?schema=public"
   ```
2. In `apps/api/prisma/schema.prisma`, change datasource provider:
   ```prisma
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
   }
   ```
   *(Or use the pre-made PostgreSQL schema at `apps/api/prisma/schema.postgresql.prisma`)*
3. Run migrations:
   ```bash
   npx prisma migrate dev --name init
   ```

---

## 🧪 How to Test the End-to-End Workflow

### Scenario A: Testing the CONFIRM ORDER Flow

1. Open **[http://localhost:5173/test-orders](http://localhost:5173/test-orders)**.
2. Fill out the order form (or click the preset button **"📦 Kaphmingliana (COD ₹2,598)"**):
   - **Customer Name**: `Kaphmingliana Hmingtea`
   - **Phone**: `+916261234567`
   - **Order #**: `1001`
   - **Amount**: `2598`
   - **Payment Method**: `Cash on Delivery`
   - **COD Toggle**: `YES`
3. Click **CREATE TEST ORDER**.
4. The system creates the order in `PENDING` status and displays a green confirmation card.
5. Click **OPEN MOCK WHATSAPP**.
6. In the simulated WhatsApp chat, you will see the incoming message:
   ```
   Hi Kaphmingliana 👋

   Aapka Nasalux order receive ho gaya hai.

   📦 Order: #1001
   💰 Amount: ₹2,598
   💳 Payment: Cash on Delivery

   Please confirm your order below.

   [ CONFIRM ORDER ]
   [ CANCEL ORDER ]

   Thank you!
   Nasalux
   ```
7. Click the **[ ✓ CONFIRM ORDER ]** button.
8. **Watch the live backend processing:**
   - The simulator displays the customer reply: `"CONFIRM ORDER"`.
   - The backend transitions status from `PENDING` → `CONFIRMED`.
   - The backend attaches the Shopify tag: `COD-CONFIRMED`.
   - The backend generates the automated WhatsApp response:
     ```
     Thank you! Your Nasalux order has been confirmed successfully. ✅

     We will process your order for dispatch.

     Nasalux
     ```
9. Open the **[Dashboard](http://localhost:5173/admin)** to see the order updated to **CONFIRMED**.
10. Open the **[Event Log](http://localhost:5173/admin/events)** to see `CONFIRM_CLICKED` and `SHOPIFY_TAG_ADDED` audit logs.

---

### Scenario B: Testing the CANCEL ORDER Flow

1. Go to **[http://localhost:5173/test-orders](http://localhost:5173/test-orders)**.
2. Click the preset **"📦 Priya Patel (COD ₹3,499)"** and click **CREATE TEST ORDER**.
3. Click **OPEN MOCK WHATSAPP**.
4. In the simulated conversation, click **[ ✕ CANCEL ORDER ]**.
5. **The backend processes the cancellation:**
   - Order status transitions from `PENDING` → `CANCELLED`.
   - The backend attaches the Shopify tag: `COD-CANCELLED`.
   - The backend sends the automated reply:
     ```
     Your Nasalux order cancellation request has been received.

     If this was a mistake, please contact us.

     Nasalux
     ```

---

### Scenario C: Idempotency & Invalid State Protection

1. **Duplicate Button Clicks:** If the customer clicks **CONFIRM ORDER** multiple times, the backend detects the order is already confirmed and responds gracefully without duplicating database records or events.
2. **Conflicting Transitions:** If an order is already `CONFIRMED`, attempting to cancel it returns:
   `"Invalid state transition: Cannot cancel an order that has already been confirmed."`

---

## 🛍️ Shopify Integration Guide

When you are ready to connect a live Shopify store:

### 1. Create a Shopify Custom App
1. Go to your Shopify Admin: `Settings` → `Apps and sales channels` → `Develop apps`.
2. Click **Create an app** (Name: `Nasalux COD Automation`).
3. Under **Admin API scopes**, enable:
   - `read_orders`
   - `write_orders`
4. Click **Install app** and copy your **Admin API Access Token** (`shpat_...`).

### 2. Set Up the Webhook in Shopify
1. In Shopify Admin: `Settings` → `Notifications` → `Webhooks` (or within your custom app).
2. Click **Create webhook**:
   - **Event**: `Order creation` (`orders/create`)
   - **Format**: `JSON`
   - **URL**: `https://your-public-api-domain.com/webhooks/shopify/orders-create`
   - **Webhook API version**: `2026-07`
3. Copy the **Webhook signing secret**.

### 3. Update `.env`
```env
DEMO_MODE=false
SHOPIFY_STORE_DOMAIN=nasalux.myshopify.com
SHOPIFY_CLIENT_ID=your_client_id_here
SHOPIFY_CLIENT_SECRET=your_client_secret_here
SHOPIFY_API_VERSION=2026-07
SHOPIFY_WEBHOOK_SECRET=your_shopify_webhook_secret_here
```

---

## 🧪 Automated Testing

Run the Vitest automated test suite:

```bash
npm run test
```

The test suite validates:
- Phone number normalization (E.164 & India 10-digit formats)
- Configurable COD detection (EasySell COD Form, payment gateways, tags)
- Order creation & database persistence
- Webhook idempotency (duplicate prevention)
- Confirm flow (`PENDING` → `CONFIRMED` + `COD-CONFIRMED` tag)
- Cancel flow (`PENDING` → `CANCELLED` + `COD-CANCELLED` tag)
- Invalid state transition blocking
- Resend cooldown enforcement (30-minute cooldown + force override)
- Shopify webhook HMAC-SHA256 verification
- Message template compliance (no medical claims)

---

## 🔮 Future Meta WhatsApp Integration Roadmap

When you are ready to switch from the Mock Simulator to the live Meta WhatsApp Cloud API:

1. Read the comprehensive roadmap in **[docs/FUTURE-META-INTEGRATION.md](file:///d:/Ai%20WB%20automation/docs/FUTURE-META-INTEGRATION.md)**.
2. Obtain your Meta credentials:
   - `META_WHATSAPP_ACCESS_TOKEN`
   - `META_PHONE_NUMBER_ID`
   - `META_WABA_ID`
   - `META_VERIFY_TOKEN`
3. Implement `MetaWhatsAppProvider` conforming to the existing `WhatsAppProvider` interface.
4. Replace `MockWhatsAppProvider` in `apps/api/src/providers/whatsapp/index.ts`.

---

## 📄 License

ISC © Nasalux Engineering
