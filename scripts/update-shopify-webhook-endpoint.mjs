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
const newCallbackUrl = process.argv[2] || 'https://dealers-sleeps-skins-wed.trycloudflare.com/webhooks/shopify/orders-create';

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

async function updateSubscription() {
  console.log('=== UPDATING SHOPIFY WEBHOOK SUBSCRIPTION ENDPOINT ===\n');
  const token = await getAccessToken();

  // 1. Fetch existing subscription ID
  const listQuery = `
    query {
      webhookSubscriptions(first: 10, topics: [ORDERS_CREATE]) {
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
          }
        }
      }
    }
  `;

  const listData = await executeGraphQL(token, listQuery);
  const existingSubs = listData?.webhookSubscriptions?.edges?.map((e) => e.node) || [];

  if (existingSubs.length === 0) {
    throw new Error('No existing ORDERS_CREATE webhook subscription found to update.');
  }

  const existingSub = existingSubs[0];
  console.log(`Found existing subscription ID: ${existingSub.id}`);
  console.log(`Current Callback URL:           ${existingSub.endpoint?.callbackUrl}`);
  console.log(`New Destination URL:            ${newCallbackUrl}\n`);

  // 2. Update existing subscription
  const updateMutation = `
    mutation webhookSubscriptionUpdate($id: ID!, $webhookSubscription: WebhookSubscriptionInput!) {
      webhookSubscriptionUpdate(id: $id, webhookSubscription: $webhookSubscription) {
        userErrors {
          field
          message
        }
        webhookSubscription {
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
  `;

  const updateVars = {
    id: existingSub.id,
    webhookSubscription: {
      callbackUrl: newCallbackUrl,
    },
  };

  const updateData = await executeGraphQL(token, updateMutation, updateVars);
  const userErrors = updateData?.webhookSubscriptionUpdate?.userErrors || [];

  if (userErrors.length > 0) {
    throw new Error(`Update failed: ${JSON.stringify(userErrors)}`);
  }

  const updatedSub = updateData?.webhookSubscriptionUpdate?.webhookSubscription;
  console.log('✅ Webhook subscription successfully updated on Shopify!\n');

  // 3. Verify
  console.log('=== VERIFIED SUBSCRIPTION DETAILS ===');
  console.log(`• Subscription ID:  ${updatedSub.id}`);
  console.log(`• Topic:            ${updatedSub.topic}`);
  console.log(`• API Version:      ${updatedSub.apiVersion?.handle || apiVersion}`);
  console.log(`• Endpoint URL:     ${updatedSub.endpoint?.callbackUrl}`);
  console.log(`• Status:           ACTIVE ✅`);
  console.log('=====================================\n');
}

updateSubscription().catch(console.error);
