import express from 'express';
import { createRateLimiter } from '../middleware/rate-limiter.js';
import { signToken, verifyToken } from './crypto.js';
import { approvalPage, errorPage, loginPage, messagePage } from './pages.js';

const PAGE_HEADERS = {
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
};

/**
 * Browser-based human approval for prepare_* actions. The approver signs in with
 * their ERP credentials; only Admin/Manager can approve (and Managers only their own
 * prepared actions) — enforced by confirmationService.
 */
export function createApprovalUi(config, services, authenticateWithErp) {
  const { confirmationService, auditService } = services;
  const secret = config.oauth.signingSecret;
  const issuer = config.mcpServerUrl;
  const audience = config.mcpServerUrl;
  const router = express.Router();
  const form = express.urlencoded({ extended: false, limit: '20kb' });
  const limiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 30 });
  const ACTION_ID = /^act_[a-f0-9]{32}$/;

  router.get('/approve/:actionId', (req, res) => {
    res.set(PAGE_HEADERS);
    if (!ACTION_ID.test(req.params.actionId)) return res.status(400).send(errorPage('Invalid action id.'));
    return res.send(
      loginPage({
        action: `/approve/${req.params.actionId}`,
        hidden: {},
        heading: 'Approve an AI-requested change',
        blurb: 'Sign in with your ArtisanERP account to review and approve or reject this change.',
        submitLabel: 'Sign in & review',
      })
    );
  });

  router.post('/approve/:actionId', form, limiter, async (req, res) => {
    res.set(PAGE_HEADERS);
    const { actionId } = req.params;
    if (!ACTION_ID.test(actionId)) return res.status(400).send(errorPage('Invalid action id.'));
    const retry = (error, status = 401) =>
      res.status(status).send(
        loginPage({
          action: `/approve/${actionId}`,
          hidden: {},
          heading: 'Approve an AI-requested change',
          error,
          submitLabel: 'Sign in & review',
        })
      );
    let identity;
    try {
      identity = await authenticateWithErp(
        String(req.body?.email || '').trim().toLowerCase(),
        String(req.body?.password || '')
      );
    } catch (err) {
      return retry(err.message, err.statusCode || 401);
    }
    if (!['Admin', 'Manager'].includes(identity.role)) {
      return retry('Only Admin or Manager accounts can approve changes.', 403);
    }
    let action;
    try {
      action = confirmationService.getAction(actionId, identity);
    } catch (err) {
      return res.status(err.statusCode || 400).send(errorPage(err.message));
    }
    const ticket = await signToken(secret, 'approver', { identity, actionId }, {
      issuer,
      audience,
      expiresInSeconds: 300,
    });
    return res.send(
      approvalPage({
        action: `/approve/${actionId}/decision`,
        ticket,
        summary: action.summary,
        preview: action.preview,
        status: action.status,
        approverName: identity.name || identity.email,
        role: identity.role,
      })
    );
  });

  router.post('/approve/:actionId/decision', form, limiter, async (req, res) => {
    res.set(PAGE_HEADERS);
    const { actionId } = req.params;
    let ticket;
    try {
      ticket = await verifyToken(secret, 'approver', String(req.body?.ticket || ''), { issuer, audience });
    } catch {
      return res.status(400).send(errorPage('Your review session expired. Please reopen the approval link.'));
    }
    if (ticket.actionId !== actionId) return res.status(400).send(errorPage('Ticket does not match this action.'));
    const identity = ticket.identity;
    try {
      if (req.body?.decision === 'approve') {
        confirmationService.approveAction(actionId, identity);
        await auditService.record({ eventType: 'approval_granted', userId: identity.userId, email: identity.email, role: identity.role, actionId, status: 'success' });
        return res.send(messagePage('Approved', 'Approved. Go back to your AI assistant and ask it to execute the action.'));
      }
      if (req.body?.decision === 'reject') {
        confirmationService.rejectAction(actionId, identity, 'Rejected via approval page');
        await auditService.record({ eventType: 'approval_rejected', userId: identity.userId, email: identity.email, role: identity.role, actionId, status: 'success' });
        return res.send(messagePage('Rejected', 'The action was rejected and can no longer be executed.', false));
      }
      return res.status(400).send(errorPage('Unknown decision.'));
    } catch (err) {
      return res.status(err.statusCode || 400).send(errorPage(err.message));
    }
  });

  return router;
}
