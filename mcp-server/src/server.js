import { McpServer } from '@modelcontextprotocol/server';
import { SERVER_INFO, SERVER_INSTRUCTIONS } from './config/server.config.js';
import { VALID_ROLES } from './auth/identity-constants.js';
import {
  PROMPT_PERMISSIONS,
  RESOURCE_PERMISSIONS,
  TOOL_PERMISSIONS,
} from './auth/permissions.js';
import { registerAllPrompts } from './prompts/index.js';
import { registerAllResources } from './resources/index.js';
import { registerAllTools } from './tools/index.js';

function resolveIdentity(ctx, services) {
  const fromAuth = ctx?.authInfo?.extra?.identity || ctx?.http?.authInfo?.extra?.identity;
  if (fromAuth && VALID_ROLES.has(fromAuth.role)) return fromAuth;
  const stdio = services.config?.stdio;
  if (services.allowStdioFallback && !ctx?.requestInfo && stdio && VALID_ROLES.has(stdio.role)) {
    return { role: stdio.role, scopes: stdio.scopes || [] };
  }
  return null;
}

function permitted(identity, policy) {
  if (!policy) return false;
  if (!policy.roles.includes(identity.role)) return false;
  const have = new Set(identity.scopes || []);
  return (policy.scopes || []).every((s) => have.has(s));
}

/**
 * Hide every tool/resource/prompt the caller's role+scopes cannot use, so an
 * Artisan's AI client only ever sees artisan-safe capabilities. This is a UX and
 * least-exposure layer ONLY: every call is still authorized in runAuthorized*.
 */
function applyRoleVisibility(registry, identity) {
  if (!identity) return;
  for (const [kind, table, handles] of [
    ['tool', TOOL_PERMISSIONS, registry.tools],
    ['resource', RESOURCE_PERMISSIONS, registry.resources],
    ['prompt', PROMPT_PERMISSIONS, registry.prompts],
  ]) {
    for (const [name, handle] of handles) {
      if (!permitted(identity, table[name])) handle?.disable?.();
    }
  }
}

export function createMcpServerInstance(services, ctx) {
  const server = new McpServer(
    { name: SERVER_INFO.name, version: SERVER_INFO.version },
    { instructions: SERVER_INSTRUCTIONS }
  );

  const registry = { tools: [], resources: [], prompts: [] };
  for (const [method, bucket] of [
    ['registerTool', registry.tools],
    ['registerResource', registry.resources],
    ['registerPrompt', registry.prompts],
  ]) {
    const original = server[method].bind(server);
    server[method] = (name, ...rest) => {
      const handle = original(name, ...rest);
      bucket.push([name, handle]);
      return handle;
    };
  }

  registerAllTools(server, services);
  registerAllResources(server, services);
  registerAllPrompts(server, services);

  // Opt-in (MCP_HIDE_UNAUTHORIZED_TOOLS=true). Off by default because the SDK rejects calls
  // to disabled tools before our authorization/audit layer runs, so probing of hidden
  // tools would not appear in the audit log.
  if (services.config?.security?.hideUnauthorizedTools) {
    applyRoleVisibility(registry, resolveIdentity(ctx, services));
  }
  return server;
}
