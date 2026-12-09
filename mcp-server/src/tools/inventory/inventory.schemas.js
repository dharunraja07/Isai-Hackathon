import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character ObjectId');

export const getInventoryInputSchema = z.object({
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).max(50).optional(),
  category: z.string().trim().max(80).optional(),
  lowStockOnly: z.boolean().optional(),
  search: z.string().trim().max(100).optional(),
});

export const getMaterialDetailsInputSchema = z.object({
  materialId: objectIdSchema,
});

export const getStockMovementsInputSchema = z.object({
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).max(50).optional(),
  materialId: objectIdSchema.optional(),
  type: z.enum(['IN', 'OUT', 'ADJUSTMENT', 'In', 'Out', 'Adjustment']).optional(),
  referenceType: z.string().trim().max(40).optional(),
});

export const prepareStockAdjustmentInputSchema = z.object({
  materialId: objectIdSchema,
  type: z.enum(['In', 'Out', 'Adjustment', 'IN', 'OUT', 'ADJUSTMENT']),
  quantity: z.number().positive(),
  notes: z.string().trim().min(2).max(500),
});

export const executeStockAdjustmentInputSchema = z.object({
  actionId: z.string().trim().min(8).max(80),
});
