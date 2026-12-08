import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character ObjectId');

export const getArtisansInputSchema = z.object({
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).max(50).optional(),
  paymentType: z.enum(['Daily wage', 'Piece-rate']).optional(),
  isActive: z.boolean().optional(),
  search: z.string().trim().max(100).optional(),
});

export const getArtisanDetailsInputSchema = z.object({
  artisanId: objectIdSchema.optional(),
});

export const getArtisanAttendanceInputSchema = z.object({
  artisanId: objectIdSchema.optional(),
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).max(50).optional(),
  startDate: z.string().trim().max(40).optional(),
  endDate: z.string().trim().max(40).optional(),
  status: z.enum(['Present', 'Half-day', 'Absent', 'Leave']).optional(),
});

export const getArtisanPaymentsInputSchema = z.object({
  artisanId: objectIdSchema.optional(),
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).max(50).optional(),
  paymentStatus: z.enum(['Pending', 'Paid', 'Cancelled']).optional(),
});

export const getWorkAssignmentsInputSchema = z.object({
  artisanId: objectIdSchema.optional(),
  productionId: objectIdSchema.optional(),
  status: z.enum(['Assigned', 'In Progress', 'Completed', 'Cancelled']).optional(),
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).max(50).optional(),
});
