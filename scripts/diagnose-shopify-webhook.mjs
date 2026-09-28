import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../apps/api/.env') });

const storeDomain = (process.env.SHOPIFY_STORE_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
const clientId = process.env.SHOPIFY_CLIENT_ID || '';
const clientSecret = process.env.SHOPIFY_CLIENT_SECRET || '';
const apiVersion = process.env.SHOPIFY_API_VERSION || '2026-07';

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
  return json.data;
}

async function runDiagnosis() {
  console.log('=== SHOPIFY WEBHOOK & ORDER #1001 DIAGNOSIS ===\n');
  const token = await getAccessToken();

  // 1. Query all webhook subscriptions
  const webhookQuery = `
    query {
      webhookSubscriptions(first: 25) {
        edges {
          node {
            id
            topic
            apiVersion {
              handle
            }
            endpoint {
              __typename
              ... on WebhookHttpEndpoint {
                callbackUrl
              }
            }
            createdAt
            updatedAt
          }
        }
      }
    }
  `;

  const webhookData = await executeGraphQL(token, webhookQuery);
  const subscriptions = webhookData?.webhookSubscriptions?.edges?.map((e) => e.node) || [];

  console.log('1. Active Webhook Subscriptions on Shopify:');
  subscriptions.forEach((sub, i) => {
    console.log(`   [${i + 1}] ID: ${sub.id}`);
    console.log(`       Topic: ${sub.topic}`);
    console.log(`       Version: ${sub.apiVersion?.handle}`);
    console.log(`       Callback URL: ${sub.endpoint?.callbackUrl}`);
    console.log(`       Created: ${sub.createdAt}`);
    console.log(`       Updated: ${sub.updatedAt}\n`);
  });

  // 2. Query Order #1001
  const orderQuery = `
    query {
      orders(first: 5, sortKey: CREATED_AT, reverse: true) {
        edges {
          node {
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
            customer {
              displayName
              phone
              email
            }
            tags
          }
        }
      }
    }
  `;

  const orderData = await executeGraphQL(token, orderQuery);
  const orders = orderData?.orders?.edges?.map((e) => e.node) || [];

  console.log('2. Recent Orders on Shopify:');
  orders.forEach((o, i) => {
    console.log(`   [${i + 1}] Name: ${o.name} | ID: ${o.id}`);
    console.log(`       Customer: ${o.customer?.displayName} (${o.customer?.phone || 'No phone'})`);
    console.log(`       Amount: ${o.totalPriceSet?.shopMoney?.amount} ${o.totalPriceSet?.shopMoney?.currencyCode}`);
    console.log(`       Financial Status: ${o.displayFinancialStatus}`);
    console.log(`       Tags: [${o.tags.join(', ')}]`);
    console.log(`       Created At: ${o.createdAt}\n`);
  });
}

runDiagnosis().catch(console.error);
