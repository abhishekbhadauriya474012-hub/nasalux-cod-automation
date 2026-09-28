import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

export interface ShopifyTagResult {
  success: boolean;
  tag: string;
  shopifyOrderId: string;
  isSimulated: boolean;
  message: string;
}

export interface ShopifyCancelResult {
  success: boolean;
  shopifyOrderId: string;
  isSimulated: boolean;
  message: string;
}

export class ShopifyService {
  private cachedAccessToken: string | null = null;
  private tokenExpiresAt: number | null = null;
  private tokenFetchPromise: Promise<string | null> | null = null;

  private get storeDomain(): string {
    return config.shopify.storeDomain.replace(/^https?:\/\//, '').replace(/\/$/, '');
  }

  private get apiVersion(): string {
    return config.shopify.apiVersion;
  }

  /**
   * Clears the in-memory access token cache.
   */
  clearTokenCache(): void {
    this.cachedAccessToken = null;
    this.tokenExpiresAt = null;
    this.tokenFetchPromise = null;
  }

  /**
   * Retrieves a valid access token for Shopify Admin API.
   * Supports:
   * 1. Direct static token (SHOPIFY_ADMIN_ACCESS_TOKEN)
   * 2. Modern Client Credentials Grant (SHOPIFY_CLIENT_ID + SHOPIFY_CLIENT_SECRET)
   * Automatically caches and refreshes before expiration.
   */
  async getAccessToken(): Promise<string | null> {
    if (config.demoMode) {
      return null;
    }

    // Direct static token fallback
    if (config.shopify.adminAccessToken) {
      return config.shopify.adminAccessToken;
    }

    const { clientId, clientSecret } = config.shopify;
    if (!clientId || !clientSecret || !this.storeDomain) {
      return null;
    }

    // Return cached token if valid (with 60-second safety window)
    if (this.cachedAccessToken && this.tokenExpiresAt && Date.now() < this.tokenExpiresAt - 60_000) {
      return this.cachedAccessToken;
    }

    // Deduplicate concurrent token requests
    if (this.tokenFetchPromise) {
      return await this.tokenFetchPromise;
    }

    this.tokenFetchPromise = (async () => {
      try {
        const tokenEndpoint = `https://${this.storeDomain}/admin/oauth/access_token`;
        logger.info(`[ShopifyService] Requesting access token via Client Credentials Grant from ${this.storeDomain}...`);

        const response = await fetch(tokenEndpoint, {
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

        if (!response.ok) {
          const errText = await response.text();
          throw new Error(`Shopify OAuth token error (${response.status} ${response.statusText}): ${errText}`);
        }

        const data = (await response.json()) as { access_token?: string; expires_in?: number; scope?: string };
        if (!data.access_token) {
          throw new Error('Shopify OAuth response missing access_token property');
        }

        this.cachedAccessToken = data.access_token;
        const expiresInSeconds = data.expires_in ?? 86400; // Default 24 hours
        this.tokenExpiresAt = Date.now() + expiresInSeconds * 1000;

        logger.info(
          `[ShopifyService] Acquired Shopify access token via Client Credentials Grant (expires in ${expiresInSeconds}s, scopes: ${data.scope || 'default'})`
        );
        return this.cachedAccessToken;
      } catch (error: any) {
        logger.error(`[ShopifyService] Failed to obtain Shopify access token: ${error.message}`);
        this.clearTokenCache();
        throw error;
      } finally {
        this.tokenFetchPromise = null;
      }
    })();

    return await this.tokenFetchPromise;
  }

  /**
   * Checks if real Shopify API credentials are configured.
   */
  isConfigured(): boolean {
    const hasStaticToken = Boolean(config.shopify.adminAccessToken);
    const hasClientCredentials = Boolean(config.shopify.clientId && config.shopify.clientSecret);
    return Boolean(this.storeDomain && (hasStaticToken || hasClientCredentials) && !config.demoMode);
  }

  /**
   * Converts a numeric or string Shopify order ID into a Global ID (GID).
   */
  private formatOrderGid(orderId: string): string {
    if (orderId.startsWith('gid://shopify/Order/')) {
      return orderId;
    }
    return `gid://shopify/Order/${orderId}`;
  }

  /**
   * Internal helper to execute GraphQL requests against Shopify Admin API.
   */
  private async executeGraphQL(query: string, variables: Record<string, any>, retryOnAuthFail = true): Promise<any> {
    const token = await this.getAccessToken();
    if (!token) {
      throw new Error('No valid Shopify Admin API access token available.');
    }

    const endpoint = `https://${this.storeDomain}/admin/api/${this.apiVersion}/graphql.json`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': token,
      },
      body: JSON.stringify({ query, variables }),
    });

    if (response.status === 401 && retryOnAuthFail && config.shopify.clientId) {
      logger.warn('[ShopifyService] Received 401 Unauthorized from Shopify API. Invalidate cache and retry once...');
      this.clearTokenCache();
      return this.executeGraphQL(query, variables, false);
    }

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Shopify API HTTP error (${response.status} ${response.statusText}): ${errText}`);
    }

    return await response.json();
  }

  /**
   * Adds a tag to a Shopify order using GraphQL Admin API.
   * e.g., "COD-CONFIRMED" or "COD-CANCELLED"
   */
  async addOrderTag(shopifyOrderId: string, tag: string): Promise<ShopifyTagResult> {
    if (!this.isConfigured()) {
      logger.info(
        `[ShopifyService] Simulated adding tag "${tag}" to order ${shopifyOrderId} (Demo Mode / Unconfigured credentials)`
      );
      return {
        success: true,
        tag,
        shopifyOrderId,
        isSimulated: true,
        message: `Tag "${tag}" simulated successfully in demo mode.`,
      };
    }

    const gid = this.formatOrderGid(shopifyOrderId);
    const query = `
      mutation tagsAdd($id: ID!, $tags: [String!]!) {
        tagsAdd(id: $id, tags: $tags) {
          node {
            id
          }
          userErrors {
            field
            message
          }
        }
      }
    `;

    try {
      const json = await this.executeGraphQL(query, {
        id: gid,
        tags: [tag],
      });

      const userErrors = json?.data?.tagsAdd?.userErrors;

      if (userErrors && userErrors.length > 0) {
        const errMsg = userErrors.map((e: any) => e.message).join(', ');
        logger.error(`[ShopifyService] GraphQL user errors adding tag ${tag}: ${errMsg}`);
        return {
          success: false,
          tag,
          shopifyOrderId,
          isSimulated: false,
          message: `Shopify GraphQL Error: ${errMsg}`,
        };
      }

      logger.info(`[ShopifyService] Successfully added tag "${tag}" to order ${shopifyOrderId}`);
      return {
        success: true,
        tag,
        shopifyOrderId,
        isSimulated: false,
        message: `Successfully added tag "${tag}" on Shopify.`,
      };
    } catch (error: any) {
      logger.error(`[ShopifyService] Failed to add tag to Shopify order ${shopifyOrderId}: ${error.message}`);
      return {
        success: false,
        tag,
        shopifyOrderId,
        isSimulated: false,
        message: `Shopify connection error: ${error.message}`,
      };
    }
  }

  /**
   * Architecture prepared for order cancellation.
   * Only executes if AUTO_CANCEL_SHOPIFY_ORDER=true.
   */
  async cancelOrder(shopifyOrderId: string, reason: string = 'CUSTOMER'): Promise<ShopifyCancelResult> {
    if (!config.autoCancelShopifyOrder) {
      logger.info(
        `[ShopifyService] AUTO_CANCEL_SHOPIFY_ORDER is false. Skipping Shopify order cancellation for ${shopifyOrderId}.`
      );
      return {
        success: true,
        shopifyOrderId,
        isSimulated: true,
        message: 'Order cancellation skipped because AUTO_CANCEL_SHOPIFY_ORDER=false.',
      };
    }

    if (!this.isConfigured()) {
      logger.info(
        `[ShopifyService] Simulated order cancellation for ${shopifyOrderId} (Demo Mode / Unconfigured credentials)`
      );
      return {
        success: true,
        shopifyOrderId,
        isSimulated: true,
        message: `Shopify cancellation simulated in demo mode.`,
      };
    }

    const gid = this.formatOrderGid(shopifyOrderId);
    const query = `
      mutation orderCancel($orderId: ID!, $reason: OrderCancelReason!) {
        orderCancel(orderId: $orderId, reason: $reason) {
          job {
            id
          }
          userErrors {
            field
            message
          }
        }
      }
    `;

    try {
      await this.executeGraphQL(query, {
        orderId: gid,
        reason,
      });

      return {
        success: true,
        shopifyOrderId,
        isSimulated: false,
        message: 'Shopify order cancellation mutation sent.',
      };
    } catch (error: any) {
      logger.error(`[ShopifyService] Error cancelling Shopify order: ${error.message}`);
      return {
        success: false,
        shopifyOrderId,
        isSimulated: false,
        message: error.message,
      };
    }
  }
}

export const shopifyService = new ShopifyService();

