import { z } from 'zod';
import { runAuthorizedTool } from '../../utils/mcp-helpers.js';
import { normalizePagination } from '../../utils/response.js';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character ObjectId');

export function registerAttendanceTools(server, services) {
  const { backendClient } = services;

  server.registerTool(
    'get_attendance',
    {
      title: 'List Attendance Records',
      description: 'Retrieve attendance records filtered by date, date range, status, or artisan.',
      inputSchema: z.object({
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(50).optional(),
        artisanId: objectIdSchema.optional(),
        date: z.string().trim().max(40).optional(),
        startDate: z.string().trim().max(40).optional(),
        endDate: z.string().trim().max(40).optional(),
        status: z.enum(['Present', 'Half-day', 'Absent', 'Leave']).optional(),
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_attendance', ctx, services }, async (identity) => {
        const { page, limit } = normalizePagination(args);
        const data = await backendClient.get(
          '/attendance',
          {
            page,
            limit,
            artisan: args.artisanId,
            date: args.date,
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
      })
  );

  server.registerTool(
    'get_attendance_summary',
    {
      title: 'Get Attendance Summary',
      description: 'Summarize present, half-day, absent, and leave totals across a date or range.',
      inputSchema: z.object({
        date: z.string().trim().max(40).optional(),
        startDate: z.string().trim().max(40).optional(),
        endDate: z.string().trim().max(40).optional(),
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_attendance_summary', ctx, services }, async (identity) => {
        const data = await backendClient.get(
          '/attendance',
          { page: 1, limit: 50, date: args.date, startDate: args.startDate, endDate: args.endDate },
          identity
        );
        return {
          summary: 'Generated attendance summary counts.',
          data: {
            summary: data?.summary || {},
            totalRecords: data?.pagination?.total || data?.attendance?.length || 0,
          },
        };
      })
  );

  server.registerTool(
    'get_absent_artisans',
    {
      title: 'Get Absent Artisans',
      description: 'Retrieve artisans marked Absent or Leave for a date or date range.',
      inputSchema: z.object({
        date: z.string().trim().max(40).optional(),
        startDate: z.string().trim().max(40).optional(),
        endDate: z.string().trim().max(40).optional(),
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_absent_artisans', ctx, services }, async (identity) => {
        const [absent, onLeave] = await Promise.all([
          backendClient.get(
            '/attendance',
            { page: 1, limit: 50, status: 'Absent', date: args.date, startDate: args.startDate, endDate: args.endDate },
            identity
          ),
          backendClient.get(
            '/attendance',
            { page: 1, limit: 50, status: 'Leave', date: args.date, startDate: args.startDate, endDate: args.endDate },
            identity
          ),
        ]);
        const records = [...(absent?.attendance || []), ...(onLeave?.attendance || [])];
        return {
          summary: `Found ${records.length} absent/leave attendance record(s).`,
          data: { records },
        };
      })
  );
}
