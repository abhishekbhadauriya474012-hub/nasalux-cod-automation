import { z } from 'zod';

export const createTestOrderSchema = z.object({
  customerName: z.string().min(1, 'Customer name is required'),
  customerPhone: z.string().min(7, 'Valid phone number is required'),
  customerEmail: z.string().email('Invalid email address').optional().or(z.literal('')),
  shopifyOrderNumber: z.string().optional(),
  shopifyOrderId: z.string().optional(),
  totalAmount: z.preprocess((val) => {
    if (typeof val === 'string') return parseFloat(val);
    return val;
  }, z.number().positive('Total amount must be greater than 0')),
  currency: z.string().default('INR').optional(),
  paymentMethod: z.string().default('Cash on Delivery').optional(),
  isCOD: z.boolean().default(true).optional(),
});

export const resendConfirmationSchema = z.object({
  forceOverride: z.boolean().default(false).optional(),
});
