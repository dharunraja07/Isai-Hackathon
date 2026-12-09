import { AuthenticationError } from '../utils/errors.js';
import { VALID_ROLES } from './identity-constants.js';

export function extractIdentity(ctx, config, { allowStdioFallback = false } = {}) {
  const authInfo = ctx?.http?.authInfo || ctx?.authInfo;
  const httpIdentity = authInfo?.extra?.identity;

  if (httpIdentity && VALID_ROLES.has(httpIdentity.role)) {
    return httpIdentity;
  }

  if (allowStdioFallback && !ctx?.http && config?.stdio) {
    const role = config.stdio.role;
    if ((config.stdio.userId || config.stdio.email) && VALID_ROLES.has(role)) {
      return {
        sub: config.stdio.userId || config.stdio.email,
        userId: config.stdio.userId || undefined,
        email: config.stdio.email ? config.stdio.email.toLowerCase() : undefined,
        role,
        clusterId: config.stdio.clusterId || undefined,
        artisanId: config.stdio.artisanId || undefined,
        scopes: Array.isArray(config.stdio.scopes) ? config.stdio.scopes : [],
        clientId: 'stdio-local-client',
        authMethod: 'stdio-env',
      };
    }
  }

  throw new AuthenticationError('Authenticated MCP identity is required.');
}
