import { Order, OrderEvent, Message, DashboardStats, AppSettings } from '../types';

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

function buildApiUrl(path: string, searchParams?: Record<string, string | number | boolean | undefined>): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const base = RAW_API_BASE || window.location.origin;
  const url = new URL(`${base}${cleanPath}`);

  if (searchParams) {
    Object.entries(searchParams).forEach(([key, val]) => {
      if (val !== undefined && val !== null) {
        url.searchParams.set(key, String(val));
      }
    });
  }

  return url.toString();
}

export async function fetchStats(): Promise<DashboardStats> {
  const res = await fetch(buildApiUrl('/api/orders/stats'));
  if (!res.ok) throw new Error('Failed to fetch dashboard statistics');
  return res.json();
}

export async function fetchOrders(params?: {
  status?: string;
  isCOD?: boolean;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<{ total: number; items: Order[] }> {
  const url = buildApiUrl('/api/orders', {
    status: params?.status,
    isCOD: params?.isCOD,
    search: params?.search,
    limit: params?.limit,
    offset: params?.offset,
  });

  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch orders');
  return res.json();
}

export async function fetchOrder(id: string): Promise<Order> {
  const res = await fetch(buildApiUrl(`/api/orders/${id}`));
  if (!res.ok) throw new Error(`Failed to fetch order ${id}`);
  return res.json();
}

export async function createTestOrder(data: {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shopifyOrderNumber?: string;
  totalAmount: number;
  paymentMethod?: string;
  isCOD?: boolean;
}): Promise<{ message: string; order: Order }> {
  const res = await fetch(buildApiUrl('/api/test-orders'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.error || 'Failed to create test order');
  }
  return res.json();
}

export async function confirmOrder(id: string): Promise<{
  success: boolean;
  message: string;
  order: Order;
  whatsappResponse?: string;
}> {
  const res = await fetch(buildApiUrl(`/api/orders/${id}/confirm`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.error || 'Failed to confirm order');
  }
  return res.json();
}

export async function cancelOrder(id: string): Promise<{
  success: boolean;
  message: string;
  order: Order;
  whatsappResponse?: string;
}> {
  const res = await fetch(buildApiUrl(`/api/orders/${id}/cancel`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.error || 'Failed to cancel order');
  }
  return res.json();
}

export async function resendConfirmation(
  id: string,
  forceOverride: boolean = false
): Promise<{
  success: boolean;
  message: string;
  cooldownRemainingMinutes?: number;
}> {
  const res = await fetch(buildApiUrl(`/api/orders/${id}/resend`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ forceOverride }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || 'Failed to resend confirmation');
  }
  return data;
}

export async function fetchOrderMessages(orderId: string): Promise<Message[]> {
  const res = await fetch(buildApiUrl(`/api/orders/${orderId}/messages`));
  if (!res.ok) throw new Error('Failed to fetch messages');
  return res.json();
}

export async function sendOrderInboundMessage(
  orderId: string,
  content: string
): Promise<{
  success: boolean;
  message: string;
  order: Order;
  whatsappResponse?: string;
}> {
  const res = await fetch(buildApiUrl(`/api/orders/${orderId}/messages`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  });
  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.error || 'Failed to send message');
  }
  return res.json();
}

export async function fetchEvents(params?: {
  orderId?: string;
  eventType?: string;
  limit?: number;
  offset?: number;
}): Promise<{ total: number; items: OrderEvent[] }> {
  const url = buildApiUrl('/api/events', {
    orderId: params?.orderId,
    eventType: params?.eventType,
    limit: params?.limit,
    offset: params?.offset,
  });

  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch event logs');
  return res.json();
}

export async function fetchSettings(): Promise<AppSettings> {
  const res = await fetch(buildApiUrl('/api/settings'));
  if (!res.ok) throw new Error('Failed to fetch system settings');
  return res.json();
}
