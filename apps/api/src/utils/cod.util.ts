import { config } from '../config/index.js';

export interface ShopifyOrderInspectionPayload {
  gateway?: string | null;
  payment_gateway_names?: string[] | null;
  payment_terms?: any;
  financial_status?: string | null;
  source_name?: string | null;
  tags?: string | string[] | null;
  note_attributes?: Array<{ name: string; value: string }> | null;
  payment_details?: any;
  isCOD?: boolean;
  paymentMethod?: string;
}

/**
 * Evaluates whether a Shopify order or test order payload is a Cash on Delivery (COD) order.
 * Inspects payment gateway names, source name (e.g. EasySell COD Form), tags, and configured keywords.
 */
export function isCODOrder(
  order: ShopifyOrderInspectionPayload,
  customConfig?: { paymentMethods?: string[]; sourceNames?: string[] }
): boolean {
  if (!order) return false;

  // Direct boolean flag (used in test order form)
  if (typeof order.isCOD === 'boolean') {
    return order.isCOD;
  }

  const codPaymentMethods = (customConfig?.paymentMethods || config.cod.paymentMethods).map((m) =>
    m.toLowerCase().trim()
  );
  const codSourceNames = (customConfig?.sourceNames || config.cod.sourceNames).map((s) =>
    s.toLowerCase().trim()
  );

  // 1. Inspect direct paymentMethod / gateway field
  if (order.paymentMethod) {
    const pm = order.paymentMethod.toLowerCase().trim();
    if (codPaymentMethods.some((method) => pm.includes(method) || method.includes(pm))) {
      return true;
    }
  }

  if (order.gateway) {
    const gw = order.gateway.toLowerCase().trim();
    if (codPaymentMethods.some((method) => gw.includes(method) || method.includes(gw))) {
      return true;
    }
  }

  // 2. Inspect payment_gateway_names array (Shopify webhook standard)
  if (Array.isArray(order.payment_gateway_names) && order.payment_gateway_names.length > 0) {
    for (const gw of order.payment_gateway_names) {
      if (typeof gw === 'string') {
        const gwLower = gw.toLowerCase().trim();
        if (codPaymentMethods.some((method) => gwLower.includes(method) || method.includes(gwLower))) {
          return true;
        }
      }
    }
  }

  // 3. Inspect source_name (e.g. "EasySell COD Form")
  if (order.source_name) {
    const src = order.source_name.toLowerCase().trim();
    if (codSourceNames.some((source) => src.includes(source) || source.includes(src))) {
      return true;
    }
  }

  // 4. Inspect tags
  if (order.tags) {
    const tagsString = Array.isArray(order.tags) ? order.tags.join(',') : order.tags;
    const tagsLower = tagsString.toLowerCase();
    if (tagsLower.includes('cod') || tagsLower.includes('cash on delivery') || tagsLower.includes('easysell')) {
      return true;
    }
  }

  // 5. Inspect Note Attributes (e.g., EasySell or app custom attributes)
  if (Array.isArray(order.note_attributes)) {
    for (const attr of order.note_attributes) {
      const name = attr.name?.toLowerCase() || '';
      const val = attr.value?.toLowerCase() || '';
      if (name.includes('cod') || val.includes('cod') || name.includes('payment_method') && val.includes('cash on delivery')) {
        return true;
      }
    }
  }

  return false;
}
