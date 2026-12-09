import { z } from 'zod';
import { assertSafeObjectId } from '../../services/backend-client.js';
import { runAuthorizedTool } from '../../utils/mcp-helpers.js';
import { normalizePagination } from '../../utils/response.js';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character ObjectId');

export function registerSupplierTools(server, services) {
  const { backendClient } = services;

  server.registerTool(
    'get_suppliers',
    {
      title: 'List Suppliers',
      description: 'List raw material suppliers with contact details and supplied materials.',
      inputSchema: z.object({
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(50).optional(),
        search: z.string().trim().max(100).optional(),
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_suppliers', ctx, services }, async (identity) => {
        const { page, limit } = normalizePagination(args);
        const data = await backendClient.get(
          '/suppliers',
          { page, limit, search: args.search },
          identity
        );
        return {
          summary: `Retrieved ${data?.suppliers?.length || 0} supplier(s).`,
          data,
        };
      })
  );

  server.registerTool(
    'get_supplier_details',
    {
      title: 'Get Supplier Details',
      description: 'Fetch detailed profile and historical purchase orders for a supplier.',
      inputSchema: z.object({ supplierId: objectIdSchema }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_supplier_details', ctx, services }, async (identity) => {
        const id = assertSafeObjectId(args.supplierId, 'supplierId');
        const data = await backendClient.get(`/suppliers/${id}`, undefined, identity);
        return {
          summary: `Retrieved supplier ${data?.supplier?.name || id}.`,
          data,
        };
      })
  );
}
