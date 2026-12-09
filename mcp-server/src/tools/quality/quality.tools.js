import { z } from 'zod';
import { runAuthorizedTool } from '../../utils/mcp-helpers.js';
import { normalizePagination } from '../../utils/response.js';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character ObjectId');

export function registerQualityTools(server, services) {
  const { backendClient } = services;

  server.registerTool(
    'get_quality_checks',
    {
      title: 'List Quality Inspections',
      description: 'Retrieve quality inspection records filtered by production plan or rework status.',
      inputSchema: z.object({
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(50).optional(),
        productionId: objectIdSchema.optional(),
        reworkStatus: z
          .enum(['None', 'Pending Rework', 'In Rework', 'Rework Completed'])
          .optional(),
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_quality_checks', ctx, services }, async (identity) => {
        const { page, limit } = normalizePagination(args);
        const data = await backendClient.get(
          '/quality',
          {
            page,
            limit,
            production: args.productionId,
            reworkStatus: args.reworkStatus,
          },
          identity
        );
        const list = data?.qualityChecks || data?.checks || [];
        return {
          summary: `Retrieved ${list.length} quality check(s).`,
          data,
        };
      })
  );

  server.registerTool(
    'get_quality_summary',
    {
      title: 'Get Quality Summary',
      description: 'Summarize inspected, accepted, rejected, acceptance rate, and pending rework counts.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_quality_summary', ctx, services }, async (identity) => {
        const data = await backendClient.get('/quality', { page: 1, limit: 20 }, identity);
        const list = data?.qualityChecks || data?.checks || [];
        return {
          summary: 'Generated quality control acceptance and rework summary.',
          data: {
            summary: data?.summary || {},
            recentChecks: list.slice(0, 10),
          },
        };
      })
  );

  server.registerTool(
    'get_failed_quality_checks',
    {
      title: 'Get Failed / Rework Quality Checks',
      description: 'List quality inspections with rejected units or pending/in-progress rework.',
      inputSchema: z.object({ limit: z.number().int().min(1).max(50).optional() }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_failed_quality_checks', ctx, services }, async (identity) => {
        const limit = args.limit || 50;
        const data = await backendClient.get('/quality', { page: 1, limit }, identity);
        const list = data?.qualityChecks || data?.checks || [];
        const failed = list.filter(
          (c) =>
            Number(c.rejectedQuantity || 0) > 0 ||
            c.reworkStatus === 'Pending Rework' ||
            c.reworkStatus === 'In Rework'
        );
        return {
          summary: `Found ${failed.length} quality inspection(s) with rejections or active rework.`,
          data: { qualityChecks: failed, checks: failed, count: failed.length },
        };
      })
  );

  server.registerTool(
    'get_quality_history',
    {
      title: 'Get Quality Inspection History',
      description: 'Retrieve chronological quality inspection history, optionally scoped to one production batch.',
      inputSchema: z.object({
        productionId: objectIdSchema.optional(),
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_quality_history', ctx, services }, async (identity) => {
        const { page, limit } = normalizePagination(args);
        const data = await backendClient.get(
          '/quality',
          { page, limit, production: args.productionId },
          identity
        );
        const list = data?.qualityChecks || data?.checks || [];
        return {
          summary: `Retrieved ${list.length} quality history record(s).`,
          data,
        };
      })
  );
}
