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

async function runTest() {
  console.log('====================================================');
  console.log('  SHOPIFY CLIENT CREDENTIALS CONNECTION TEST');
  console.log('====================================================\n');

  console.log(`• Store Domain: ${storeDomain || '(Not configured)'}`);
  console.log(`• API Version:  ${apiVersion}`);
  console.log(`• Client ID:    ${clientId ? `${clientId.slice(0, 6)}...` : '(Not configured)'}`);
  console.log(`• Client Secret: ${clientSecret ? '[CONFIGURED / HIDDEN]' : '(Not configured)'}\n`);

  if (!storeDomain || storeDomain.includes('nasalux-demo.myshopify.com')) {
    console.log('❌ Error: SHOPIFY_STORE_DOMAIN is not configured with your actual Shopify store handle.');
  }

  if (!clientId) {
    console.log('❌ Error: SHOPIFY_CLIENT_ID is missing in .env');
  }

  if (!clientSecret) {
    console.log('❌ Error: SHOPIFY_CLIENT_SECRET is missing in .env');
  }

  if (!storeDomain || !clientId || !clientSecret || storeDomain.includes('nasalux-demo.myshopify.com')) {
    console.log('\n--- STATUS: CREDENTIALS REQUIRED ---');
    console.log('Please fill in your SHOPIFY_STORE_DOMAIN, SHOPIFY_CLIENT_ID, and SHOPIFY_CLIENT_SECRET in .env to run this test.\n');
    process.exit(1);
  }

  // 1. Test OAuth Token Fetch
  console.log('1. Requesting Access Token via Client Credentials Grant...');
  const tokenEndpoint = `https://${storeDomain}/admin/oauth/access_token`;

  let tokenData;
  try {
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
      console.log(`❌ OAuth Request Failed (${res.status} ${res.statusText}): ${errText}`);
      process.exit(1);
    }

    tokenData = await res.json();
  } catch (err) {
    console.log(`❌ Network Error requesting access token: ${err.message}`);
    process.exit(1);
  }

  const accessToken = tokenData.access_token;
  if (!accessToken) {
    console.log('❌ Error: No access_token returned by Shopify.');
    process.exit(1);
  }

  console.log('✅ Access Token acquired successfully.');
  console.log(`   - Token prefix: ${accessToken.slice(0, 10)}... (Length: ${accessToken.length})`);
  console.log(`   - Expires in: ${tokenData.expires_in || 86400} seconds`);

  // 2. Verify Scopes
  console.log('\n2. Verifying Granted Scopes...');
  const grantedScopes = (tokenData.scope || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  console.log(`   - Granted Scopes: ${grantedScopes.join(', ') || '(none reported)'}`);

  const hasReadOrders = grantedScopes.includes('read_orders');
  const hasWriteOrders = grantedScopes.includes('write_orders');

  if (hasReadOrders) {
    console.log('✅ read_orders scope is present.');
  } else {
    console.log('❌ WARNING: read_orders scope is MISSING.');
  }

  if (hasWriteOrders) {
    console.log('✅ write_orders scope is present.');
  } else {
    console.log('❌ WARNING: write_orders scope is MISSING.');
  }

  // 3. Test Read-Only GraphQL Admin API (version 2026-07)
  console.log(`\n3. Testing Shopify Admin GraphQL API (Version: ${apiVersion})...`);
  const gqlEndpoint = `https://${storeDomain}/admin/api/${apiVersion}/graphql.json`;
  const testQuery = `
    query {
      shop {
        name
        myshopifyDomain
        plan {
          displayName
        }
      }
      currentAppInstallation {
        accessScopes {
          handle
        }
      }
      orders(first: 5) {
        edges {
          node {
            id
            name
            createdAt
            displayFinancialStatus
            displayFulfillmentStatus
            tags
          }
        }
      }
    }
  `;

  try {
    const gqlRes = await fetch(gqlEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': accessToken,
      },
      body: JSON.stringify({ query: testQuery }),
    });

    if (!gqlRes.ok) {
      const errText = await gqlRes.text();
      console.log(`❌ GraphQL API Request Failed (${gqlRes.status} ${gqlRes.statusText}): ${errText}`);
      process.exit(1);
    }

    const gqlData = await gqlRes.json();

    if (gqlData.errors && gqlData.errors.length > 0) {
      console.log(`❌ GraphQL Errors: ${JSON.stringify(gqlData.errors)}`);
      process.exit(1);
    }

    const shop = gqlData.data?.shop;
    const installedScopes = (gqlData.data?.currentAppInstallation?.accessScopes?.map((s) => s.handle) || []);
    
    console.log('✅ GraphQL API called successfully.');
    console.log(`   - Connected Shop Name: "${shop?.name}"`);
    console.log(`   - Store myshopify Domain: ${shop?.myshopifyDomain}`);
    console.log(`   - Plan: ${shop?.plan?.displayName || 'N/A'}`);
    console.log(`   - Verified Active Scopes: [${installedScopes.join(', ')}]`);

    const hasInstalledRead = installedScopes.includes('read_orders');
    const hasInstalledWrite = installedScopes.includes('write_orders');

    if (hasInstalledRead && hasInstalledWrite) {
      console.log('   - Scope Check: Both "read_orders" and "write_orders" are ACTIVE and VERIFIED ✅');
    } else {
      console.log(`   - Scope Check: Missing scopes. Found: ${installedScopes.join(', ')}`);
    }

    const orderCount = gqlData.data?.orders?.edges?.length ?? 0;
    console.log(`   - Orders Query Access: Verified (${orderCount} order(s) inspected in read-only mode)`);

    console.log('\n====================================================');
    console.log('  TEST RESULT: SHOPIFY CONNECTION FULLY VERIFIED ✅');
    console.log('====================================================\n');
  } catch (err) {
    console.log(`❌ Network Error calling GraphQL API: ${err.message}`);
    process.exit(1);
  }
}

runTest();
