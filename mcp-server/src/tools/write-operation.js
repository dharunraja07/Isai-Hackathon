import { z } from 'zod';
import { runAuthorizedTool } from '../utils/mcp-helpers.js';

export const executeActionSchema = z.object({
  actionId: z.string().trim().min(8).max(80),
});

/**
 * Registers a matched prepare_<name> / execute_<name> pair implementing the
 * two-stage confirmation workflow:
 *   prepare  -> validates + previews, stores a pending action (no ERP write)
 *   (chat mode: the user confirms in the conversation; browser mode: approves on /approve/:actionId)
 *   execute  -> single-use; performs the ERP call as the verified user.
 *
 * spec.build(args, identity, services) returns:
 *   { method, path, body?, preview, summary }
 * and may do read-only pre-flight validation against the ERP backend.
 */
export function registerWriteOperation(server, services, spec) {
  const { backendClient, confirmationService } = services;
  const prepareName = `prepare_${spec.name}`;
  const executeName = `execute_${spec.name}`;
  const actionType = spec.name;

  server.registerTool(
    prepareName,
    {
      title: `Prepare: ${spec.title}`,
      description: `Stage 1 — ${spec.description} Validates input and returns a preview + actionId. Nothing is changed until the user confirms in the chat and ${executeName} is called.`,
      inputSchema: spec.inputSchema,
      annotations: { readOnlyHint: true, idempotentHint: false, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: prepareName, ctx, services }, async (identity) => {
        const built = await spec.build(args, identity, services);
        const staged = confirmationService.prepareAction(
          {
            actionType,
            payload: { method: built.method, path: built.path, body: built.body ?? null },
            preview: built.preview,
            summary: built.summary,
          },
          identity
        );
        return {
          summary: `Prepared '${built.summary}'. ${staged.approvalUrl ? `A human must approve it at ${staged.approvalUrl} before you call ${executeName}.` : `Confirm with the user in the chat before you call ${executeName}.`}`,
          data: { confirmation: staged },
          actionId: staged.actionId,
        };
      })
  );

  server.registerTool(
    executeName,
    {
      title: `Execute: ${spec.title}`,
      description: `Stage 2 — execute the previously prepared and user-confirmed '${spec.title}' action. Single-use.`,
      inputSchema: executeActionSchema,
      annotations: {
        destructiveHint: Boolean(spec.destructive),
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: executeName, ctx, services }, async (identity) => {
        const action = confirmationService.beginExecution(args.actionId, actionType, identity);
        try {
          const { method, path, body } = action.payload;
          const verb = method.toLowerCase();
          const result =
            verb === 'delete'
              ? await backendClient.delete(path, identity)
              : await backendClient[verb](path, body, identity);
          confirmationService.completeExecution(action.actionId, result);
          return {
            summary: `Executed approved action ${action.actionId} (${action.summary}).`,
            data: { result },
            actionId: action.actionId,
          };
        } catch (err) {
          confirmationService.abortExecution(action.actionId);
          throw err;
        }
      })
  );
}
