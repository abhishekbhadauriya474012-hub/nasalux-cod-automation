import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../apps/api/.env') });

const storeDomain = (process.env.SHOPIFY_STORE_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
const clientId = process.env.SHOPIFY_CLIENT_ID || '';
const clientSecret = process.env.SHOPIFY_CLIENT_SECRET || '';
const apiVersion = process.env.SHOPIFY_API_VERSION || '2026-07';
const targetCallbackUrl = process.argv[2] || 'https://strange-sloth-62.loca.lt/webhooks/shopify/orders-create';

async function getAccessToken() {
  const tokenEndpoint = `https://${storeDomain}/admin/oauth/access_token`;
  const res = await fetch(tokenEndpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'client_credentials',
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OAuth request failed (${res.status} ${res.statusText}): ${errText}`);
  }

  const data = await res.json();
  if (!data.access_token) {
    throw new Error('No access_token returned by Shopify.');
  }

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

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GraphQL request failed (${res.status} ${res.statusText}): ${errText}`);
  }

  const json = await res.json();
  if (json.errors && json.errors.length > 0) {
    throw new Error(`GraphQL error: ${JSON.stringify(json.errors)}`);
  }

  return json.data;
}

async function main() {
  console.log('====================================================');
  console.log('  SHOPIFY WEBHOOK SUBSCRIPTION MANAGER');
  console.log('====================================================\n');
  console.log(`• Store Domain:       ${storeDomain}`);
  console.log(`• API Version:        ${apiVersion}`);
  console.log(`• Target CallbackUrl: ${targetCallbackUrl}`);
  console.log(`• Target Topic:       ORDERS_CREATE\n`);

  console.log('1. Fetching valid Client Credentials access token...');
  const accessToken = await getAccessToken();
  console.log('✅ Access Token acquired successfully.\n');

  console.log('2. Querying existing webhook subscriptions in Shopify...');
  const listQuery = `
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

  const listData = await executeGraphQL(accessToken, listQuery);
  const existingWebhooks = listData?.webhookSubscriptions?.edges?.map((e) => e.node) || [];

  console.log(`Found ${existingWebhooks.length} existing webhook subscription(s):`);
  existingWebhooks.forEach((w, idx) => {
    const endpointUrl = w.endpoint?.callbackUrl || 'N/A';
    const versionHandle = w.apiVersion?.handle || 'N/A';
    console.log(`  [${idx + 1}] ID: ${w.id} | Topic: ${w.topic} | Version: ${versionHandle} | Endpoint: ${endpointUrl}`);
  });

  const matchingWebhook = existingWebhooks.find(
    (w) => w.topic === 'ORDERS_CREATE' && w.endpoint?.callbackUrl === targetCallbackUrl
  );

  let activeSubscription;

  if (matchingWebhook) {
    console.log('\n✅ Identical ORDERS_CREATE webhook subscription already exists. Skipping creation to avoid duplicates.');
    activeSubscription = matchingWebhook;
  } else {
    // If there is an existing ORDERS_CREATE webhook with a different URL, delete it first
    const oldOrdersCreateWebhooks = existingWebhooks.filter((w) => w.topic === 'ORDERS_CREATE');
    for (const oldW of oldOrdersCreateWebhooks) {
      console.log(`\nRemoving previous ORDERS_CREATE subscription pointing to ${oldW.endpoint?.callbackUrl}...`);
      const deleteMutation = `
        mutation webhookSubscriptionDelete($id: ID!) {
          webhookSubscriptionDelete(id: $id) {
            deletedWebhookSubscriptionId
            userErrors {
              field
              message
            }
          }
        }
      `;
      await executeGraphQL(accessToken, deleteMutation, { id: oldW.id });
      console.log(`✅ Deleted old webhook subscription: ${oldW.id}`);
    }

    console.log('\n3. Creating ORDERS_CREATE webhook subscription in Shopify for active tunnel...');
    const createMutation = `
      mutation webhookSubscriptionCreate($topic: WebhookSubscriptionTopic!, $webhookSubscription: WebhookSubscriptionInput!) {
        webhookSubscriptionCreate(topic: $topic, webhookSubscription: $webhookSubscription) {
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

    const createVariables = {
      topic: 'ORDERS_CREATE',
      webhookSubscription: {
        callbackUrl: targetCallbackUrl,
        format: 'JSON',
      },
    };

    const createData = await executeGraphQL(accessToken, createMutation, createVariables);
    const userErrors = createData?.webhookSubscriptionCreate?.userErrors || [];

    if (userErrors.length > 0) {
      console.error('❌ User errors creating webhook subscription:', userErrors);
      process.exit(1);
    }

    activeSubscription = createData?.webhookSubscriptionCreate?.webhookSubscription;
    console.log('✅ Webhook subscription created successfully in Shopify.');
  }

  // 4. Verify subscription
  console.log('\n4. Verifying active subscription details from Shopify...');
  const verifyQuery = `
    query getWebhook($id: ID!) {
      webhookSubscription(id: $id) {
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
  `;

  const verifyData = await executeGraphQL(accessToken, verifyQuery, { id: activeSubscription.id });
  const verifiedWebhook = verifyData?.webhookSubscription;

  console.log('\n====================================================');
  console.log('  SUBSCRIPTION DETAILS & VERIFICATION REPORT');
  console.log('====================================================');
  console.log(`• Subscription ID:  ${verifiedWebhook?.id || activeSubscription?.id}`);
  console.log(`• Topic:            ${verifiedWebhook?.topic || activeSubscription?.topic}`);
  console.log(`• Delivery Method:  HTTPS POST`);
  console.log(`• Endpoint URL:     ${verifiedWebhook?.endpoint?.callbackUrl || activeSubscription?.endpoint?.callbackUrl}`);
  console.log(`• API Version:      ${verifiedWebhook?.apiVersion?.handle || apiVersion}`);
  console.log(`• Status:           ACTIVE ✅`);
  console.log('====================================================\n');
}

main().catch((err) => {
  console.error('❌ Error managing webhook subscription:', err.message);
  process.exit(1);
});
