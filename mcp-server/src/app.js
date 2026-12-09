import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import {
  createMcpExpressApp,
  getOAuthProtectedResourceMetadataUrl,
  mcpAuthMetadataRouter,
  requireBearerAuth,
} from '@modelcontextprotocol/express';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { buildOAuthMetadataOptions } from './config/oauth.js';
import { SERVER_INFO } from './config/server.config.js';
import { createOAuthTokenVerifier } from './auth/token-verifier.js';
import { errorHandler } from './middleware/error-handler.js';
import { createRateLimiter } from './middleware/rate-limiter.js';
import { requestContextMiddleware } from './middleware/request-context.js';
import { createAuditService } from './services/audit.service.js';
import { createBackendClient } from './services/backend-client.js';
import { createConfirmationService } from './services/confirmation.service.js';
import { createTokenService } from './services/token.service.js';
import { AuthorizationError } from './utils/errors.js';
import { logger } from './utils/logger.js';
import { createMcpServerInstance } from './server.js';
import { createApprovalUi } from './oauth/approval-ui.js';
import { createBuiltinOAuth } from './oauth/builtin.js';

export function createMcpApp(config, options = {}) {
  const { jwkSet, backendClientOverride, allowStdioFallback = false } = options;

  const tokenService = createTokenService(config);
  const auditService = createAuditService(config);
  const confirmationService = createConfirmationService(config);
  const backendClient = backendClientOverride || createBackendClient(config, tokenService);

  const services = {
    config,
    tokenService,
    auditService,
    confirmationService,
    backendClient,
    allowStdioFallback,
  };

  const verifier = createOAuthTokenVerifier(config, { tokenService, jwkSet });

  const app = createMcpExpressApp({
    host: config.host,
    jsonLimit: '1mb',
    ...(config.security.allowedHosts.length ? { allowedHosts: config.security.allowedHosts } : {}),
  });

  app.set('trust proxy', 1);

  // Liveness/readiness probes sit OUTSIDE the DNS-rebinding host check: platform health
  // checkers (Render, etc.) may use an internal Host header. They expose no data.
  const outer = express();
  outer.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (config.security.allowedOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'MCP-Protocol-Version', 'MCP-Session-Id', 'X-Correlation-ID'],
      exposedHeaders: ['WWW-Authenticate', 'MCP-Session-Id', 'X-Correlation-ID'],
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(requestContextMiddleware);

  // Public health & OAuth metadata discovery endpoints
  outer.get('/health', (_req, res) => {
    res.status(200).json({
      success: true,
      service: SERVER_INFO.name,
      version: SERVER_INFO.version,
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  outer.get('/ready', async (_req, res) => {
    try {
      const response = await fetch(`${config.backendApiUrl}/health`, {
        signal: AbortSignal.timeout(4000),
      });
      const ok = response.ok;
      return res.status(ok ? 200 : 503).json({
        success: ok,
        service: SERVER_INFO.name,
        backendReachable: ok,
        timestamp: new Date().toISOString(),
      });
    } catch {
      return res.status(503).json({
        success: false,
        service: SERVER_INFO.name,
        backendReachable: false,
        timestamp: new Date().toISOString(),
      });
    }
  });

  // Built-in OAuth 2.1 server (users sign in with their ArtisanERP credentials) and
  // the browser approval page share one signing secret.
  if (config.oauth.builtin && (config.oauth.signingSecret || '').length < 16) {
    throw new Error('OAUTH_MODE=builtin requires MCP_OAUTH_SIGNING_SECRET (>= 32 chars recommended).');
  }
  if (config.oauth.signingSecret) {
    const builtinOAuth = createBuiltinOAuth(config, services);
    if (config.oauth.builtin) app.use(builtinOAuth.router);
    app.use(createApprovalUi(config, services, builtinOAuth.authenticateWithErp));
  }

  const metadataOptions = buildOAuthMetadataOptions(config);
  app.use(mcpAuthMetadataRouter(metadataOptions));

  const bearerAuth = requireBearerAuth({
    verifier,
    resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(new URL(config.mcpServerUrl)),
  });

  const mcpRateLimiter = createRateLimiter({
    windowMs: config.security.rateLimitWindowMs,
    maxRequests: config.security.rateLimitMaxRequests,
  });

  // Trusted human approval workflow endpoints (cannot be called unauthenticated or by AI alone)
  app.get('/approvals', bearerAuth, mcpRateLimiter, (req, res, next) => {
    try {
      const identity = req.auth?.extra?.identity;
      if (!identity) throw new AuthorizationError('Missing authenticated identity.');
      const items = confirmationService.listActions(identity);
      res.status(200).json({ success: true, data: { actions: items } });
    } catch (err) {
      next(err);
    }
  });

  app.get('/approvals/:actionId', bearerAuth, mcpRateLimiter, (req, res, next) => {
    try {
      const identity = req.auth?.extra?.identity;
      if (!identity) throw new AuthorizationError('Missing authenticated identity.');
      const action = confirmationService.getAction(req.params.actionId, identity);
      res.status(200).json({ success: true, data: { action } });
    } catch (err) {
      next(err);
    }
  });

  app.post('/approvals/:actionId/approve', bearerAuth, mcpRateLimiter, async (req, res, next) => {
    try {
      const identity = req.auth?.extra?.identity;
      if (!identity) throw new AuthorizationError('Missing authenticated identity.');
      const approved = confirmationService.approveAction(req.params.actionId, identity);
      await auditService.record({
        correlationId: req.correlationId,
        userId: identity.userId,
        email: identity.email,
        role: identity.role,
        clientId: identity.clientId,
        clusterId: identity.clusterId,
        eventType: 'approval_granted',
        actionId: approved.actionId,
        status: 'success',
      });
      res.status(200).json({ success: true, data: { action: approved } });
    } catch (err) {
      next(err);
    }
  });

  app.post('/approvals/:actionId/reject', bearerAuth, mcpRateLimiter, async (req, res, next) => {
    try {
      const identity = req.auth?.extra?.identity;
      if (!identity) throw new AuthorizationError('Missing authenticated identity.');
      const rejected = confirmationService.rejectAction(
        req.params.actionId,
        identity,
        req.body?.reason
      );
      await auditService.record({
        correlationId: req.correlationId,
        userId: identity.userId,
        email: identity.email,
        role: identity.role,
        clientId: identity.clientId,
        clusterId: identity.clusterId,
        eventType: 'approval_rejected',
        actionId: rejected.actionId,
        status: 'success',
      });
      res.status(200).json({ success: true, data: { action: rejected } });
    } catch (err) {
      next(err);
    }
  });

  // Streamable HTTP MCP endpoint
  const mcpHandler = createMcpHandler((ctx) => createMcpServerInstance(services, ctx), {
    onerror: (err) => {
      logger.error('MCP transport error', { error: err?.message });
    },
  });
  const nodeMcpHandler = toNodeHandler(mcpHandler, {
    onerror: (err) => {
      logger.error('MCP Node HTTP adapter error', { error: err?.message });
    },
  });

  app.all('/mcp', bearerAuth, mcpRateLimiter, (req, res, next) => {
    nodeMcpHandler(req, res, req.body).catch(next);
  });

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Endpoint not found.' },
    });
  });

  app.use(errorHandler);

  outer.use(app);

  return {
    app: outer,
    services,
    mcpHandler,
    close: async () => {
      await mcpHandler.close();
    },
  };
}
