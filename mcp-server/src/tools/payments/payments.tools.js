import { z } from 'zod';
import { assertSafeObjectId } from '../../services/backend-client.js';
import { runAuthorizedTool } from '../../utils/mcp-helpers.js';
import { normalizePagination } from '../../utils/response.js';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character ObjectId');

export function registerPaymentTools(server, services) {
  const { backendClient } = services;

  server.registerTool(
    'get_payment_summary',
    {
      title: 'Get Payment Summary',
      description: 'Retrieve total paid and pending wage totals (scoped to own records for Artisan role).',
      inputSchema: z.object({
        artisanId: objectIdSchema.optional(),
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool(
        {
          name: 'get_payment_summary',
          ctx,
          services,
          targetContext: args.artisanId ? { targetArtisanId: args.artisanId } : {},
        },
        async (identity) => {
          const data = await backendClient.get(
            '/payments',
            {
              page: 1,
              limit: 20,
              artisan: identity.role === 'Artisan' ? undefined : args.artisanId,
            },
            identity
          );
          return {
            summary: `Payment summary: paid ${data?.summary?.totalPaid ?? 0}, pending ${data?.summary?.totalPending ?? 0}.`,
            data: {
              summary: data?.summary || { totalPaid: 0, totalPending: 0 },
              totalCount: data?.pagination?.total || 0,
            },
          };
        }
      )
  );

  server.registerTool(
    'get_artisan_payment_history',
    {
      title: 'Get Artisan Payment History',
      description: 'Retrieve chronological wage history for an artisan (self-scoped for Artisan role).',
      inputSchema: z.object({
        artisanId: objectIdSchema.optional(),
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(50).optional(),
        paymentType: z.enum(['Daily wage', 'Piece-rate']).optional(),
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool(
        {
          name: 'get_artisan_payment_history',
          ctx,
          services,
          targetContext: args.artisanId ? { targetArtisanId: args.artisanId } : {},
        },
        async (identity) => {
          const { page, limit } = normalizePagination(args);
          const data = await backendClient.get(
            '/payments',
            {
              page,
              limit,
              artisan: identity.role === 'Artisan' ? undefined : args.artisanId,
              paymentType: args.paymentType,
            },
            identity
          );
          return {
            summary: `Retrieved ${data?.payments?.length || 0} wage payment history record(s).`,
            data,
          };
        }
      )
  );

  server.registerTool(
    'get_pending_payments',
    {
      title: 'Get Pending Payments',
      description: 'List pending artisan wage disbursements (self-scoped for Artisan role).',
      inputSchema: z.object({
        artisanId: objectIdSchema.optional(),
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool(
        {
          name: 'get_pending_payments',
          ctx,
          services,
          targetContext: args.artisanId ? { targetArtisanId: args.artisanId } : {},
        },
        async (identity) => {
          const { page, limit } = normalizePagination(args);
          const data = await backendClient.get(
            '/payments',
            {
              page,
              limit,
              paymentStatus: 'Pending',
              artisan: identity.role === 'Artisan' ? undefined : args.artisanId,
            },
            identity
          );
          return {
            summary: `Found ${data?.payments?.length || 0} pending payment(s).`,
            data,
          };
        }
      )
  );

  server.registerTool(
    'get_payment_details',
    {
      title: 'Get Payment Details',
      description: 'Retrieve full details for a wage payment record (Artisan access limited to own payments).',
      inputSchema: z.object({ paymentId: objectIdSchema }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_payment_details', ctx, services }, async (identity) => {
        const id = assertSafeObjectId(args.paymentId, 'paymentId');
        const data = await backendClient.get(`/payments/${id}`, undefined, identity);
        return {
          summary: `Retrieved payment ${data?.payment?.paymentNumber || id}.`,
          data,
        };
      })
  );
}
