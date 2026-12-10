import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

import { ALL_SCOPES } from '../auth/role-scopes.js';

const DEFAULT_SCOPES = ALL_SCOPES;

function parseCsv(value, fallback = []) {
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  if (!value || typeof value !== 'string') return fallback;
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseIntOr(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadConfig(overrides = {}) {
  const nodeEnv = overrides.nodeEnv || process.env.NODE_ENV || 'development';
  const port = parseIntOr(overrides.port ?? process.env.PORT, 3100);
  const host = overrides.host || process.env.HOST || '0.0.0.0';

  const mcpServerUrl = (
    overrides.mcpServerUrl ||
    process.env.MCP_SERVER_URL ||
    `http://localhost:${port}/mcp`
  ).replace(/\/+$/, '');

  const backendApiUrl = (
    overrides.backendApiUrl ||
    process.env.BACKEND_API_URL ||
    'http://localhost:5000/api'
  ).replace(/\/+$/, '');

  const oauthMode = String(overrides.oauthMode || process.env.OAUTH_MODE || 'external').toLowerCase();
  const builtin = oauthMode === 'builtin';
  let mcpOrigin = '';
  try {
    mcpOrigin = new URL(mcpServerUrl).origin;
  } catch {
    mcpOrigin = '';
  }

  const oauthIssuerUrl = (
    builtin
      ? mcpOrigin
      : overrides.oauthIssuerUrl || process.env.OAUTH_ISSUER_URL || 'https://auth.artisanerp.local'
  ).replace(/\/+$/, '');

  const oauthJwksUri = builtin
    ? ''
    : overrides.oauthJwksUri ||
      process.env.OAUTH_JWKS_URI ||
      `${oauthIssuerUrl}/.well-known/jwks.json`;

  const oauthAudience =
    overrides.oauthAudience ||
    process.env.OAUTH_AUDIENCE ||
    mcpServerUrl;

  const scopesSupported = parseCsv(
    overrides.oauthScopesSupported ?? process.env.OAUTH_SCOPES_SUPPORTED,
    DEFAULT_SCOPES
  );

  const allowedOrigins = parseCsv(
    overrides.allowedOrigins ?? process.env.ALLOWED_ORIGINS,
    ['http://localhost:5173', 'http://localhost:3100', 'https://isai-hackathon.vercel.app']
  );

  const explicitAllowedHosts = parseCsv(
    overrides.allowedHosts ?? process.env.ALLOWED_HOSTS,
    []
  );
  let allowedHosts = explicitAllowedHosts;
  if (allowedHosts.length === 0 && nodeEnv === 'production') {
    try {
      const hostname = new URL(mcpServerUrl).hostname;
      if (hostname && hostname !== '0.0.0.0') {
        allowedHosts = [hostname];
      }
    } catch {
      // Handled by validateProductionConfig
    }
  }

  const allowInsecureIssuer =
    overrides.allowInsecureIssuer ??
    (process.env.OAUTH_ALLOW_INSECURE_ISSUER === 'true' ||
      process.env.MCP_DANGEROUSLY_ALLOW_INSECURE_ISSUER_URL === 'true' ||
      nodeEnv !== 'production');

  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port,
    host,
    mcpServerUrl,
    backendApiUrl,
    backendTimeoutMs: parseIntOr(overrides.backendTimeoutMs ?? process.env.BACKEND_REQUEST_TIMEOUT_MS, 30000),
    internalAssertionSecret:
      overrides.internalAssertionSecret ??
      process.env.MCP_INTERNAL_ASSERTION_SECRET ??
      '',
    assertionTtlSeconds: parseIntOr(overrides.assertionTtlSeconds ?? process.env.MCP_ASSERTION_TTL_SECONDS, 60),
    oauth: {
      mode: oauthMode,
      builtin,
      signingSecret: overrides.oauthSigningSecret ?? process.env.MCP_OAUTH_SIGNING_SECRET ?? '',
      accessTokenTtlSeconds: parseIntOr(
        overrides.accessTokenTtlSeconds ?? process.env.OAUTH_ACCESS_TOKEN_TTL_SECONDS,
        8 * 3600
      ),
      refreshTokenTtlSeconds: parseIntOr(
        overrides.refreshTokenTtlSeconds ?? process.env.OAUTH_REFRESH_TOKEN_TTL_SECONDS,
        30 * 24 * 3600
      ),
      refreshReuseGraceMs: parseIntOr(
        overrides.refreshReuseGraceMs ?? process.env.OAUTH_REFRESH_REUSE_GRACE_MS,
        60000
      ),
      allowedRedirectSchemes: parseCsv(
        overrides.allowedRedirectSchemes ?? process.env.OAUTH_ALLOWED_REDIRECT_SCHEMES,
        []
      ),
      issuerUrl: oauthIssuerUrl,
      jwksUri: oauthJwksUri,
      authorizationEndpoint: builtin
        ? `${oauthIssuerUrl}/oauth/authorize`
        : overrides.oauthAuthorizationEndpoint ||
          process.env.OAUTH_AUTHORIZATION_ENDPOINT ||
          `${oauthIssuerUrl}/authorize`,
      tokenEndpoint: builtin
        ? `${oauthIssuerUrl}/oauth/token`
        : overrides.oauthTokenEndpoint ||
          process.env.OAUTH_TOKEN_ENDPOINT ||
          `${oauthIssuerUrl}/oauth/token`,
      registrationEndpoint: builtin
        ? `${oauthIssuerUrl}/oauth/register`
        : overrides.oauthRegistrationEndpoint ||
          process.env.OAUTH_REGISTRATION_ENDPOINT ||
          undefined,
      audience: oauthAudience,
      scopesSupported,
      allowInsecureIssuer,
      roleClaim: overrides.oauthRoleClaim || process.env.OAUTH_ROLE_CLAIM || 'https://artisanerp.in/role',
      clusterClaim:
        overrides.oauthClusterClaim || process.env.OAUTH_CLUSTER_CLAIM || 'https://artisanerp.in/clusterId',
      artisanIdClaim:
        overrides.oauthArtisanIdClaim || process.env.OAUTH_ARTISAN_ID_CLAIM || 'https://artisanerp.in/artisanId',
      emailClaim: overrides.oauthEmailClaim || process.env.OAUTH_EMAIL_CLAIM || 'email',
      userIdClaim:
        overrides.oauthUserIdClaim || process.env.OAUTH_USER_ID_CLAIM || 'https://artisanerp.in/userId',
    },
    stdio: {
      userId: overrides.stdioUserId || process.env.STDIO_USER_ID || '',
      email: overrides.stdioEmail || process.env.STDIO_USER_EMAIL || '',
      role: overrides.stdioRole || process.env.STDIO_USER_ROLE || 'Manager',
      clusterId: overrides.stdioClusterId || process.env.STDIO_CLUSTER_ID || '',
      artisanId: overrides.stdioArtisanId || process.env.STDIO_ARTISAN_ID || '',
      scopes: parseCsv(overrides.stdioScopes ?? process.env.STDIO_SCOPES, DEFAULT_SCOPES),
    },
    security: {
      allowedOrigins,
      allowedHosts,
      hideUnauthorizedTools:
        overrides.hideUnauthorizedTools ?? process.env.MCP_HIDE_UNAUTHORIZED_TOOLS === 'true',
      // chat    (default): prepare_* is pre-approved; the user confirms in the chat (the AI client's
      //                    own "Allow tool" prompt + the AI asking them). No browser redirect, no re-login.
      // browser (strict) : every prepare_* needs a separate human approval on /approve/:actionId.
      approvalMode: ['chat', 'browser'].includes(
        String(overrides.approvalMode ?? process.env.MCP_APPROVAL_MODE ?? 'chat').toLowerCase()
      )
        ? String(overrides.approvalMode ?? process.env.MCP_APPROVAL_MODE ?? 'chat').toLowerCase()
        : 'chat',
      // Optional hardening: these action types ALWAYS require browser approval, even in chat mode.
      // e.g. MCP_BROWSER_APPROVAL_ACTIONS=create_payment,payment_status_update,reject_user,delete_customer
      browserApprovalActions: parseCsv(
        overrides.browserApprovalActions ?? process.env.MCP_BROWSER_APPROVAL_ACTIONS,
        []
      ),
      confirmationTtlMs: parseIntOr(overrides.confirmationTtlMs ?? process.env.CONFIRMATION_TTL_MS, 30 * 60 * 1000),
      confirmationStoreFile:
        overrides.confirmationStoreFile !== undefined
          ? overrides.confirmationStoreFile
          : process.env.CONFIRMATION_STORE_FILE !== undefined
            ? process.env.CONFIRMATION_STORE_FILE
            : nodeEnv === 'test'
              ? null
              : path.resolve(process.cwd(), 'data', 'confirmations.json'),
      rateLimitWindowMs: parseIntOr(overrides.rateLimitWindowMs ?? process.env.RATE_LIMIT_WINDOW_MS, 60000),
      rateLimitMaxRequests: parseIntOr(overrides.rateLimitMaxRequests ?? process.env.RATE_LIMIT_MAX_REQUESTS, 120),
    },
    logging: {
      level: overrides.logLevel || process.env.LOG_LEVEL || (nodeEnv === 'test' ? 'error' : 'info'),
      auditLogFile:
        overrides.auditLogFile ||
        process.env.AUDIT_LOG_FILE ||
        path.resolve(process.cwd(), 'logs', 'mcp-audit.jsonl'),
    },
  };
}

export function validateProductionConfig(config) {
  if (!config.isProduction) return;
  const errors = [];

  if (!config.internalAssertionSecret || config.internalAssertionSecret.length < 32) {
    errors.push('MCP_INTERNAL_ASSERTION_SECRET must be at least 32 characters in production.');
  }
  if (!config.mcpServerUrl.startsWith('https://')) {
    errors.push('MCP_SERVER_URL must use https:// in production.');
  }
  if (!config.backendApiUrl.startsWith('https://')) {
    errors.push('BACKEND_API_URL must use https:// in production.');
  }
  if (config.oauth.builtin) {
    if (!config.oauth.signingSecret || config.oauth.signingSecret.length < 32) {
      errors.push('MCP_OAUTH_SIGNING_SECRET must be at least 32 characters when OAUTH_MODE=builtin.');
    }
    if (config.oauth.signingSecret && config.oauth.signingSecret === config.internalAssertionSecret) {
      errors.push('MCP_OAUTH_SIGNING_SECRET must differ from MCP_INTERNAL_ASSERTION_SECRET.');
    }
  } else {
    if (!config.oauth.issuerUrl.startsWith('https://')) {
      errors.push('OAUTH_ISSUER_URL must use https:// in production.');
    }
    if (!config.oauth.jwksUri.startsWith('https://')) {
      errors.push('OAUTH_JWKS_URI must use https:// in production.');
    }
    if (config.oauth.issuerUrl.includes('your-tenant')) {
      errors.push('OAUTH_ISSUER_URL is still using placeholder value (or set OAUTH_MODE=builtin).');
    }
  }
  if (config.oauth.allowInsecureIssuer) {
    errors.push('OAUTH_ALLOW_INSECURE_ISSUER must be false in production.');
  }

  if (errors.length > 0) {
    throw new Error(`Invalid production configuration:\n- ${errors.join('\n- ')}`);
  }
}

export const defaultConfig = loadConfig();
