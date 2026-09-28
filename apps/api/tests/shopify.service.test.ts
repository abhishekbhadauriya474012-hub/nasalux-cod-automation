import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { shopifyService } from '../src/services/shopify.service.js';
import { config } from '../src/config/index.js';

describe('ShopifyService & Client Credentials Grant', () => {
  const originalConfig = { ...config.shopify, demoMode: config.demoMode };

  beforeEach(() => {
    shopifyService.clearTokenCache();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    config.demoMode = originalConfig.demoMode;
    config.shopify.storeDomain = originalConfig.storeDomain;
    config.shopify.clientId = originalConfig.clientId;
    config.shopify.clientSecret = originalConfig.clientSecret;
    config.shopify.adminAccessToken = originalConfig.adminAccessToken;
    shopifyService.clearTokenCache();
  });

  it('should report not configured when demoMode is true', () => {
    config.demoMode = true;
    config.shopify.storeDomain = 'nasalux.myshopify.com';
    config.shopify.clientId = 'client_123';
    config.shopify.clientSecret = 'secret_456';

    expect(shopifyService.isConfigured()).toBe(false);
  });

  it('should report isConfigured=true when demoMode is false and Client Credentials are set', () => {
    config.demoMode = false;
    config.shopify.storeDomain = 'nasalux.myshopify.com';
    config.shopify.clientId = 'client_123';
    config.shopify.clientSecret = 'secret_456';
    config.shopify.adminAccessToken = '';

    expect(shopifyService.isConfigured()).toBe(true);
  });

  it('should return simulated result when addOrderTag is called in demo mode', async () => {
    config.demoMode = true;
    const result = await shopifyService.addOrderTag('1001', 'COD-CONFIRMED');

    expect(result.success).toBe(true);
    expect(result.isSimulated).toBe(true);
    expect(result.tag).toBe('COD-CONFIRMED');
    expect(result.message).toContain('simulated');
  });

  it('should fetch, cache, and reuse access token via Client Credentials Grant', async () => {
    config.demoMode = false;
    config.shopify.storeDomain = 'nasalux.myshopify.com';
    config.shopify.clientId = 'test-client-id';
    config.shopify.clientSecret = 'test-client-secret';
    config.shopify.adminAccessToken = '';

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        access_token: 'shpua_test_token_12345',
        expires_in: 86400,
        scope: 'read_orders,write_orders',
      }),
    });

    vi.stubGlobal('fetch', fetchMock);

    // First call -> triggers OAuth fetch
    const token1 = await shopifyService.getAccessToken();
    expect(token1).toBe('shpua_test_token_12345');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://nasalux.myshopify.com/admin/oauth/access_token');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({
      client_id: 'test-client-id',
      client_secret: 'test-client-secret',
      grant_type: 'client_credentials',
    });

    // Second call -> returns cached token without re-fetching
    const token2 = await shopifyService.getAccessToken();
    expect(token2).toBe('shpua_test_token_12345');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('should execute GraphQL mutation with acquired token', async () => {
    config.demoMode = false;
    config.shopify.storeDomain = 'nasalux.myshopify.com';
    config.shopify.clientId = 'test-client-id';
    config.shopify.clientSecret = 'test-client-secret';
    config.shopify.adminAccessToken = '';

    const fetchMock = vi
      .fn()
      // First call: token endpoint
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          access_token: 'shpua_graphql_token',
          expires_in: 86400,
        }),
      })
      // Second call: GraphQL API
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            tagsAdd: {
              node: { id: 'gid://shopify/Order/999' },
              userErrors: [],
            },
          },
        }),
      });

    vi.stubGlobal('fetch', fetchMock);

    const result = await shopifyService.addOrderTag('999', 'COD-CONFIRMED');

    expect(result.success).toBe(true);
    expect(result.isSimulated).toBe(false);
    expect(result.tag).toBe('COD-CONFIRMED');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [gqlUrl, gqlOptions] = fetchMock.mock.calls[1];
    expect(gqlUrl).toContain('/admin/api/2026-07/graphql.json');
    expect(gqlOptions.headers['X-Shopify-Access-Token']).toBe('shpua_graphql_token');
  });

  it('should handle OAuth failure gracefully', async () => {
    config.demoMode = false;
    config.shopify.storeDomain = 'nasalux.myshopify.com';
    config.shopify.clientId = 'invalid-client-id';
    config.shopify.clientSecret = 'invalid-secret';

    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      text: async () => 'Invalid client credentials',
    });

    vi.stubGlobal('fetch', fetchMock);

    await expect(shopifyService.getAccessToken()).rejects.toThrow('Shopify OAuth token error');
  });
});
