# Nasalux COD Confirmation Automation — Production Deployment Guide

This guide details the steps to deploy the **Nasalux COD Order Confirmation Automation** backend and frontend to production infrastructure reliably and securely.

---

## 1. System Architecture

```mermaid
flowchart LR
    Shopify["Shopify Store / Checkout"] -->|"HTTPS POST (ORDERS_CREATE)"| WebhookRouter["API: /webhooks/shopify/orders-create"]
    WebhookRouter -->|"HMAC SHA256 Verification"| HMACMiddleware["Shopify HMAC Middleware"]
    HMACMiddleware -->|"Parse & Detect COD"| OrderService["Order Service"]
    OrderService -->|"Persist Order & Audit Events"| PostgresDB[("PostgreSQL Database")]
    OrderService -->|"Trigger Template Message"| WhatsAppProvider["Mock / WhatsApp Provider"]
    Dashboard["React Admin Dashboard (Web)"] -->|"REST API (/api/orders)"| OrderService
    OrderService -->|"GraphQL Tag Mutations (2026-07)"| ShopifyAdminAPI["Shopify Admin API"]
```

---

## 2. Environment Variables

All sensitive values must be provided via environment variables or cloud secret managers. **Never commit `.env` files to git.**

### Required Production Variables

| Variable | Description | Example / Format |
| :--- | :--- | :--- |
| `NODE_ENV` | Application environment | `production` |
| `PORT` | Server listening port | `3000` (or platform default) |
| `DEMO_MODE` | Disable demo mode bypass in production | `false` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@host:5432/dbname?sslmode=require` |
| `CORS_ORIGIN` | Allowed dashboard domain(s) | `https://admin.nasalux.in,https://nasalux.in` |
| `SHOPIFY_STORE_DOMAIN` | Target Shopify store domain | `nasalux-official.myshopify.com` |
| `SHOPIFY_CLIENT_ID` | Shopify App Client ID | `shpat_xxxxxxxxxxxxxxxx` |
| `SHOPIFY_CLIENT_SECRET`| Shopify App Client Secret | `shpss_xxxxxxxxxxxxxxxx` |
| `SHOPIFY_WEBHOOK_SECRET`| Shopify Webhook Signing Key / Client Secret | Provided in Shopify Partner Dashboard |
| `SHOPIFY_API_VERSION` | Shopify Admin API version | `2026-07` |

### Optional / Tuning Variables

| Variable | Description | Default |
| :--- | :--- | :--- |
| `RESEND_COOLDOWN_MINUTES` | Cooldown before resending confirmation message | `30` |
| `AUTO_CANCEL_SHOPIFY_ORDER` | Automatically cancel unpaid/declined orders on Shopify | `false` |
| `COD_PAYMENT_METHODS` | Comma-separated list of recognized COD gateway names | `Cash on Delivery,COD,Cash on Delivery (COD),cash_on_delivery` |
| `COD_SOURCE_NAMES` | Recognized order source names | `EasySell COD Form,web,shopify_draft_order` |

---

## 3. Production Database Setup (PostgreSQL)

