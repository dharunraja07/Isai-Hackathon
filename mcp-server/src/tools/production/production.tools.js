import { z } from 'zod';
import { assertSafeObjectId } from '../../services/backend-client.js';
import { ConflictError } from '../../utils/errors.js';
import { runAuthorizedTool } from '../../utils/mcp-helpers.js';
import { normalizePagination } from '../../utils/response.js';
import {
  executeProductionActionInputSchema,
  getProductionDetailsInputSchema,
  getProductionStatusInputSchema,
  prepareProductionStatusInputSchema,
  prepareWorkAssignmentInputSchema,
} from './production.schemas.js';

export function registerProductionTools(server, services) {
  const { backendClient, confirmationService } = services;

  server.registerTool(
    'get_production_status',
    {
      title: 'List Production Plans',
      description: 'Retrieve production plans filtered by status or search term.',
      inputSchema: getProductionStatusInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_production_status', ctx, services }, async (identity) => {
        const { page, limit } = normalizePagination(args);
        const data = await backendClient.get(
          '/productions',
          { page, limit, status: args.status, search: args.search },
          identity
        );
        return {
          summary: `Retrieved ${data?.productions?.length || 0} production plan(s).`,
          data,
        };
      })
  );

  server.registerTool(
    'get_production_details',
    {
      title: 'Get Production Plan Details',
      description: 'Fetch detailed material requirements, assignments, and progress for a production plan.',
      inputSchema: getProductionDetailsInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_production_details', ctx, services }, async (identity) => {
        const id = assertSafeObjectId(args.productionId, 'productionId');
        const data = await backendClient.get(`/productions/${id}`, undefined, identity);
        return {
          summary: `Retrieved production plan ${data?.production?.planNumber || id}.`,
          data,
        };
      })
  );

  server.registerTool(
    'get_production_summary',
    {
      title: 'Get Production Summary',
      description: 'Summarize counts and completion metrics across all production stages.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_production_summary', ctx, services }, async (identity) => {
        const data = await backendClient.get('/productions', { page: 1, limit: 50 }, identity);
        const plans = data?.productions || [];
        const statusCounts = {};
        let totalPlanned = 0;
        let totalCompleted = 0;

        for (const p of plans) {
          statusCounts[p.status] = (statusCounts[p.status] || 0) + 1;
          totalPlanned += Number(p.plannedQuantity || 0);
          totalCompleted += Number(p.completedQuantity || 0);
        }

        return {
          summary: `Summarized ${plans.length} production plan(s).`,
          data: {
            totalPlans: data?.pagination?.total || plans.length,
            statusCounts,
            totalPlanned,
            totalCompleted,
            completionRatePct:
              totalPlanned > 0 ? Number(((totalCompleted / totalPlanned) * 100).toFixed(1)) : 0,
          },
        };
      })
  );

  server.registerTool(
    'get_pending_production',
    {
      title: 'Get Pending Production Plans',
      description: 'List production plans currently Planned, Materials Pending, or Ready.',
      inputSchema: z.object({ limit: z.number().int().min(1).max(50).optional() }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_pending_production', ctx, services }, async (identity) => {
        const limit = args.limit || 20;
        const [planned, materialsPending, ready] = await Promise.all([
          backendClient.get('/productions', { page: 1, limit, status: 'Planned' }, identity),
          backendClient.get('/productions', { page: 1, limit, status: 'Materials Pending' }, identity),
          backendClient.get('/productions', { page: 1, limit, status: 'Ready' }, identity),
        ]);
        const productions = [
          ...(planned?.productions || []),
          ...(materialsPending?.productions || []),
          ...(ready?.productions || []),
        ];
        return {
          summary: `Found ${productions.length} pending production plan(s).`,
          data: { productions },
        };
      })
  );

  server.registerTool(
    'get_delayed_production',
    {
      title: 'Get Delayed Production Plans',
      description: 'Identify active production plans whose expected end date has already passed.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_delayed_production', ctx, services }, async (identity) => {
        const data = await backendClient.get('/productions', { page: 1, limit: 50 }, identity);
        const now = Date.now();
        const delayed = (data?.productions || []).filter((p) => {
          if (p.status === 'Completed' || p.status === 'Cancelled') return false;
          if (!p.expectedEndDate) return false;
          return new Date(p.expectedEndDate).getTime() < now;
        });

        return {
          summary: `Found ${delayed.length} delayed production plan(s).`,
          data: { productions: delayed, count: delayed.length },
        };
      })
  );

  server.registerTool(
    'prepare_work_assignment',
    {
      title: 'Prepare Work Assignment',
      description:
        'Stage 1 of artisan task assignment: validate production plan and artisan, create pending actionId requiring user confirmation.',
      inputSchema: prepareWorkAssignmentInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: false, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'prepare_work_assignment', ctx, services }, async (identity) => {
        const productionId = assertSafeObjectId(args.productionId, 'productionId');
        const artisanId = assertSafeObjectId(args.artisanId, 'artisanId');
        const [prodResp, artResp] = await Promise.all([
          backendClient.get(`/productions/${productionId}`, undefined, identity),
          backendClient.get(`/artisans/${artisanId}`, undefined, identity),
        ]);

        const payload = {
          production: productionId,
          artisan: artisanId,
          assignedQuantity: args.assignedQuantity,
          ratePerUnit: args.ratePerUnit,
          workDescription: args.workDescription || '',
          notes: args.notes || '',
        };

        const staged = confirmationService.prepareAction(
          {
            actionType: 'create_work_assignment',
            payload,
            preview: {
              planNumber: prodResp?.production?.planNumber || productionId,
              artisanName: artResp?.artisan?.name || artisanId,
              assignedQuantity: args.assignedQuantity,
              ratePerUnit: args.ratePerUnit,
            },
            summary: `Assign ${args.assignedQuantity} units on ${prodResp?.production?.planNumber || productionId} to ${artResp?.artisan?.name || artisanId}`,
          },
          identity
        );

        return {
          summary: `Prepared work assignment ${staged.actionId}. Confirm with the user before calling execute_work_assignment.`,
          data: { confirmation: staged },
          actionId: staged.actionId,
        };
      })
  );

  server.registerTool(
    'execute_work_assignment',
    {
      title: 'Execute Approved Work Assignment',
      description: 'Stage 2 of artisan task assignment: execute human-approved work assignment actionId.',
      inputSchema: executeProductionActionInputSchema,
      annotations: { destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'execute_work_assignment', ctx, services }, async (identity) => {
        const action = confirmationService.beginExecution(
          args.actionId,
          'create_work_assignment',
          identity
        );
        try {
          const [prodResp, artResp] = await Promise.all([
            backendClient.get(`/productions/${action.payload.production}`, undefined, identity),
            backendClient.get(`/artisans/${action.payload.artisan}`, undefined, identity),
          ]);
          if (['Completed', 'Cancelled'].includes(prodResp?.production?.status)) {
            throw new ConflictError(
              `Production plan is '${prodResp.production.status}' and cannot receive new assignments.`
            );
          }
          if (artResp?.artisan?.isActive === false) {
            throw new ConflictError('Selected artisan is inactive and cannot be assigned work.');
          }
          const result = await backendClient.post('/assignments', action.payload, identity);
          confirmationService.completeExecution(action.actionId, result);
          return {
            summary: `Executed work assignment ${action.actionId}.`,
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
    'prepare_production_status_update',
    {
      title: 'Prepare Production Status Update',
      description:
        'Stage 1 of production stage transition: validate plan and create an actionId, confirm with the user, then execute.',
      inputSchema: prepareProductionStatusInputSchema,
      annotations: { readOnlyHint: true, idempotentHint: false, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool(
        { name: 'prepare_production_status_update', ctx, services },
        async (identity) => {
          const productionId = assertSafeObjectId(args.productionId, 'productionId');
          const prodResp = await backendClient.get(`/productions/${productionId}`, undefined, identity);
          const current = prodResp?.production;

          const staged = confirmationService.prepareAction(
            {
              actionType: 'update_production_status',
              payload: {
                productionId,
                body: {
                  status: args.status,
                  ...(args.notes !== undefined ? { note: args.notes } : {}),
                },
              },
              preview: {
                productionId,
                planNumber: current?.planNumber,
                fromStatus: current?.status,
                toStatus: args.status,
              },
              summary: `Transition production plan ${current?.planNumber || productionId} to ${args.status}`,
            },
            identity
          );

          return {
            summary: `Prepared production status update ${staged.actionId}. Confirm with the user before calling execute_production_status_update.`,
            data: { confirmation: staged },
            actionId: staged.actionId,
          };
        }
      )
  );

  server.registerTool(
    'execute_production_status_update',
    {
      title: 'Execute Approved Production Status Update',
      description: 'Stage 2 of production stage transition: apply approved status update actionId.',
      inputSchema: executeProductionActionInputSchema,
      annotations: { destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool(
        { name: 'execute_production_status_update', ctx, services },
        async (identity) => {
          const action = confirmationService.beginExecution(
            args.actionId,
            'update_production_status',
            identity
          );
          try {
            const current = await backendClient.get(
              `/productions/${action.payload.productionId}`,
              undefined,
              identity
            );
            if (
              action.preview?.fromStatus &&
              current?.production?.status &&
              current.production.status !== action.preview.fromStatus
            ) {
              throw new ConflictError(
                `Production status changed from '${action.preview.fromStatus}' to '${current.production.status}' while awaiting approval.`
              );
            }
            const result = await backendClient.patch(
              `/productions/${action.payload.productionId}/status`,
              action.payload.body,
              identity
            );
            confirmationService.completeExecution(action.actionId, result);
            return {
              summary: `Executed production status update ${action.actionId}.`,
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
