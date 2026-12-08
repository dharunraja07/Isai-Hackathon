import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character ObjectId');

export const PRODUCTION_STATUS_ENUM = z.enum([
  'Planned',
  'Materials Pending',
  'Ready',
  'In Progress',
  'Quality Check',
  'Completed',
  'Cancelled',
]);

export const getProductionStatusInputSchema = z.object({
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).max(50).optional(),
  status: PRODUCTION_STATUS_ENUM.optional(),
  search: z.string().trim().max(100).optional(),
});

export const getProductionDetailsInputSchema = z.object({
  productionId: objectIdSchema,
});

export const prepareWorkAssignmentInputSchema = z.object({
  productionId: objectIdSchema,
  artisanId: objectIdSchema,
  assignedQuantity: z.number().int().min(1),
  ratePerUnit: z.number().nonnegative(),
  workDescription: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const prepareProductionStatusInputSchema = z.object({
  productionId: objectIdSchema,
  status: PRODUCTION_STATUS_ENUM,
  completedQuantity: z.number().nonnegative().optional(),
  notes: z.string().trim().max(500).optional(),
});

export const executeProductionActionInputSchema = z.object({
  actionId: z.string().trim().min(8).max(80),
});
