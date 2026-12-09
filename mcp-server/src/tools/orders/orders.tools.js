import { assertSafeObjectId } from '../../services/backend-client.js';
import { ConflictError } from '../../utils/errors.js';
import { runAuthorizedTool } from '../../utils/mcp-helpers.js';
import { normalizePagination } from '../../utils/response.js';
import {
  emptyOptionalSchema,
  executeActionInputSchema,
  getOrderDetailsInputSchema,
  getOrdersInputSchema,
  paginatedStatusInputSchema,
  prepareOrderInputSchema,
  prepareOrderStatusInputSchema,
  prepareOrderUpdateInputSchema,
} from './orders.schemas.js';

export function registerOrderTools(server, services) {
  const { backendClient, confirmationService } = services;

  server.registerTool(
    'get_orders',
    {
      title: 'List Orders',
      description: 'Retrieve paginated customer orders with optional status, payment, customer, date, and search filters.',
      inputSchema: getOrdersInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_orders', ctx, services }, async (identity) => {
        const { page, limit } = normalizePagination(args);
        const data = await backendClient.get(
          '/orders',
          {
            page,
            limit,
            status: args.status,
            paymentStatus: args.paymentStatus,
            customer: args.customerId,
            search: args.search,
            startDate: args.startDate,
            endDate: args.endDate,
          },
          identity
        );
        return {
          summary: `Retrieved ${data?.orders?.length || 0} order(s) (page ${page}).`,
          data,
        };
      })
  );

  server.registerTool(
    'get_order_details',
    {
      title: 'Get Order Details',
      description: 'Fetch full details for a specific customer order including items and customer info.',
      inputSchema: getOrderDetailsInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_order_details', ctx, services }, async (identity) => {
        const id = assertSafeObjectId(args.orderId, 'orderId');
        const data = await backendClient.get(`/orders/${id}`, undefined, identity);
        return {
          summary: `Retrieved order ${data?.order?.orderNumber || id}.`,
          data,
        };
      })
  );

  server.registerTool(
    'get_pending_orders',
    {
      title: 'Get Pending Orders',
      description: 'Retrieve orders currently in Pending status.',
      inputSchema: paginatedStatusInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_pending_orders', ctx, services }, async (identity) => {
        const { page, limit } = normalizePagination(args);
        const data = await backendClient.get(
          '/orders',
          { page, limit, status: 'Pending', search: args.search },
          identity
        );
        return {
          summary: `Found ${data?.pagination?.total || data?.orders?.length || 0} pending order(s).`,
          data,
        };
      })
  );

  server.registerTool(
    'get_completed_orders',
    {
      title: 'Get Completed Orders',
      description: 'Retrieve orders in Completed or Delivered status.',
      inputSchema: paginatedStatusInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_completed_orders', ctx, services }, async (identity) => {
        const { page, limit } = normalizePagination(args);
        const [completed, delivered] = await Promise.all([
          backendClient.get('/orders', { page, limit, status: 'Completed', search: args.search }, identity),
          backendClient.get('/orders', { page, limit, status: 'Delivered', search: args.search }, identity),
        ]);
        const orders = [...(completed?.orders || []), ...(delivered?.orders || [])];
        return {
          summary: `Found ${orders.length} completed/delivered order(s).`,
          data: {
            orders,
            counts: {
              completed: completed?.pagination?.total || 0,
              delivered: delivered?.pagination?.total || 0,
            },
          },
        };
      })
  );

  server.registerTool(
    'get_cancelled_orders',
    {
      title: 'Get Cancelled Orders',
      description: 'Retrieve orders in Cancelled status.',
      inputSchema: paginatedStatusInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_cancelled_orders', ctx, services }, async (identity) => {
        const { page, limit } = normalizePagination(args);
        const data = await backendClient.get(
          '/orders',
          { page, limit, status: 'Cancelled', search: args.search },
          identity
        );
        return {
          summary: `Found ${data?.pagination?.total || data?.orders?.length || 0} cancelled order(s).`,
          data,
        };
      })
  );

  server.registerTool(
    'get_order_summary',
    {
      title: 'Get Order Summary',
      description: 'Summarize overall order volumes, status breakdown, and revenue.',
      inputSchema: emptyOptionalSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_order_summary', ctx, services }, async (identity) => {
        const [overview, sales, pending, completed, cancelled] = await Promise.all([
          backendClient.get('/dashboard/overview', undefined, identity),
          backendClient.get('/dashboard/sales', undefined, identity),
          backendClient.get('/orders', { page: 1, limit: 1, status: 'Pending' }, identity),
          backendClient.get('/orders', { page: 1, limit: 1, status: 'Completed' }, identity),
          backendClient.get('/orders', { page: 1, limit: 1, status: 'Cancelled' }, identity),
        ]);
        const summaryData = {
          overview: overview?.overview || overview?.kpis || {},
          orderStatusBreakdown: sales?.orderStatusBreakdown || overview?.orderStatusCounts || [],
          pendingCount: pending?.pagination?.total || 0,
          completedCount: completed?.pagination?.total || 0,
          cancelledCount: cancelled?.pagination?.total || 0,
          recentOrders: overview?.recentOrders || [],
        };
        return {
          summary: 'Generated order summary and status breakdown.',
          data: summaryData,
        };
      })
  );

  server.registerTool(
    'prepare_order',
    {
      title: 'Prepare New Order',
      description:
        'Stage 1 of order creation: validate customer and items, calculate preview, and create a pending actionId requiring trusted human approval before calling execute_order.',
      inputSchema: prepareOrderInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: false, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'prepare_order', ctx, services }, async (identity) => {
        const customerId = assertSafeObjectId(args.customerId, 'customerId');
        const customerResp = await backendClient.get(`/customers/${customerId}`, undefined, identity);
        const mappedItems = args.items.map((item) => ({
          product: assertSafeObjectId(item.productId, 'productId'),
          quantity: item.quantity,
        }));

        const payload = {
          customer: customerId,
          items: mappedItems,
          expectedDeliveryDate: args.expectedDeliveryDate,
          priority: args.priority || 'Normal',
          paymentStatus: args.paymentStatus || 'Unpaid',
          notes: args.notes || '',
        };

        const staged = confirmationService.prepareAction(
          {
            actionType: 'create_order',
            payload,
            preview: {
              customerName: customerResp?.customer?.name || customerId,
              itemCount: mappedItems.length,
              expectedDeliveryDate: args.expectedDeliveryDate,
              priority: payload.priority,
            },
            summary: `Create order for ${customerResp?.customer?.name || customerId} (${mappedItems.length} line item(s))`,
          },
          identity
        );

        return {
          summary: `Prepared order action ${staged.actionId}. Trusted human approval is required at /approvals/${staged.actionId}/approve before calling execute_order.`,
          data: { confirmation: staged },
          actionId: staged.actionId,
        };
      })
  );

  server.registerTool(
    'execute_order',
    {
      title: 'Execute Approved Order',
      description:
        'Stage 2 of order creation: execute a previously prepared and human-approved order actionId once.',
      inputSchema: executeActionInputSchema,
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'execute_order', ctx, services }, async (identity) => {
        const action = confirmationService.beginExecution(args.actionId, 'create_order', identity);
        try {
          // Revalidate customer still exists immediately prior to execution
          await backendClient.get(`/customers/${action.payload.customer}`, undefined, identity);
          const result = await backendClient.post(
            '/orders',
            { ...action.payload, clientRequestId: action.idempotencyKey },
            identity
          );
          confirmationService.completeExecution(action.actionId, result);
          return {
            summary: `Executed approved order action ${action.actionId} -> ${result?.order?.orderNumber || 'Created'}.`,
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
    'prepare_order_update',
    {
      title: 'Prepare Order Update',
      description:
        'Stage 1 of order modification: prepare an update to an existing order and return an actionId requiring trusted approval.',
      inputSchema: prepareOrderUpdateInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: false, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'prepare_order_update', ctx, services }, async (identity) => {
        const orderId = assertSafeObjectId(args.orderId, 'orderId');
        const current = await backendClient.get(`/orders/${orderId}`, undefined, identity);
        const existingOrder = current?.order;

        const payload = {
          orderId,
          body: {
            customer: args.customerId || existingOrder?.customer?._id || existingOrder?.customer,
            items: args.items
              ? args.items.map((i) => ({ product: i.productId, quantity: i.quantity }))
              : (existingOrder?.items || []).map((i) => ({
                  product: i.product?._id || i.product,
                  quantity: i.quantity,
                })),
            expectedDeliveryDate:
              args.expectedDeliveryDate || existingOrder?.expectedDeliveryDate,
            priority: args.priority || existingOrder?.priority || 'Normal',
            paymentStatus: args.paymentStatus || existingOrder?.paymentStatus || 'Unpaid',
            notes: args.notes !== undefined ? args.notes : existingOrder?.notes || '',
          },
        };

        const staged = confirmationService.prepareAction(
          {
            actionType: 'update_order',
            payload,
            preview: { orderId, orderNumber: existingOrder?.orderNumber, changes: args },
            summary: `Update order ${existingOrder?.orderNumber || orderId}`,
          },
          identity
        );

        return {
          summary: `Prepared order update ${staged.actionId}. Approve before calling execute_order_update.`,
          data: { confirmation: staged },
          actionId: staged.actionId,
        };
      })
  );

  server.registerTool(
    'execute_order_update',
    {
      title: 'Execute Approved Order Update',
      description: 'Stage 2 of order modification: execute a human-approved order update actionId.',
      inputSchema: executeActionInputSchema,
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'execute_order_update', ctx, services }, async (identity) => {
        const action = confirmationService.beginExecution(args.actionId, 'update_order', identity);
        try {
          const current = await backendClient.get(
            `/orders/${action.payload.orderId}`,
            undefined,
            identity
          );
          if (['Cancelled', 'Delivered', 'Completed', 'Shipped'].includes(current?.order?.status)) {
            throw new ConflictError(
              `Order is now in '${current.order.status}' status and can no longer be modified.`
            );
          }
          const result = await backendClient.put(
            `/orders/${action.payload.orderId}`,
            action.payload.body,
            identity
          );
          confirmationService.completeExecution(action.actionId, result);
          return {
            summary: `Executed order update ${action.actionId}.`,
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
    'prepare_order_status_update',
    {
      title: 'Prepare Order Status Update',
      description:
        'Stage 1 of order status transition (including cancellation): prepare an approval actionId before executing.',
      inputSchema: prepareOrderStatusInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: false, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'prepare_order_status_update', ctx, services }, async (identity) => {
        const orderId = assertSafeObjectId(args.orderId, 'orderId');
        const current = await backendClient.get(`/orders/${orderId}`, undefined, identity);
        const existingOrder = current?.order;

        const staged = confirmationService.prepareAction(
          {
            actionType: 'update_order_status',
            payload: {
              orderId,
              body: {
                status: args.status,
                ...(args.paymentStatus ? { paymentStatus: args.paymentStatus } : {}),
                ...(args.notes !== undefined ? { notes: args.notes } : {}),
              },
            },
            preview: {
              orderId,
              orderNumber: existingOrder?.orderNumber,
              fromStatus: existingOrder?.status,
              toStatus: args.status,
            },
            summary: `Change order ${existingOrder?.orderNumber || orderId} status to ${args.status}`,
          },
          identity
        );

        return {
          summary: `Prepared order status change ${staged.actionId}. Approve before calling execute_order_status_update.`,
          data: { confirmation: staged },
          actionId: staged.actionId,
        };
      })
  );

  server.registerTool(
    'execute_order_status_update',
    {
      title: 'Execute Approved Order Status Update',
      description: 'Stage 2 of order status transition: execute an approved status update actionId.',
      inputSchema: executeActionInputSchema,
      annotations: { destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'execute_order_status_update', ctx, services }, async (identity) => {
        const action = confirmationService.beginExecution(
          args.actionId,
          'update_order_status',
          identity
        );
        try {
          const current = await backendClient.get(
            `/orders/${action.payload.orderId}`,
            undefined,
            identity
          );
          if (
            action.preview?.fromStatus &&
            current?.order?.status &&
            current.order.status !== action.preview.fromStatus
          ) {
            throw new ConflictError(
              `Order status changed from '${action.preview.fromStatus}' to '${current.order.status}' while awaiting approval. Re-prepare the status transition.`
            );
          }
          const result = await backendClient.patch(
            `/orders/${action.payload.orderId}/status`,
            action.payload.body,
            identity
          );
          confirmationService.completeExecution(action.actionId, result);
          return {
            summary: `Executed status transition ${action.actionId} -> ${action.payload.body.status}.`,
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
