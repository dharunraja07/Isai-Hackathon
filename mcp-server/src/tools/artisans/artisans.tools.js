import { z } from 'zod';
import { assertSafeObjectId } from '../../services/backend-client.js';
import { ValidationError } from '../../utils/errors.js';
import { runAuthorizedTool } from '../../utils/mcp-helpers.js';
import { normalizePagination } from '../../utils/response.js';
import {
  getArtisanAttendanceInputSchema,
  getArtisanDetailsInputSchema,
  getArtisanPaymentsInputSchema,
  getArtisansInputSchema,
  getWorkAssignmentsInputSchema,
} from './artisans.schemas.js';

export function registerArtisanTools(server, services) {
  const { backendClient } = services;

  server.registerTool(
    'get_artisans',
    {
      title: 'List Artisans',
      description: 'Retrieve paginated artisan roster filtered by payment type, active status, or search text.',
      inputSchema: getArtisansInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_artisans', ctx, services }, async (identity) => {
        const { page, limit } = normalizePagination(args);
        const data = await backendClient.get(
          '/artisans',
          {
            page,
            limit,
            paymentType: args.paymentType,
            isActive: args.isActive !== undefined ? String(args.isActive) : undefined,
            search: args.search,
          },
          identity
        );
        return {
          summary: `Retrieved ${data?.artisans?.length || 0} artisan record(s).`,
          data,
        };
      })
  );

  server.registerTool(
    'get_artisan_details',
    {
      title: 'Get Artisan Details',
      description:
        'Retrieve full artisan profile, assignment performance, recent attendance, and payments. Artisans can only fetch their own profile.',
      inputSchema: getArtisanDetailsInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool(
        {
          name: 'get_artisan_details',
          ctx,
          services,
          targetContext: args.artisanId ? { targetArtisanId: args.artisanId } : {},
        },
        async (identity) => {
          if (identity.role === 'Artisan') {
            const data = await backendClient.get('/artisans/me', undefined, identity);
            return {
              summary: `Retrieved self artisan profile (${data?.artisan?.name || 'Artisan'}).`,
              data,
            };
          }
          if (!args.artisanId) {
            throw new ValidationError('artisanId is required when querying as Admin or Manager.');
          }
          const id = assertSafeObjectId(args.artisanId, 'artisanId');
          const data = await backendClient.get(`/artisans/${id}`, undefined, identity);
          return {
            summary: `Retrieved artisan profile for ${data?.artisan?.name || id}.`,
            data,
          };
        }
      )
  );

  server.registerTool(
    'get_artisan_attendance',
    {
      title: 'Get Artisan Attendance',
      description:
        'Retrieve attendance records and summary for an artisan (or own records when authenticated as Artisan).',
      inputSchema: getArtisanAttendanceInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool(
        {
          name: 'get_artisan_attendance',
          ctx,
          services,
          targetContext: args.artisanId ? { targetArtisanId: args.artisanId } : {},
        },
        async (identity) => {
          const { page, limit } = normalizePagination(args);
          const data = await backendClient.get(
            '/attendance',
            {
              page,
              limit,
              artisan: identity.role === 'Artisan' ? undefined : args.artisanId,
              startDate: args.startDate,
              endDate: args.endDate,
              status: args.status,
            },
            identity
          );
          return {
            summary: `Retrieved ${data?.attendance?.length || 0} attendance record(s).`,
            data,
          };
        }
      )
  );

  server.registerTool(
    'get_artisan_productivity',
    {
      title: 'Get Artisan Productivity',
      description: 'Analyze work assignment completion rates across active artisans.',
      inputSchema: z.object({ limit: z.number().int().min(1).max(50).optional() }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_artisan_productivity', ctx, services }, async (identity) => {
        const limit = args.limit || 50;
        const [assignmentsData, artisansData] = await Promise.all([
          backendClient.get('/assignments', { page: 1, limit }, identity),
          backendClient.get('/artisans', { page: 1, limit }, identity),
        ]);

        const byArtisan = new Map();
        for (const a of artisansData?.artisans || []) {
          byArtisan.set(String(a._id), {
            artisanId: a._id,
            name: a.name,
            paymentType: a.paymentType,
            skills: a.skills,
            assignmentsCount: 0,
            assignedQuantity: 0,
            completedQuantity: 0,
            completionRatePct: 0,
          });
        }

        for (const item of assignmentsData?.assignments || []) {
          const id = String(item.artisan?._id || item.artisan || '');
          if (!id) continue;
          const row = byArtisan.get(id) || {
            artisanId: id,
            name: item.artisan?.name || 'Artisan',
            assignmentsCount: 0,
            assignedQuantity: 0,
            completedQuantity: 0,
            completionRatePct: 0,
          };
          row.assignmentsCount += 1;
          row.assignedQuantity += Number(item.assignedQuantity || 0);
          row.completedQuantity += Number(item.completedQuantity || 0);
          row.completionRatePct =
            row.assignedQuantity > 0
              ? Number(((row.completedQuantity / row.assignedQuantity) * 100).toFixed(1))
              : 0;
          byArtisan.set(id, row);
        }

        const leaderboard = Array.from(byArtisan.values()).sort(
          (a, b) => b.completedQuantity - a.completedQuantity
        );

        return {
          summary: `Computed productivity metrics across ${leaderboard.length} artisan(s).`,
          data: { artisans: leaderboard },
        };
      })
  );

  server.registerTool(
    'get_artisan_payments',
    {
      title: 'Get Artisan Payments',
      description: 'Retrieve wage payments for a specific artisan (or self when authenticated as Artisan).',
      inputSchema: getArtisanPaymentsInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool(
        {
          name: 'get_artisan_payments',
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
              paymentStatus: args.paymentStatus,
            },
            identity
          );
          return {
            summary: `Retrieved ${data?.payments?.length || 0} payment record(s).`,
            data,
          };
        }
      )
  );

  server.registerTool(
    'get_work_assignments',
    {
      title: 'Get Work Assignments',
      description: 'Retrieve artisan work assignments with optional artisan, production plan, and status filters.',
      inputSchema: getWorkAssignmentsInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool(
        {
          name: 'get_work_assignments',
          ctx,
          services,
          targetContext: args.artisanId ? { targetArtisanId: args.artisanId } : {},
        },
        async (identity) => {
          const { page, limit } = normalizePagination(args);
          const data = await backendClient.get(
            '/assignments',
            {
              page,
              limit,
              artisan: identity.role === 'Artisan' ? undefined : args.artisanId,
              production: args.productionId,
              status: args.status,
            },
            identity
          );
          return {
            summary: `Retrieved ${data?.assignments?.length || 0} work assignment(s).`,
            data,
          };
        }
      )
  );

  server.registerTool(
    'get_artisan_work_history',
    {
      title: 'Get Artisan Work History',
      description: 'Retrieve chronological assignment history and completion summary for an artisan.',
      inputSchema: getWorkAssignmentsInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool(
        {
          name: 'get_artisan_work_history',
          ctx,
          services,
          targetContext: args.artisanId ? { targetArtisanId: args.artisanId } : {},
        },
        async (identity) => {
          const { page, limit } = normalizePagination(args);
          const data = await backendClient.get(
            '/assignments',
            {
              page,
              limit,
              artisan: identity.role === 'Artisan' ? undefined : args.artisanId,
              production: args.productionId,
              status: args.status,
            },
            identity
          );
          const list = data?.assignments || [];
          const totalAssigned = list.reduce((s, a) => s + Number(a.assignedQuantity || 0), 0);
          const totalCompleted = list.reduce((s, a) => s + Number(a.completedQuantity || 0), 0);

          return {
            summary: `Retrieved ${list.length} historical work assignment(s).`,
            data: {
              assignments: list,
              totals: { totalAssigned, totalCompleted },
              pagination: data?.pagination,
            },
          };
        }
      )
  );
}
