import { extractIdentity } from '../auth/identity-context.js';
import {
  authorizePrompt,
  authorizeResource,
  authorizeTool,
} from '../auth/authorization.js';
import { errorToolResult, successToolResult } from './response.js';

export async function runAuthorizedTool({ name, ctx, services, targetContext }, fn) {
  const startedAt = Date.now();
  let identity = null;

  try {
    identity = extractIdentity(ctx, services.config, {
      allowStdioFallback: Boolean(services.allowStdioFallback),
    });
    authorizeTool(identity, name, targetContext);

    let { summary, data, actionId } = await fn(identity);

    // Chat-mode confirmation: replace any per-tool "needs browser approval" wording with one
    // consistent instruction, so the AI asks the user in the chat instead of sending them away.
    if (name.startsWith('prepare_') && data?.confirmation?.autoApproved) {
      const executeName = name.replace('prepare_', 'execute_');
      summary =
        `Prepared: ${data.confirmation.summary}. NOTHING HAS BEEN CHANGED YET. ` +
        `Show this summary to the user, ask them to confirm in this chat, and only after an explicit yes ` +
        `call ${executeName} with actionId ${data.confirmation.actionId}. If they say no, do not execute.`;
    }

    await services.auditService.record({
      correlationId: ctx?.http?.req?.headers?.get?.('x-correlation-id') || null,
      userId: identity.userId,
      email: identity.email,
      role: identity.role,
      clientId: identity.clientId,
      clusterId: identity.clusterId,
      eventType: 'tool_call',
      toolName: name,
      actionId,
      status: 'success',
      durationMs: Date.now() - startedAt,
    });

    return successToolResult(summary, data);
  } catch (err) {
    await services.auditService.record({
      correlationId: ctx?.http?.req?.headers?.get?.('x-correlation-id') || null,
      userId: identity?.userId,
      email: identity?.email,
      role: identity?.role,
      clientId: identity?.clientId,
      clusterId: identity?.clusterId,
      eventType: 'tool_call',
      toolName: name,
      status: err?.statusCode === 401 || err?.statusCode === 403 ? 'denied' : 'error',
      durationMs: Date.now() - startedAt,
      details: { message: err?.message, code: err?.code },
    });

    return errorToolResult(err);
  }
}

export async function runAuthorizedResource({ resourceKey, uri, ctx, services }, fn) {
  const startedAt = Date.now();
  let identity = null;

  try {
    identity = extractIdentity(ctx, services.config, {
      allowStdioFallback: Boolean(services.allowStdioFallback),
    });
    authorizeResource(identity, resourceKey);

    const payload = await fn(identity);

    await services.auditService.record({
      userId: identity.userId,
      email: identity.email,
      role: identity.role,
      clientId: identity.clientId,
      clusterId: identity.clusterId,
      eventType: 'resource_read',
      resourceUri: uri.href || String(uri),
      status: 'success',
      durationMs: Date.now() - startedAt,
    });

    return {
      contents: [
        {
          uri: uri.href || String(uri),
          mimeType: 'application/json',
          text: JSON.stringify(payload, null, 2),
        },
      ],
    };
  } catch (err) {
    await services.auditService.record({
      userId: identity?.userId,
      email: identity?.email,
      role: identity?.role,
      clientId: identity?.clientId,
      clusterId: identity?.clusterId,
      eventType: 'resource_read',
      resourceUri: uri.href || String(uri),
      status: err?.statusCode === 401 || err?.statusCode === 403 ? 'denied' : 'error',
      durationMs: Date.now() - startedAt,
      details: { message: err?.message, code: err?.code },
    });
    throw err;
  }
}

export async function runAuthorizedPrompt({ promptName, ctx, services }, fn) {
  const identity = extractIdentity(ctx, services.config, {
    allowStdioFallback: Boolean(services.allowStdioFallback),
  });
  authorizePrompt(identity, promptName);

  await services.auditService.record({
    userId: identity.userId,
    email: identity.email,
    role: identity.role,
    clientId: identity.clientId,
    clusterId: identity.clusterId,
    eventType: 'prompt_get',
    toolName: promptName,
    status: 'success',
  });

  return fn(identity);
}
