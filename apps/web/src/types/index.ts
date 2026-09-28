export type ConfirmationStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'FAILED';

export interface OrderEvent {
  id: string;
  orderId: string;
  eventType: string;
  payload: string | null;
  createdAt: string;
  order?: {
    id: string;
    shopifyOrderNumber: string;
    customerName: string;
    customerPhone: string;
  };
}

export interface Message {
  id: string;
  orderId: string;
  channel: 'MOCK_WHATSAPP' | 'WHATSAPP';
  direction: 'OUTBOUND' | 'INBOUND';
  messageType: string;
  externalMessageId?: string | null;
  content: string;
  createdAt: string;
}

export interface Order {
  id: string;
  shopifyOrderId: string;
  shopifyOrderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  totalAmount: number;
  currency: string;
  paymentMethod: string;
  isCOD: boolean;
  confirmationStatus: ConfirmationStatus;
  whatsappMessageId: string | null;
  createdAt: string;
  updatedAt: string;
  events?: OrderEvent[];
  messages?: Message[];
}

export interface DashboardStats {
  total: number;
  pending: number;
  confirmed: number;
  cancelled: number;
  failed: number;
}

export interface AppSettings {
  demoMode: boolean;
  environment: string;
  resendCooldownMinutes: number;
  autoCancelShopifyOrder: boolean;
  shopify: {
    storeDomain: string;
    apiVersion: string;
    authMethod?: 'CLIENT_CREDENTIALS' | 'STATIC_TOKEN' | 'NONE';
    hasClientId?: boolean;
    hasClientSecret?: boolean;
    hasAccessToken: boolean;
    hasWebhookSecret: boolean;
    isConnected: boolean;
    webhookEndpoint: string;
  };
  whatsapp: {
    mode: string;
    providerName: string;
    metaApiConnected: boolean;
    statusMessage: string;
    nextPhase: string;
  };
  codRules: {
    paymentMethods: string[];
    sourceNames: string[];
  };
}
