import fs from 'node:fs/promises';
import path from 'node:path';
import { logger, redactSensitive } from '../utils/logger.js';

export function createAuditService(config) {
  const maxEntries = 1000;
  const entries = [];
  const auditFile = config.logging.auditLogFile;

  async function appendToFile(record) {
    if (!auditFile || config.nodeEnv === 'test') return;
    try {
      await fs.mkdir(path.dirname(auditFile), { recursive: true });
      await fs.appendFile(auditFile, `${JSON.stringify(record)}\n`, 'utf8');
    } catch (err) {
      logger.warn('Failed to persist audit entry to disk', { error: err?.message });
    }
  }

  async function record({
    correlationId,
    userId,
    email,
    role,
    clientId,
    clusterId,
    eventType,
    toolName,
    resourceUri,
    actionId,
    status,
    durationMs,
    details,
  }) {
    const entry = {
      ts: new Date().toISOString(),
      correlationId: correlationId || null,
      userId: userId || null,
      email: email || null,
      role: role || null,
      clientId: clientId || null,
      clusterId: clusterId || null,
      eventType,
      ...(toolName ? { toolName } : {}),
      ...(resourceUri ? { resourceUri } : {}),
      ...(actionId ? { actionId } : {}),
      status,
      ...(Number.isFinite(durationMs) ? { durationMs } : {}),
      ...(details ? { details: redactSensitive(details) } : {}),
    };

    entries.push(entry);
    if (entries.length > maxEntries) {
      entries.shift();
    }

    await appendToFile(entry);
    return entry;
  }

  function getEntries(filter = {}) {
    return entries.filter((entry) => {
      if (filter.userId && entry.userId !== filter.userId) return false;
      if (filter.toolName && entry.toolName !== filter.toolName) return false;
      if (filter.status && entry.status !== filter.status) return false;
      return true;
    });
  }

  return {
    record,
    getEntries,
  };
}
