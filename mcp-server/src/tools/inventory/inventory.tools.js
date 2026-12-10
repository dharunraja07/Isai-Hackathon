import { z } from 'zod';
import { assertSafeObjectId } from '../../services/backend-client.js';
import { ConflictError } from '../../utils/errors.js';
import { runAuthorizedTool } from '../../utils/mcp-helpers.js';
import { normalizePagination } from '../../utils/response.js';
import {
  executeStockAdjustmentInputSchema,
  getInventoryInputSchema,
  getMaterialDetailsInputSchema,
  getStockMovementsInputSchema,
  prepareStockAdjustmentInputSchema,
} from './inventory.schemas.js';

export function registerInventoryTools(server, services) {
  const { backendClient, confirmationService } = services;

  server.registerTool(
    'get_inventory',
    {
      title: 'List Raw Material Inventory',
      description: 'List raw materials with current stock levels, unit costs, categories, and valuation summary.',
      inputSchema: getInventoryInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_inventory', ctx, services }, async (identity) => {
        const { page, limit } = normalizePagination(args);
        const data = await backendClient.get(
          '/materials',
          {
            page,
            limit,
            category: args.category,
            lowStock: args.lowStockOnly ? 'true' : undefined,
            search: args.search,
          },
          identity
        );
        return {
          summary: `Retrieved ${data?.materials?.length || 0} raw material record(s).`,
          data,
        };
      })
  );

  server.registerTool(
    'get_inventory_details',
    {
      title: 'Get Raw Material Details',
      description: 'Get details and recent stock movements for a specific raw material by ID.',
      inputSchema: getMaterialDetailsInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_inventory_details', ctx, services }, async (identity) => {
        const id = assertSafeObjectId(args.materialId, 'materialId');
        const data = await backendClient.get(`/materials/${id}`, undefined, identity);
        return {
          summary: `Retrieved material ${data?.material?.name || id} (available: ${data?.material?.availableStock ?? 'N/A'}).`,
          data,
        };
      })
  );

  server.registerTool(
    'get_low_stock_items',
    {
      title: 'Get Low Stock Items',
      description: 'Return raw materials whose available stock is at or below minimum reorder threshold.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_low_stock_items', ctx, services }, async (identity) => {
        const data = await backendClient.get('/materials/low-stock', undefined, identity);
        return {
          summary: `Found ${data?.count ?? data?.materials?.length ?? 0} low-stock raw material(s).`,
          data,
        };
      })
  );

  server.registerTool(
    'get_out_of_stock_items',
    {
      title: 'Get Out of Stock Items',
      description: 'Return raw materials whose available stock has reached zero.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_out_of_stock_items', ctx, services }, async (identity) => {
        const data = await backendClient.get('/materials/low-stock', undefined, identity);
        const outOfStock = (data?.materials || []).filter((m) => Number(m.availableStock) <= 0);
        return {
          summary: `Found ${outOfStock.length} out-of-stock raw material(s).`,
          data: { materials: outOfStock, count: outOfStock.length },
        };
      })
  );

  server.registerTool(
    'get_stock_movements',
    {
      title: 'Get Stock Movements',
      description: 'Retrieve audited stock movement ledger entries filtered by material, movement type, or reference source.',
      inputSchema: getStockMovementsInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_stock_movements', ctx, services }, async (identity) => {
        const { page, limit } = normalizePagination(args);
        const normalizedMovement = args.type ? args.type.toUpperCase() : undefined;
        const data = await backendClient.get(
          '/stock-movements',
          {
            page,
            limit,
            material: args.materialId,
            movementType: normalizedMovement,
            referenceType: args.referenceType,
          },
          identity
        );
        return {
          summary: `Retrieved ${data?.movements?.length || 0} stock movement entry(ies).`,
          data,
        };
      })
  );

  server.registerTool(
    'get_inventory_summary',
    {
      title: 'Get Inventory Summary',
      description: 'Return overall inventory valuation, category breakdown, and low-stock alert summary.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_inventory_summary', ctx, services }, async (identity) => {
        const [materialsPage, lowStock] = await Promise.all([
          backendClient.get('/materials', { page: 1, limit: 1 }, identity),
          backendClient.get('/materials/low-stock', undefined, identity),
        ]);
        const outOfStockCount = (lowStock?.materials || []).filter(
          (m) => Number(m.availableStock) <= 0
        ).length;
        return {
          summary: 'Generated raw material inventory valuation and stock health summary.',
          data: {
            summary: {
              ...(materialsPage?.summary || {}),
              outOfStockCount,
            },
            categories: materialsPage?.categories || [],
            lowStockMaterials: lowStock?.materials || [],
          },
        };
      })
  );

  server.registerTool(
    'prepare_stock_adjustment',
    {
      title: 'Prepare Stock Adjustment',
      description:
        'Stage 1 of inventory adjustment: validate material and adjustment details and create a pending actionId.',
      inputSchema: prepareStockAdjustmentInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: false, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'prepare_stock_adjustment', ctx, services }, async (identity) => {
        const materialId = assertSafeObjectId(args.materialId, 'materialId');
        const detail = await backendClient.get(`/materials/${materialId}`, undefined, identity);
        const mat = detail?.material;
        const movementType = args.type.toUpperCase();

        const staged = confirmationService.prepareAction(
          {
            actionType: 'adjust_stock',
            payload: {
              materialId,
              body: {
                movementType,
                quantity: args.quantity,
                reason: args.notes,
              },
            },
            preview: {
              materialName: mat?.name || materialId,
              unit: mat?.unit,
              currentStock: mat?.availableStock,
              adjustmentType: movementType,
              quantity: args.quantity,
              notes: args.notes,
            },
            summary: `${movementType} ${args.quantity} ${mat?.unit || 'units'} for ${mat?.name || materialId}`,
          },
          identity
        );

        return {
          summary: `Prepared stock adjustment ${staged.actionId}. Confirm with the user before calling execute_stock_adjustment.`,
          data: { confirmation: staged },
          actionId: staged.actionId,
        };
      })
  );

  server.registerTool(
    'execute_stock_adjustment',
    {
      title: 'Execute Approved Stock Adjustment',
      description: 'Stage 2 of inventory adjustment: apply an approved stock adjustment actionId.',
      inputSchema: executeStockAdjustmentInputSchema,
      annotations: { destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'execute_stock_adjustment', ctx, services }, async (identity) => {
        const action = confirmationService.beginExecution(
          args.actionId,
          'adjust_stock',
          identity
        );
        try {
          const live = await backendClient.get(
            `/materials/${action.payload.materialId}`,
            undefined,
            identity
          );
          if (
            action.payload.body.movementType === 'OUT' &&
            Number(live?.material?.availableStock ?? 0) < Number(action.payload.body.quantity)
          ) {
            throw new ConflictError(
              `Insufficient stock to deduct ${action.payload.body.quantity}: only ${live?.material?.availableStock ?? 0} available.`
            );
          }
          const result = await backendClient.post(
            `/materials/${action.payload.materialId}/adjust`,
            action.payload.body,
            identity
          );
          confirmationService.completeExecution(action.actionId, result);
          return {
            summary: `Executed stock adjustment ${action.actionId}.`,
            data: result,
            actionId: action.actionId,
          };
        } catch (err) {
          confirmationService.abortExecution(action.actionId);
          throw err;
        }
      })
  );
}
