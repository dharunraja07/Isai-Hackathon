import { loadConfig, validateProductionConfig } from './config/env.js';
import { createMcpApp } from './app.js';
import { logger } from './utils/logger.js';

const config = loadConfig();
validateProductionConfig(config);

if (!config.internalAssertionSecret || config.internalAssertionSecret.length < 16) {
  logger.warn(
    'MCP_INTERNAL_ASSERTION_SECRET is missing or short (<16 chars). Authenticated backend tool calls will fail until configured.'
  );
}

const { app, close } = createMcpApp(config);

const httpServer = app.listen(config.port, config.host, () => {
  logger.info('ArtisanERP MCP HTTP server started', {
    host: config.host,
    port: config.port,
    mcpUrl: config.mcpServerUrl,
    backendApiUrl: config.backendApiUrl,
    nodeEnv: config.nodeEnv,
  });
});

let shuttingDown = false;
async function gracefulShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('Graceful shutdown initiated', { signal });

  httpServer.close(async () => {
    try {
      await close();
      logger.info('MCP server closed cleanly');
      process.exit(0);
    } catch (err) {
      logger.error('Error closing MCP handler', { error: err?.message });
      process.exit(1);
    }
  });

  setTimeout(() => {
    logger.warn('Forced shutdown timeout reached');
    process.exit(1);
  }, 8000).unref();
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
