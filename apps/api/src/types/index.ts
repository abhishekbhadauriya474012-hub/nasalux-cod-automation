export type ConfirmationStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'FAILED';

export type MessageChannel = 'MOCK_WHATSAPP' | 'WHATSAPP';

export type MessageDirection = 'OUTBOUND' | 'INBOUND';

export type OrderEventType =
  | 'ORDER_RECEIVED'
  | 'COD_DETECTED'
  | 'CONFIRMATION_CREATED'
  | 'CONFIRM_CLICKED'
  | 'CANCEL_CLICKED'
  | 'SHOPIFY_TAG_ADDED'
  | 'WHATSAPP_MESSAGE_GENERATED'
  | 'RESEND_CLICKED'
  | 'ERROR';

export interface CreateTestOrderInput {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shopifyOrderNumber?: string;
  shopifyOrderId?: string;
  totalAmount: number;
  currency?: string;
  paymentMethod?: string;
  isCOD?: boolean;
}

export interface ConfirmOrderResult {
  success: boolean;
  message: string;
  order: any;
  whatsappResponse?: string;
}

export interface CancelOrderResult {
  success: boolean;
  message: string;
  order: any;
  whatsappResponse?: string;
}

export interface ResendConfirmationResult {
  success: boolean;
  message: string;
  cooldownRemainingMinutes?: number;
  whatsappMessage?: any;
}
