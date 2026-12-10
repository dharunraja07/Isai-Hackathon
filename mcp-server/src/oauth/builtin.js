import express from 'express';
import { grantScopes, ROLE_SCOPES } from '../auth/role-scopes.js';
import { VALID_ROLES } from '../auth/identity-constants.js';
import { createRateLimiter } from '../middleware/rate-limiter.js';
import { logger } from '../utils/logger.js';
import { pkceChallengeFromVerifier, safeEqual, signToken, verifyToken } from './crypto.js';
import { errorPage, loginPage } from './pages.js';

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);
const PAGE_HEADERS = {
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
};

function oauthError(res, status, error, description) {
  res.set({ 'Cache-Control': 'no-store', Pragma: 'no-cache' });
  return res.status(status).json({ error, error_description: description });
}

function isAllowedRedirect(uri, config) {
  let u;
  try {
    u = new URL(uri);
  } catch {
    return false;
  }
  if (uri.length > 2000 || u.hash) return false;
  if (u.protocol === 'https:') return true;
  if (u.protocol === 'http:' && LOOPBACK.has(u.hostname)) return true;
  const scheme = u.protocol.replace(':', '');
  return config.oauth.allowedRedirectSchemes.includes(scheme);
}

export function createBuiltinOAuth(config, services) {
  const secret = config.oauth.signingSecret;
  const issuer = config.oauth.issuerUrl;
  const audience = config.mcpServerUrl;
  const { backendClient, tokenService, auditService } = services;
  const router = express.Router();
  const form = express.urlencoded({ extended: false, limit: '20kb' });
  const usedCodes = new Map(); // jti -> exp (single-use authorization codes)
  const failedLogins = new Map(); // email -> { count, resetAt }
  const rotated = new Map(); // old refresh jti -> { tokens, until } (60s retry grace)
  function pruneRotated() {
    const now = Date.now();
    for (const [jti, v] of rotated) if (v.until <= now) rotated.delete(jti);
  }

  const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 30 });
  const registerLimiter = createRateLimiter({ windowMs: 60 * 1000, maxRequests: 20 });

  const sign = (purpose, claims, ttl, extra = {}) =>
    signToken(secret, purpose, claims, { issuer, audience, expiresInSeconds: ttl, ...extra });
  const verify = (purpose, token) => verifyToken(secret, purpose, token, { issuer, audience });

  function pruneUsedCodes() {
    const now = Math.floor(Date.now() / 1000);
    for (const [jti, exp] of usedCodes) if (exp <= now) usedCodes.delete(jti);
  }

  function lockedOut(email) {
    const e = failedLogins.get(email);
    return Boolean(e && Date.now() < e.resetAt && e.count >= 8);
  }
  function noteFailure(email) {
    const now = Date.now();
    const e = failedLogins.get(email);
    if (!e || now > e.resetAt) failedLogins.set(email, { count: 1, resetAt: now + 15 * 60 * 1000 });
    else e.count += 1;
  }

  async function issueTokenPair(identity, scopes, clientId) {
    const c = config.oauth;
    const accessClaims = {
      email: identity.email,
      scope: scopes.join(' '),
      client_id: clientId,
      [c.roleClaim]: identity.role,
      [c.userIdClaim]: identity.userId,
      ...(identity.artisanId ? { [c.artisanIdClaim]: identity.artisanId } : {}),
    };
    const accessToken = await sign('access', accessClaims, c.accessTokenTtlSeconds, {
      subject: identity.userId,
    });
    const refreshToken = await sign(
      'refresh',
      { client_id: clientId, scope: scopes.join(' '), identity },
      c.refreshTokenTtlSeconds,
      { subject: identity.userId }
    );
    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: c.accessTokenTtlSeconds,
      refresh_token: refreshToken,
      scope: scopes.join(' '),
    };
  }

  async function authenticateWithErp(email, password) {
    const { token, user } = await backendClient.login(email, password);
    if (!user || !VALID_ROLES.has(user.role)) {
      const err = new Error('Your account role is not supported for AI access.');
      err.statusCode = 403;
      throw err;
    }
    const identity = {
      userId: String(user.id || user._id),
      email: String(user.email).toLowerCase(),
      role: user.role,
      name: user.name,
    };
    if (user.role === 'Artisan') {
      const artisan = await backendClient.artisanProfileFor(token);
      if (artisan?._id) identity.artisanId = String(artisan._id);
    }
    return identity;
  }

  // ---- RFC 7591 Dynamic Client Registration (stateless: client_id is a signed JWT) ----
  router.post('/oauth/register', registerLimiter, async (req, res) => {
    try {
      const body = req.body || {};
      const uris = body.redirect_uris;
      if (!Array.isArray(uris) || uris.length < 1 || uris.length > 10) {
        return oauthError(res, 400, 'invalid_redirect_uri', 'Provide 1-10 redirect_uris.');
      }
      for (const u of uris) {
        if (typeof u !== 'string' || !isAllowedRedirect(u, config)) {
          return oauthError(
            res,
            400,
            'invalid_redirect_uri',
            'redirect_uris must be https:// or http://localhost loopback URLs.'
          );
        }
      }
      const clientName = String(body.client_name || 'MCP client').slice(0, 80);
      const clientId = await sign(
        'client',
        { redirect_uris: uris, client_name: clientName },
        365 * 24 * 3600,
        { subject: 'client' }
      );
      res.set({ 'Cache-Control': 'no-store', Pragma: 'no-cache' });
      return res.status(201).json({
        client_id: clientId,
        client_id_issued_at: Math.floor(Date.now() / 1000),
        client_name: clientName,
        redirect_uris: uris,
        token_endpoint_auth_method: 'none',
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        scope: config.oauth.scopesSupported.join(' '),
      });
    } catch (err) {
      logger.error('Client registration failed', { error: err?.message });
      return oauthError(res, 500, 'server_error', 'Registration failed.');
    }
  });

  async function loadClient(clientId) {
    try {
      const p = await verify('client', String(clientId));
      return { redirectUris: p.redirect_uris || [], name: p.client_name };
    } catch {
      return null;
    }
  }

  // ---- Authorization endpoint ----
  router.get('/oauth/authorize', async (req, res) => {
    res.set(PAGE_HEADERS);
    const q = req.query;
    const client = await loadClient(q.client_id);
    if (!client) return res.status(400).send(errorPage('Unknown or invalid client.'));
    if (!client.redirectUris.includes(q.redirect_uri)) {
      return res.status(400).send(errorPage('redirect_uri does not match the registered client.'));
    }
    const redirectWithError = (error, description) => {
      const u = new URL(q.redirect_uri);
      u.searchParams.set('error', error);
      u.searchParams.set('error_description', description);
      if (q.state) u.searchParams.set('state', String(q.state));
      u.searchParams.set('iss', issuer);
      return res.redirect(302, u.toString());
    };
    if (q.response_type !== 'code') return redirectWithError('unsupported_response_type', 'Only response_type=code is supported.');
    if (q.code_challenge_method !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(String(q.code_challenge || ''))) {
      return redirectWithError('invalid_request', 'PKCE with code_challenge_method=S256 is required.');
    }
    if (q.resource && String(q.resource).replace(/\/+$/, '') !== audience) {
      return redirectWithError('invalid_target', 'Unknown resource.');
    }
    const txn = await sign(
      'txn',
      {
        client_id: String(q.client_id),
        redirect_uri: String(q.redirect_uri),
        code_challenge: String(q.code_challenge),
        state: q.state ? String(q.state).slice(0, 500) : '',
        scope: q.scope ? String(q.scope).slice(0, 1000) : '',
      },
      600
    );
    return res.status(200).send(
      loginPage({ action: '/oauth/authorize', hidden: { txn }, clientName: client.name })
    );
  });

  router.post('/oauth/authorize', form, loginLimiter, async (req, res) => {
    res.set(PAGE_HEADERS);
    let txn;
    try {
      txn = await verify('txn', String(req.body?.txn || ''));
    } catch {
      return res.status(400).send(errorPage('This sign-in session expired. Please start again from your AI client.'));
    }
    const client = await loadClient(txn.client_id);
    if (!client || !client.redirectUris.includes(txn.redirect_uri)) {
      return res.status(400).send(errorPage('Invalid client.'));
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const rerender = (error, status = 401) =>
      res.status(status).send(
        loginPage({ action: '/oauth/authorize', hidden: { txn: req.body.txn }, clientName: client.name, error })
      );
    if (!email || !password) return rerender('Enter your email and password.', 400);
    if (lockedOut(email)) return rerender('Too many failed attempts. Try again in 15 minutes.', 429);

    let identity;
    try {
      identity = await authenticateWithErp(email, password);
    } catch (err) {
      if (err.statusCode === 401) noteFailure(email);
      await auditService.record({
        eventType: 'oauth_login',
        email,
        status: 'denied',
        details: { reason: err.message },
      });
      return rerender(err.statusCode === 502 ? 'ArtisanERP is unreachable right now.' : err.message, err.statusCode || 401);
    }

    const scopes = grantScopes(identity.role, String(txn.scope || '').split(/\s+/).filter(Boolean));
    const code = await sign(
      'code',
      { client_id: txn.client_id, redirect_uri: txn.redirect_uri, code_challenge: txn.code_challenge, scope: scopes.join(' '), identity },
      300
    );
    await auditService.record({
      eventType: 'oauth_login',
      userId: identity.userId,
      email: identity.email,
      role: identity.role,
      clientId: txn.client_id.slice(-12),
      status: 'success',
    });
    const u = new URL(txn.redirect_uri);
    u.searchParams.set('code', code);
    if (txn.state) u.searchParams.set('state', txn.state);
    u.searchParams.set('iss', issuer);
    return res.redirect(302, u.toString());
  });

  // ---- Token endpoint ----
  router.post('/oauth/token', form, createRateLimiter({ windowMs: 60 * 1000, maxRequests: 60 }), async (req, res) => {
    const b = req.body || {};
    try {
      if (b.grant_type === 'authorization_code') {
        let code;
        try {
          code = await verify('code', String(b.code || ''));
        } catch {
          return oauthError(res, 400, 'invalid_grant', 'Authorization code is invalid or expired.');
        }
        pruneUsedCodes();
        if (usedCodes.has(code.jti)) {
          return oauthError(res, 400, 'invalid_grant', 'Authorization code was already used.');
        }
        usedCodes.set(code.jti, code.exp);
        if (!safeEqual(code.client_id, b.client_id || '') || !safeEqual(code.redirect_uri, b.redirect_uri || '')) {
          return oauthError(res, 400, 'invalid_grant', 'client_id or redirect_uri mismatch.');
        }
        const verifier = String(b.code_verifier || '');
        if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || !safeEqual(pkceChallengeFromVerifier(verifier), code.code_challenge)) {
          return oauthError(res, 400, 'invalid_grant', 'PKCE verification failed.');
        }
        const tokens = await issueTokenPair(code.identity, String(code.scope).split(' '), code.client_id);
        res.set({ 'Cache-Control': 'no-store', Pragma: 'no-cache' });
        return res.status(200).json(tokens);
      }

      if (b.grant_type === 'refresh_token') {
        let rt;
        try {
          rt = await verify('refresh', String(b.refresh_token || ''));
        } catch {
          return oauthError(res, 400, 'invalid_grant', 'Refresh token is invalid or expired.');
        }
        if (b.client_id && !safeEqual(rt.client_id, b.client_id)) {
          return oauthError(res, 400, 'invalid_grant', 'client_id mismatch.');
        }

        // Clients often retry or fire two refreshes at once. If this token was rotated within the
        // last minute, hand back the SAME new tokens instead of failing (a failure here makes the
        // client throw the user back to the login page).
        pruneRotated();
        const recent = rotated.get(rt.jti);
        if (recent) {
          res.set({ 'Cache-Control': 'no-store', Pragma: 'no-cache' });
          return res.status(200).json(recent.tokens);
        }
        if (tokenService.isTokenRevoked(rt.jti)) {
          return oauthError(res, 400, 'invalid_grant', 'Refresh token has been used or revoked.');
        }

        // Re-validate the live ERP account (still approved/active, role unchanged).
        // Only a definite "no" from the backend (401/403) ends the session. If the backend is
        // asleep / slow / temporarily failing, do NOT log the user out: tool calls are still
        // checked against the live backend one by one, so access stays safe.
        try {
          await backendClient.get('/auth/me', undefined, rt.identity);
        } catch (err) {
          if (err?.statusCode === 401 || err?.statusCode === 403) {
            return oauthError(res, 400, 'invalid_grant', 'Account is no longer valid. Please sign in again.');
          }
          logger.warn('Backend unavailable during token refresh; keeping session', { error: err?.message });
        }

        const tokens = await issueTokenPair(rt.identity, String(rt.scope).split(' '), rt.client_id);
        tokenService.revokeToken(rt.jti, rt.exp);
        rotated.set(rt.jti, { tokens, until: Date.now() + config.oauth.refreshReuseGraceMs });
        res.set({ 'Cache-Control': 'no-store', Pragma: 'no-cache' });
        return res.status(200).json(tokens);
      }

      return oauthError(res, 400, 'unsupported_grant_type', 'Use authorization_code or refresh_token.');
    } catch (err) {
      logger.error('Token endpoint error', { error: err?.message });
      return oauthError(res, 500, 'server_error', 'Token issuance failed.');
    }
  });

  return { router, ROLE_SCOPES, authenticateWithErp };
}
