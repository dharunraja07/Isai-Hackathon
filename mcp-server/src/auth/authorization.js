import { AuthorizationError } from '../utils/errors.js';
import {
  PROMPT_PERMISSIONS,
  RESOURCE_PERMISSIONS,
  TOOL_PERMISSIONS,
} from './permissions.js';

function checkPolicy(identity, policy, { targetClusterId, targetArtisanId, targetUserId } = {}) {
  if (!policy) {
    throw new AuthorizationError('Operation is not registered in authorization policy.');
  }

  if (!policy.roles.includes(identity.role)) {
    throw new AuthorizationError(
      `Role '${identity.role}' is not authorized to perform this operation.`
    );
  }

  const userScopes = new Set(identity.scopes || []);
  const missingScopes = (policy.scopes || []).filter((scope) => !userScopes.has(scope));
  if (missingScopes.length > 0) {
    throw new AuthorizationError(
      `Missing required OAuth scope(s): ${missingScopes.join(', ')}.`,
      { missingScopes }
    );
  }

  if (
    targetClusterId &&
    identity.clusterId &&
    identity.clusterId !== '*' &&
    String(targetClusterId) !== String(identity.clusterId)
  ) {
    throw new AuthorizationError('Cross-cluster access is prohibited for this token.');
  }

  if (identity.role === 'Artisan' && policy.selfOnlyForArtisan) {
    if (targetArtisanId) {
      if (!identity.artisanId || String(targetArtisanId) !== String(identity.artisanId)) {
        throw new AuthorizationError('Artisans may only access their own records.');
      }
    }
    if (targetUserId && identity.userId && String(targetUserId) !== String(identity.userId)) {
      throw new AuthorizationError('Artisans may only access their own user account data.');
    }
  }
}

export function authorizeTool(identity, toolName, targetContext = {}) {
  checkPolicy(identity, TOOL_PERMISSIONS[toolName], targetContext);
}

export function authorizeResource(identity, resourceKey, targetContext = {}) {
  checkPolicy(identity, RESOURCE_PERMISSIONS[resourceKey], targetContext);
}

export function authorizePrompt(identity, promptName, targetContext = {}) {
  checkPolicy(identity, PROMPT_PERMISSIONS[promptName], targetContext);
}