The production schema is defined in [`apps/api/prisma/schema.postgresql.prisma`](file:///d:/Ai%20WB%20automation/apps/api/prisma/schema.postgresql.prisma).

### Migration Commands

1. **Generate Prisma Client for PostgreSQL:**
   ```bash
   npm run db:generate:pg
   # or
   npx prisma generate --schema=apps/api/prisma/schema.postgresql.prisma
   ```

2. **Deploy Migrations to Production Database:**
   ```bash
   npm run db:migrate:pg
   # or
   npx prisma migrate deploy --schema=apps/api/prisma/schema.postgresql.prisma
   ```

3. **Direct Push (Initial setup or staging environments):**
   ```bash
   npm run db:push:pg
   # or
   npx prisma db push --schema=apps/api/prisma/schema.postgresql.prisma
   ```

---

## 4. Build & Run Commands

### Standard Node.js / VPS Deployment

```bash
# 1. Install production dependencies
npm ci

# 2. Build both Backend API and Frontend Web dashboard
npm run build:api
npm run build:web

# 3. Run database migrations
npm run db:migrate:pg

# 4. Start production backend server
npm run start:api
```

### Docker / Container Deployment

Build and run using the multi-stage [`Dockerfile`](file:///d:/Ai%20WB%20automation/Dockerfile):

```bash
# Build the production image
docker build -t nasalux-cod-api:latest .

# Run container with environment variables
docker run -d \
  --name nasalux-cod-api \
  -p 3000:3000 \
  --env-file .env.production \
  nasalux-cod-api:latest
```

Using Docker Compose:
```bash
docker compose up -d --build
```

---

## 5. Platform Deployment Guides

### Option A: Render / Railway / Fly.io (PaaS)

1. **Create PostgreSQL Service:**
   - Create a managed PostgreSQL database instance.
   - Copy the internal connection URL and set it as `DATABASE_URL`.
2. **Create Web Service:**
   - **Build Command:** `npm ci && npm run build:api && npm run db:migrate:pg`
   - **Start Command:** `npm run start:api`
   - **Health Check Path:** `/health`
   - **Environment Variables:** Set all variables from Section 2.

### Option B: AWS ECS / Google Cloud Run / Kubernetes

1. Build container image using the root [`Dockerfile`](file:///d:/Ai%20WB%20automation/Dockerfile).
2. Set container health probes:
   - **Liveness Probe:** `GET /health` (Port 3000, 200 OK)
   - **Readiness Probe:** `GET /ready` (Port 3000, 200 OK — checks DB connection)
3. Inject secrets via AWS Secrets Manager / GCP Secret Manager / Kubernetes Secrets.

---

## 6. Frontend Web Dashboard Deployment

The frontend (`apps/web`) is a React + Vite Single Page Application (SPA).

1. Set the production API base URL:
   ```bash
   VITE_API_BASE_URL=https://api.yourdomain.com
   ```
2. Build static bundle:
   ```bash
   npm run build:web
   ```
3. Deploy the `apps/web/dist` folder to your CDN / hosting provider (Cloudflare Pages, Vercel, Netlify, AWS S3 + CloudFront).

---

## 7. Health, Readiness & Monitoring Endpoints

| Endpoint | Method | Expected Status | Purpose |
| :--- | :--- | :--- | :--- |
| `/` | `GET` | `200 OK` | Service metadata & registered API routes map |
| `/health` | `GET` | `200 OK` | Liveness check (verifies process is responsive) |
| `/ready` | `GET` | `200 OK` / `503 Unavailable` | Readiness probe (verifies database connectivity) |
| `/api/settings` | `GET` | `200 OK` | Masked runtime configuration status (safe for dashboards) |

---

## 8. Shopify Webhook Production Setup

When you are ready to configure the production webhook:

1. **Target URL:** `https://<YOUR_PRODUCTION_DOMAIN>/webhooks/shopify/orders-create`
2. **Topic:** `ORDERS_CREATE`
3. **Event Format:** `JSON`
4. **API Version:** `2026-07`
5. **HMAC Signature Header:** Shopify sends `X-Shopify-Hmac-SHA256`. The backend validates this against `SHOPIFY_WEBHOOK_SECRET`.

---

## 9. Graceful Shutdown & Reliability

The backend implements graceful shutdown on `SIGTERM` and `SIGINT`:
- Stops accepting new HTTP connections.
- Allows existing in-flight webhook and order processing requests to finish.
- Disconnects cleanly from Prisma / PostgreSQL to prevent orphan connections.
- Exits cleanly within a 10-second timeout window.

---

## 10. Production Verification Checklist

- [ ] `DATABASE_URL` points to a high-availability PostgreSQL instance.
- [ ] `DEMO_MODE=false` is set in production.
- [ ] `CORS_ORIGIN` is restricted to trusted frontend domains.
- [ ] `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`, and `SHOPIFY_WEBHOOK_SECRET` are configured.
- [ ] `GET /health` returns HTTP 200 `{ status: "ok" }`.
- [ ] `GET /ready` returns HTTP 200 `{ status: "ready", database: "connected" }`.
- [ ] All 48 automated tests pass (`npm run test`).
- [ ] Webhook endpoint is protected with SSL/TLS (HTTPS).
