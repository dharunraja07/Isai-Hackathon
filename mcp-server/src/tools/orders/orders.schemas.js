import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character ObjectId');

export const ORDER_STATUS_ENUM = z.enum([
  'Pending',
  'Confirmed',
  'Processing',
  'Material Procurement',
  'In Production',
  'Quality Check',
  'Ready for Dispatch',
  'Shipped',
  'Completed',
  'Delivered',
  'Cancelled',
]);

export const ORDER_PRIORITY_ENUM = z.enum(['Normal', 'High', 'Urgent']);
export const ORDER_PAYMENT_ENUM = z.enum(['Unpaid', 'Partial', 'Paid']);

export const getOrdersInputSchema = z.object({
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).max(50).optional(),
  status: ORDER_STATUS_ENUM.optional(),
  paymentStatus: ORDER_PAYMENT_ENUM.optional(),
  customerId: objectIdSchema.optional(),
  search: z.string().trim().max(100).optional(),
  startDate: z.string().trim().max(40).optional(),
  endDate: z.string().trim().max(40).optional(),
});

export const getOrderDetailsInputSchema = z.object({
  orderId: objectIdSchema,
});

export const paginatedStatusInputSchema = z.object({
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).max(50).optional(),
  search: z.string().trim().max(100).optional(),
});

export const emptyOptionalSchema = z.object({});

export const prepareOrderInputSchema = z.object({
  customerId: objectIdSchema,
  items: z
    .array(
      z.object({
        productId: objectIdSchema,
        quantity: z.number().int().min(1),
      })
    )
    .min(1),
  expectedDeliveryDate: z.string().trim().min(4).max(40),
  priority: ORDER_PRIORITY_ENUM.optional(),
  paymentStatus: ORDER_PAYMENT_ENUM.optional(),
  notes: z.string().trim().max(500).optional(),
});

export const prepareOrderUpdateInputSchema = z.object({
  orderId: objectIdSchema,
  customerId: objectIdSchema.optional(),
  items: z
    .array(
      z.object({
        productId: objectIdSchema,
        quantity: z.number().int().min(1),
      })
    )
    .min(1)
    .optional(),
  expectedDeliveryDate: z.string().trim().min(4).max(40).optional(),
  priority: ORDER_PRIORITY_ENUM.optional(),
  paymentStatus: ORDER_PAYMENT_ENUM.optional(),
  notes: z.string().trim().max(500).optional(),
});

export const prepareOrderStatusInputSchema = z.object({
  orderId: objectIdSchema,
  status: ORDER_STATUS_ENUM,
  paymentStatus: ORDER_PAYMENT_ENUM.optional(),
  notes: z.string().trim().max(500).optional(),
});

export const executeActionInputSchema = z.object({
  actionId: z.string().trim().min(8).max(80),
});
