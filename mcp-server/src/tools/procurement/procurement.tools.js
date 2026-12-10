import { z } from 'zod';
import { assertSafeObjectId } from '../../services/backend-client.js';
import { ConflictError } from '../../utils/errors.js';
import { runAuthorizedTool } from '../../utils/mcp-helpers.js';
import { normalizePagination } from '../../utils/response.js';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Must be a valid 24-character ObjectId');

export function registerProcurementTools(server, services) {
  const { backendClient, confirmationService } = services;

  server.registerTool(
    'get_purchase_orders',
    {
      title: 'List Purchase Orders',
      description: 'List supplier purchase orders filtered by status, supplier, or search string.',
      inputSchema: z.object({
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(1).max(50).optional(),
        status: z.enum(['Pending', 'Ordered', 'Partially Received', 'Received', 'Cancelled']).optional(),
        supplierId: objectIdSchema.optional(),
        search: z.string().trim().max(100).optional(),
      }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_purchase_orders', ctx, services }, async (identity) => {
        const { page, limit } = normalizePagination(args);
        const data = await backendClient.get(
          '/purchase-orders',
          { page, limit, status: args.status, supplier: args.supplierId, search: args.search },
          identity
        );
        return {
          summary: `Retrieved ${data?.purchaseOrders?.length || 0} purchase order(s).`,
          data,
        };
      })
  );

  server.registerTool(
    'get_purchase_order_details',
    {
      title: 'Get Purchase Order Details',
      description: 'Retrieve line items, supplier details, and receipt history for a purchase order.',
      inputSchema: z.object({ purchaseOrderId: objectIdSchema }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_purchase_order_details', ctx, services }, async (identity) => {
        const id = assertSafeObjectId(args.purchaseOrderId, 'purchaseOrderId');
        const data = await backendClient.get(`/purchase-orders/${id}`, undefined, identity);
        return {
          summary: `Retrieved purchase order ${data?.purchaseOrder?.poNumber || id}.`,
          data,
        };
      })
  );

  server.registerTool(
    'get_pending_purchase_orders',
    {
      title: 'Get Pending Purchase Orders',
      description: 'List purchase orders awaiting delivery (Pending, Ordered, or Partially Received).',
      inputSchema: z.object({ limit: z.number().int().min(1).max(50).optional() }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_pending_purchase_orders', ctx, services }, async (identity) => {
        const limit = args.limit || 20;
        const [pending, ordered, partial] = await Promise.all([
          backendClient.get('/purchase-orders', { page: 1, limit, status: 'Pending' }, identity),
          backendClient.get('/purchase-orders', { page: 1, limit, status: 'Ordered' }, identity),
          backendClient.get(
            '/purchase-orders',
            { page: 1, limit, status: 'Partially Received' },
            identity
          ),
        ]);
        const purchaseOrders = [
          ...(pending?.purchaseOrders || []),
          ...(ordered?.purchaseOrders || []),
          ...(partial?.purchaseOrders || []),
        ];
        return {
          summary: `Found ${purchaseOrders.length} open/pending purchase order(s).`,
          data: { purchaseOrders },
        };
      })
  );

  server.registerTool(
    'prepare_purchase_order',
    {
      title: 'Prepare Purchase Order',
      description:
        'Stage 1 of raw material procurement: validate supplier and materials, return actionId requiring user confirmation.',
      inputSchema: z.object({
        supplierId: objectIdSchema,
        items: z
          .array(
            z.object({
              materialId: objectIdSchema,
              quantity: z.number().positive(),
              unitCost: z.number().nonnegative().optional(),
            })
          )
          .min(1),
        expectedDeliveryDate: z.string().trim().min(4).max(40),
        status: z.enum(['Pending', 'Ordered']).optional(),
        notes: z.string().trim().max(500).optional(),
      }),
      annotations: { readOnlyHint: true, idempotentHint: false, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'prepare_purchase_order', ctx, services }, async (identity) => {
        const supplierId = assertSafeObjectId(args.supplierId, 'supplierId');
        const supResp = await backendClient.get(`/suppliers/${supplierId}`, undefined, identity);

        const mappedItems = args.items.map((item) => ({
          material: assertSafeObjectId(item.materialId, 'materialId'),
          quantity: item.quantity,
          ...(item.unitCost !== undefined ? { unitCost: item.unitCost } : {}),
        }));

        const payload = {
          supplier: supplierId,
          items: mappedItems,
          expectedDeliveryDate: args.expectedDeliveryDate,
          status: args.status || 'Ordered',
          notes: args.notes || '',
        };

        const staged = confirmationService.prepareAction(
          {
            actionType: 'create_purchase_order',
            payload,
            preview: {
              supplierName: supResp?.supplier?.name || supplierId,
              itemCount: mappedItems.length,
              expectedDeliveryDate: args.expectedDeliveryDate,
            },
            summary: `Create purchase order from ${supResp?.supplier?.name || supplierId} (${mappedItems.length} item(s))`,
          },
          identity
        );

        return {
          summary: `Prepared purchase order ${staged.actionId}. Confirm with the user before calling execute_purchase_order.`,
          data: { confirmation: staged },
          actionId: staged.actionId,
        };
      })
  );

  server.registerTool(
    'execute_purchase_order',
    {
      title: 'Execute Approved Purchase Order',
      description: 'Stage 2 of procurement: create a purchase order after user confirmation.',
      inputSchema: z.object({ actionId: z.string().trim().min(8).max(80) }),
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'execute_purchase_order', ctx, services }, async (identity) => {
        const action = confirmationService.beginExecution(
          args.actionId,
          'create_purchase_order',
          identity
        );
        try {
          await backendClient.get(`/suppliers/${action.payload.supplier}`, undefined, identity);
          const result = await backendClient.post(
            '/purchase-orders',
            { ...action.payload, clientRequestId: action.idempotencyKey },
            identity
          );
          confirmationService.completeExecution(action.actionId, result);
          return {
            summary: `Executed purchase order ${action.actionId} -> ${result?.purchaseOrder?.poNumber || 'Created'}.`,
            data: result,
            actionId: action.actionId,
          };
        } catch (err) {
          confirmationService.abortExecution(action.actionId);
          throw err;
        }
      })
  );

  server.registerTool(
    'prepare_purchase_order_status_update',
    {
      title: 'Prepare Purchase Order Status Update',
      description: 'Stage 1 of purchase order status update: create a pending actionId.',
      inputSchema: z.object({
        purchaseOrderId: objectIdSchema,
        status: z.enum(['Pending', 'Ordered', 'Cancelled']),
      }),
      annotations: { readOnlyHint: true, idempotentHint: false, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool(
        { name: 'prepare_purchase_order_status_update', ctx, services },
        async (identity) => {
          const id = assertSafeObjectId(args.purchaseOrderId, 'purchaseOrderId');
          const poResp = await backendClient.get(`/purchase-orders/${id}`, undefined, identity);

          const staged = confirmationService.prepareAction(
            {
              actionType: 'update_purchase_order_status',
              payload: { purchaseOrderId: id, body: { status: args.status } },
              preview: {
                poNumber: poResp?.purchaseOrder?.poNumber || id,
                fromStatus: poResp?.purchaseOrder?.status,
                toStatus: args.status,
              },
              summary: `Update PO ${poResp?.purchaseOrder?.poNumber || id} status to ${args.status}`,
            },
            identity
          );

          return {
            summary: `Prepared PO status update ${staged.actionId}. Confirm with the user before calling execute_purchase_order_status_update.`,
            data: { confirmation: staged },
            actionId: staged.actionId,
          };
        }
      )
  );

  server.registerTool(
    'execute_purchase_order_status_update',
    {
      title: 'Execute Approved Purchase Order Status Update',
      description: 'Stage 2 of purchase order status update: apply approved status transition.',
      inputSchema: z.object({ actionId: z.string().trim().min(8).max(80) }),
      annotations: { destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool(
        { name: 'execute_purchase_order_status_update', ctx, services },
        async (identity) => {
          const action = confirmationService.beginExecution(
            args.actionId,
            'update_purchase_order_status',
            identity
          );
          try {
            const current = await backendClient.get(
              `/purchase-orders/${action.payload.purchaseOrderId}`,
              undefined,
              identity
            );
            if (
              action.preview?.fromStatus &&
              current?.purchaseOrder?.status &&
              current.purchaseOrder.status !== action.preview.fromStatus
            ) {
              throw new ConflictError(
                `PO status changed from '${action.preview.fromStatus}' to '${current.purchaseOrder.status}' while awaiting approval.`
              );
            }
            const result = await backendClient.patch(
              `/purchase-orders/${action.payload.purchaseOrderId}/status`,
              action.payload.body,
              identity
            );
            confirmationService.completeExecution(action.actionId, result);
            return {
              summary: `Executed PO status update ${action.actionId}.`,
              data: result,
              actionId: action.actionId,
            };
          } catch (err) {
            confirmationService.abortExecution(action.actionId);
            throw err;
          }
        }
      )
  );
}
