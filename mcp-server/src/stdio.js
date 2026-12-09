import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { loadConfig } from './config/env.js';
import { createAuditService } from './services/audit.service.js';
import { createBackendClient } from './services/backend-client.js';
import { createConfirmationService } from './services/confirmation.service.js';
import { createTokenService } from './services/token.service.js';
import { logger } from './utils/logger.js';
import { createMcpServerInstance } from './server.js';

const config = loadConfig();

const tokenService = createTokenService(config);
const auditService = createAuditService(config);
const confirmationService = createConfirmationService(config);
const backendClient = createBackendClient(config, tokenService);

const services = {
  config,
  tokenService,
  auditService,
  confirmationService,
  backendClient,
  allowStdioFallback: true,
};

logger.info('Starting ArtisanERP MCP stdio transport', {
  role: config.stdio.role,
  hasEmail: Boolean(config.stdio.email),
  hasUserId: Boolean(config.stdio.userId),
});

serveStdio((ctx) => createMcpServerInstance(services, ctx), {
  onerror: (err) => {
    logger.error('MCP stdio server error', { error: err?.message });
  },
});
