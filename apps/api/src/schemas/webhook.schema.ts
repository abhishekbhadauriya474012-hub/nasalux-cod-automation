import { z } from 'zod';

export const shopifyOrderWebhookSchema = z
  .object({
    id: z.union([z.number(), z.string()]),
    order_number: z.union([z.number(), z.string()]).optional(),
    name: z.string().optional(),
    total_price: z.string().optional(),
    current_total_price: z.string().optional(),
    currency: z.string().optional(),
    gateway: z.string().nullable().optional(),
    payment_gateway_names: z.array(z.string()).optional(),
    source_name: z.string().nullable().optional(),
    tags: z.union([z.string(), z.array(z.string())]).nullable().optional(),
    email: z.string().nullable().optional(),
    phone: z.string().nullable().optional(),
    customer: z
      .object({
        first_name: z.string().nullable().optional(),
        last_name: z.string().nullable().optional(),
        email: z.string().nullable().optional(),
        phone: z.string().nullable().optional(),
      })
      .nullable()
      .optional(),
    shipping_address: z
      .object({
        name: z.string().nullable().optional(),
        phone: z.string().nullable().optional(),
      })
      .nullable()
      .optional(),
    billing_address: z
      .object({
        name: z.string().nullable().optional(),
        phone: z.string().nullable().optional(),
      })
      .nullable()
      .optional(),
    note_attributes: z
      .array(
        z.object({
          name: z.string(),
          value: z.string(),
        })
      )
      .optional(),
  })
  .passthrough();
