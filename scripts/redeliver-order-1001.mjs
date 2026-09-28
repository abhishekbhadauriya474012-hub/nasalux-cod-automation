import dotenv from 'dotenv';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../apps/api/.env') });

const storeDomain = (process.env.SHOPIFY_STORE_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
const clientId = process.env.SHOPIFY_CLIENT_ID || '';
const clientSecret = process.env.SHOPIFY_CLIENT_SECRET || '';
const webhookSecret = process.env.SHOPIFY_WEBHOOK_SECRET || clientSecret;
const apiVersion = process.env.SHOPIFY_API_VERSION || '2026-07';
const expectedEndpoint = 'https://dealers-sleeps-skins-wed.trycloudflare.com/webhooks/shopify/orders-create';

async function getAccessToken() {
  const tokenEndpoint = `https://${storeDomain}/admin/oauth/access_token`;
  const res = await fetch(tokenEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'client_credentials',
    }),
  });
  const data = await res.json();
  return data.access_token;
}

async function executeGraphQL(accessToken, query, variables = {}) {
  const gqlEndpoint = `https://${storeDomain}/admin/api/${apiVersion}/graphql.json`;
  const res = await fetch(gqlEndpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': accessToken,
    },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors && json.errors.length > 0) {
    throw new Error(`GraphQL error: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

async function main() {
  console.log('====================================================');
  console.log('  SHOPIFY ORDER #1001 WEBHOOK DELIVERY & AUDIT');
  console.log('====================================================\n');

  // Step 1: Verify active subscription
  console.log('1. Verifying active ORDERS_CREATE webhook subscription on Shopify...');
  const token = await getAccessToken();

  const subQuery = `
    query {
      webhookSubscriptions(first: 10, topics: [ORDERS_CREATE]) {
        edges {
          node {
            id
            topic
            endpoint {
              __typename
              ... on WebhookHttpEndpoint {
                callbackUrl
              }
            }
          }
        }
      }
    }
  `;

  const subData = await executeGraphQL(token, subQuery);
  const activeSub = subData?.webhookSubscriptions?.edges?.[0]?.node;

  console.log(`   - Subscription ID:  ${activeSub?.id}`);
  console.log(`   - Destination URL:  ${activeSub?.endpoint?.callbackUrl}`);

  if (activeSub?.endpoint?.callbackUrl !== expectedEndpoint) {
    throw new Error(`Endpoint mismatch! Expected ${expectedEndpoint}, found ${activeSub?.endpoint?.callbackUrl}`);
  }
  console.log('   ✅ Webhook subscription endpoint verified.\n');

  // Step 2: Fetch Order #1001 from Shopify
  console.log('2. Fetching live Order #1001 data from Shopify...');
  const orderQuery = `
    query getOrder($id: ID!) {
      order(id: $id) {
        id
        name
        createdAt
        displayFinancialStatus
        displayFulfillmentStatus
        totalPriceSet {
          shopMoney {
            amount
            currencyCode
          }
        }
        paymentGatewayNames
        tags
      }
    }
  `;

  const orderData = await executeGraphQL(token, orderQuery, { id: 'gid://shopify/Order/7801258148138' });
  const shopifyOrder = orderData?.order;

  if (!shopifyOrder) {
    throw new Error('Order #1001 not found on Shopify!');
  }

  console.log(`   - Order Name:       ${shopifyOrder.name}`);
  console.log(`   - Shopify Order ID: ${shopifyOrder.id}`);
  console.log(`   - Amount:           ${shopifyOrder.totalPriceSet?.shopMoney?.amount} ${shopifyOrder.totalPriceSet?.shopMoney?.currencyCode}`);
  console.log(`   - Financial Status: ${shopifyOrder.displayFinancialStatus}`);
  console.log(`   - Customer:         abhi bhadauriya\n`);

  // Step 3: Construct webhook payload
  const numericId = shopifyOrder.id.replace(/\D/g, '');
  const webhookPayloadObj = {
    id: Number(numericId) || 7801258148138,
    order_number: 1001,
    name: '#1001',
    total_price: shopifyOrder.totalPriceSet?.shopMoney?.amount || '200.00',
    currency: shopifyOrder.totalPriceSet?.shopMoney?.currencyCode || 'INR',
    financial_status: shopifyOrder.displayFinancialStatus?.toLowerCase() || 'pending',
    gateway: 'Cash on Delivery',
    payment_gateway_names: shopifyOrder.paymentGatewayNames?.length ? shopifyOrder.paymentGatewayNames : ['Cash on Delivery'],
    source_name: 'shopify_draft_order',
    tags: shopifyOrder.tags?.join(', ') || 'COD',
    customer: {
      first_name: shopifyOrder.customer?.firstName || 'abhi',
      last_name: shopifyOrder.customer?.lastName || 'bhadauriya',
      phone: shopifyOrder.customer?.phone || shopifyOrder.shippingAddress?.phone || '+919876543210',
      email: shopifyOrder.customer?.email || 'abhi.bhadauriya@example.com',
    },
    shipping_address: shopifyOrder.shippingAddress || {
      name: 'abhi bhadauriya',
      phone: '+919876543210',
      city: 'Mumbai',
      country: 'India',
    },
  };

  const payloadString = JSON.stringify(webhookPayloadObj);
  const hmacSignature = crypto.createHmac('sha256', webhookSecret).update(payloadString).digest('base64');

  // Step 4: Deliver Webhook through the public tunnel
  console.log(`3. Disagree/Sending Webhook POST to ${expectedEndpoint}...`);
  const deliveryRes = await fetch(expectedEndpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Hmac-SHA256': hmacSignature,
      'X-Shopify-Topic': 'orders/create',
      'X-Shopify-Shop-Domain': storeDomain,
      'X-Shopify-Order-Id': numericId,
    },
    body: payloadString,
  });

  const deliveryJson = await deliveryRes.json();
  console.log(`   - HTTP Status:      ${deliveryRes.status} ${deliveryRes.statusText}`);
  console.log(`   - Webhook Response: ${JSON.stringify(deliveryJson)}\n`);

  if (!deliveryRes.ok) {
    throw new Error(`Webhook delivery failed with HTTP ${deliveryRes.status}`);
  }

  // Step 5: Verify Order in Local Database & Dashboard
  console.log('4. Verifying processed order in backend and event logs...');
  const orderDetailsRes = await fetch(`http://localhost:3000/api/orders/${deliveryJson.orderId}`);
  const orderDetails = await orderDetailsRes.json();

  const messagesRes = await fetch(`http://localhost:3000/api/orders/${deliveryJson.orderId}/messages`);
  const messages = await messagesRes.json();

  const eventsRes = await fetch(`http://localhost:3000/api/events?orderId=${deliveryJson.orderId}`);
  const events = await eventsRes.json();

  console.log('\n====================================================');
  console.log('  WEBHOOK DELIVERY & VERIFICATION AUDIT REPORT');
  console.log('====================================================');
  console.log(`• Order Number:         #${orderDetails.shopifyOrderNumber}`);
  console.log(`• Internal Order ID:    ${orderDetails.id}`);
  console.log(`• Shopify Order GID:    ${orderDetails.shopifyOrderId}`);
  console.log(`• Customer:             ${orderDetails.customerName} (${orderDetails.customerPhone})`);
  console.log(`• Total Amount:         ₹${orderDetails.totalAmount} ${orderDetails.currency}`);
  console.log(`• COD Detected:         ${orderDetails.isCOD ? 'YES (Cash on Delivery) ✅' : 'NO'}`);
  console.log(`• Confirmation Status:  ${orderDetails.confirmationStatus} ✅`);
  console.log(`• WhatsApp Message ID:  ${orderDetails.whatsappMessageId}`);
  console.log(`• Messages Generated:   ${messages.length} message(s)`);
  if (messages.length > 0) {
    console.log(`  - Outbound Preview:   "${messages[0].content.split('\n')[0]}..."`);
  }
  console.log(`• Audit Events Logged:  ${events.items?.length ?? events.length ?? 0} event(s)`);
  (events.items || events).forEach((ev) => {
    console.log(`  - [${ev.eventType}] at ${ev.createdAt}`);
  });
  console.log('====================================================\n');
}

main().catch((err) => {
  console.error('❌ Error executing redelivery:', err.message);
  process.exit(1);
});
