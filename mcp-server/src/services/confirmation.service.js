import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ApprovalRequiredError,
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export function createConfirmationService(config) {
  const actions = new Map();
  const ttlMs = config.security.confirmationTtlMs;
  const storeFile = config.security.confirmationStoreFile || null;
  let approvalBase = '';
  try {
    approvalBase = new URL(config.mcpServerUrl).origin;
  } catch {
    approvalBase = '';
  }

  function loadFromDisk() {
    if (!storeFile) return;
    try {
      if (!fs.existsSync(storeFile)) return;
      const raw = fs.readFileSync(storeFile, 'utf8');
      if (!raw.trim()) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      for (const rec of parsed) {
        if (rec && rec.actionId) {
          if (rec.status === 'executing') {
            rec.status = 'approved';
          }
          actions.set(rec.actionId, rec);
        }
      }
    } catch (err) {
      logger.warn('Failed to load confirmation store from disk', { error: err?.message });
    }
  }

  function persistToDisk() {
    if (!storeFile) return;
    try {
      const dir = path.dirname(storeFile);
      fs.mkdirSync(dir, { recursive: true });
      const tmpFile = `${storeFile}.tmp.${process.pid}`;
      fs.writeFileSync(tmpFile, JSON.stringify(Array.from(actions.values()), null, 2), 'utf8');
      fs.renameSync(tmpFile, storeFile);
    } catch (err) {
      logger.warn('Failed to persist confirmation store to disk', { error: err?.message });
    }
  }

  loadFromDisk();

  function pruneExpired() {
    const now = Date.now();
    for (const [id, record] of actions.entries()) {
      if (now - record.createdAtMs > ttlMs * 6) {
        actions.delete(id);
      }
    }
  }

  function assertClusterAccess(record, identity) {
    if (
      record.clusterId &&
      identity.clusterId &&
      identity.clusterId !== '*' &&
      record.clusterId !== identity.clusterId
    ) {
      throw new AuthorizationError('Cannot approve or execute actions across cluster boundaries.');
    }
  }

  function assertActorCanApprove(record, approverIdentity) {
    if (!['Admin', 'Manager'].includes(approverIdentity.role)) {
      throw new AuthorizationError('Only Admin or Manager identities can approve write operations.');
    }
    assertClusterAccess(record, approverIdentity);
    if (
      approverIdentity.role !== 'Admin' &&
      record.createdBy !== approverIdentity.userId &&
      record.createdByEmail !== approverIdentity.email
    ) {
      throw new AuthorizationError('Managers can only approve actions they prepared or within Admin escalation.');
    }
  }

  function prepareAction({ actionType, payload, preview, summary }, identity) {
    pruneExpired();
    if (!actionType || !payload || typeof payload !== 'object') {
      throw new ValidationError('Invalid prepare action payload.');
    }

    const actionId = `act_${crypto.randomBytes(16).toString('hex')}`;
    const idempotencyKey = crypto.randomUUID();
    const now = Date.now();

    // Chat mode: the person confirms in the conversation (their AI client asks "Allow tool?" before
    // execute_*), so we do not bounce them to a browser page. Selected high-risk action types can
    // still be forced through browser approval with MCP_BROWSER_APPROVAL_ACTIONS.
    const autoApprove =
      config.security.approvalMode === 'chat' &&
      !(config.security.browserApprovalActions || []).includes(actionType) &&
      ['Admin', 'Manager'].includes(identity.role);

    const record = {
      actionId,
      idempotencyKey,
      actionType,
      payload,
      preview: preview || payload,
      summary: summary || `Pending ${actionType}`,
      status: autoApprove ? 'approved' : 'pending',
      autoApproved: autoApprove,
      createdBy: identity.userId || identity.sub,
      createdByEmail: identity.email || null,
      role: identity.role,
      clusterId: identity.clusterId || null,
      createdAtMs: now,
      createdAt: new Date(now).toISOString(),
      expiresAtMs: now + ttlMs,
      expiresAt: new Date(now + ttlMs).toISOString(),
      approvedBy: autoApprove ? identity.userId || identity.email || identity.sub : null,
      approvedAt: autoApprove ? new Date(now).toISOString() : null,
      rejectedBy: null,
      rejectedAt: null,
      consumedAt: null,
      executionResult: null,
    };

    actions.set(actionId, record);
    persistToDisk();
    return toPublicSummary(record, approvalBase);
  }

  function getActionRecordOrThrow(actionId) {
    const record = actions.get(actionId);
    if (!record) {
      throw new NotFoundError(`Pending confirmation action '${actionId}' was not found.`);
    }
    if (record.status === 'pending' && Date.now() > record.expiresAtMs) {
      record.status = 'expired';
      persistToDisk();
    }
    return record;
  }

  function approveAction(actionId, approverIdentity) {
    const record = getActionRecordOrThrow(actionId);
    assertActorCanApprove(record, approverIdentity);

    if (record.status === 'expired' || Date.now() > record.expiresAtMs) {
      record.status = 'expired';
      persistToDisk();
      throw new ConflictError(`Action '${actionId}' has expired and must be re-prepared.`);
    }
    if (record.status === 'rejected') {
      throw new ConflictError(`Action '${actionId}' was rejected and cannot be approved.`);
    }
    if (record.status === 'executed') {
      throw new ConflictError(`Action '${actionId}' has already been executed.`);
    }

    if (record.status === 'approved') {
      return toPublicSummary(record, approvalBase);
    }

    record.status = 'approved';
    record.approvedBy = approverIdentity.userId || approverIdentity.email || approverIdentity.sub;
    record.approvedAt = new Date().toISOString();
    persistToDisk();
    return toPublicSummary(record, approvalBase);
  }

  function rejectAction(actionId, approverIdentity, reason = 'Rejected by operator') {
    const record = getActionRecordOrThrow(actionId);
    assertActorCanApprove(record, approverIdentity);

    if (record.status === 'executed') {
      throw new ConflictError(`Action '${actionId}' has already been executed.`);
    }

    record.status = 'rejected';
    record.rejectedBy = approverIdentity.userId || approverIdentity.email || approverIdentity.sub;
    record.rejectedAt = new Date().toISOString();
    record.rejectionReason = reason;
    persistToDisk();
    return toPublicSummary(record, approvalBase);
  }

  function beginExecution(actionId, expectedActionType, identity) {
    const record = getActionRecordOrThrow(actionId);
    assertClusterAccess(record, identity);

    if (record.actionType !== expectedActionType) {
      throw new ValidationError(
        `Action '${actionId}' is of type '${record.actionType}', expected '${expectedActionType}'.`
      );
    }

    const actorId = identity.userId || identity.sub;
    if (identity.role !== 'Admin' && record.createdBy !== actorId) {
      throw new AuthorizationError('You may only execute write actions prepared under your identity.');
    }

    if (record.status === 'executed') {
      throw new ConflictError(`Action '${actionId}' has already been executed (single-use token).`);
    }
    if (record.status === 'executing') {
      throw new ConflictError(`Action '${actionId}' is currently executing.`);
    }
    if (record.status === 'rejected') {
      throw new ConflictError(`Action '${actionId}' was rejected and cannot be executed.`);
    }
    if (Date.now() > record.expiresAtMs || record.status === 'expired') {
      record.status = 'expired';
      persistToDisk();
      throw new ConflictError(`Action '${actionId}' has expired. Please prepare a new action.`);
    }
    if (record.status !== 'approved') {
      throw new ApprovalRequiredError(
        `Action '${actionId}' requires trusted human approval before execution. Current status: ${record.status}.`,
        {
          actionId: record.actionId,
          status: record.status,
          approvalEndpoint: `/approvals/${record.actionId}/approve`,
          expiresAt: record.expiresAt,
        }
      );
    }

    record.status = 'executing';
    persistToDisk();
    return record;
  }

  function completeExecution(actionId, result) {
    const record = actions.get(actionId);
    if (!record) return;
    record.status = 'executed';
    record.consumedAt = new Date().toISOString();
    record.executionResult = result;
    persistToDisk();
  }

  function abortExecution(actionId) {
    const record = actions.get(actionId);
    if (!record) return;
    if (record.status === 'executing') {
      record.status = 'approved';
      persistToDisk();
    }
  }

  function getAction(actionId, identity) {
    const record = getActionRecordOrThrow(actionId);
    assertClusterAccess(record, identity);
    const actorId = identity.userId || identity.sub;
    if (identity.role !== 'Admin' && record.createdBy !== actorId) {
      throw new AuthorizationError('Access denied for this action record.');
    }
    return toPublicSummary(record, approvalBase);
  }

  function listActions(identity) {
    const actorId = identity.userId || identity.sub;
    return Array.from(actions.values())
      .filter((r) => identity.role === 'Admin' || r.createdBy === actorId)
      .map((r) => toPublicSummary(r, approvalBase));
  }

  return {
    prepareAction,
    approveAction,
    rejectAction,
    beginExecution,
    completeExecution,
    abortExecution,
    getAction,
    listActions,
  };
}

function toPublicSummary(record, approvalBase = '') {
  return {
    ...(approvalBase && !record.autoApproved ? { approvalUrl: `${approvalBase}/approve/${record.actionId}` } : {}),
    ...(record.autoApproved ? { confirmationMode: 'chat', autoApproved: true } : {}),
    actionId: record.actionId,
    idempotencyKey: record.idempotencyKey,
    actionType: record.actionType,
    status: record.status,
    summary: record.summary,
    preview: record.preview,
    createdBy: record.createdBy,
    role: record.role,
    clusterId: record.clusterId,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    approvedBy: record.approvedBy,
    approvedAt: record.approvedAt,
    rejectedBy: record.rejectedBy,
    rejectedAt: record.rejectedAt,
    consumedAt: record.consumedAt,
  };
}
