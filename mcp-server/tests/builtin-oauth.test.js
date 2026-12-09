import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import net from 'node:net';
import test from 'node:test';
import express from 'express';
import { jwtVerify } from 'jose';
import { createMcpApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { connectTestMcpClient } from './test-harness.js';

const ASSERTION_SECRET = 'test_assertion_secret_value_32_bytes_min!!';
const SIGNING_SECRET = 'test_oauth_signing_secret_value_32_bytes!!';
const hex = (n) => String(n).padStart(24, '0');

const USERS = {
  'admin@t.in': { id: hex(1), name: 'Ada Admin', role: 'Admin', password: 'Admin#123', approvalStatus: 'Approved', isActive: true },
  'manager@t.in': { id: hex(2), name: 'Meera Manager', role: 'Manager', password: 'Mgr#12345', approvalStatus: 'Approved', isActive: true },
  'artisan@t.in': { id: hex(3), name: 'Arun Artisan', role: 'Artisan', password: 'Art#12345', approvalStatus: 'Approved', isActive: true },
  'pending@t.in': { id: hex(4), name: 'Pam Pending', role: 'Artisan', password: 'Pen#12345', approvalStatus: 'Pending', isActive: false },
};
const ARTISAN_PROFILE_ID = hex(99);

async function freePort() {
  return new Promise((resolve) => {
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

async function startStubBackend(calls) {
  const app = express();
  app.use(express.json());
  const ok = (res, data) => res.json({ success: true, message: 'ok', data });
  const fail = (res, status, message) => res.status(status).json({ success: false, message, data: null });

  const byId = (userId) => Object.values(USERS).find((u) => u.id === userId);
  app.use(async (req, res, next) => {
    if (req.path === '/api/auth/login') return next();
    const assertion = req.headers['x-mcp-assertion'];
    let user;
    if (assertion) {
      try {
        const { payload } = await jwtVerify(assertion, new TextEncoder().encode(ASSERTION_SECRET), {
          issuer: 'artisanerp-mcp',
          audience: 'artisanerp-backend',
        });
        user = byId(payload.userId);
        if (user && payload.role !== user.role) return fail(res, 403, 'role mismatch');
      } catch {
        return fail(res, 401, 'bad assertion');
      }
    } else if (String(req.headers.authorization || '').startsWith('Bearer erp-token-')) {
      user = byId(req.headers.authorization.replace('Bearer erp-token-', ''));
    }
    if (!user) return fail(res, 401, 'unauthenticated');
    if (!user.isActive || user.approvalStatus !== 'Approved') return fail(res, 403, 'account inactive');
    req.user = user;
    next();
  });
  const roles = (...allowed) => (req, res, next) =>
    allowed.includes(req.user.role) ? next() : fail(res, 403, `Access denied. Required role: ${allowed.join(' or ')}.`);

  app.post('/api/auth/login', (req, res) => {
    const u = USERS[String(req.body.email).toLowerCase()];
    if (!u || u.password !== req.body.password) return fail(res, 401, 'Invalid email or password.');
    if (u.approvalStatus === 'Pending') return fail(res, 403, 'Your Artisan account is pending administrator approval.');
    if (!u.isActive) return fail(res, 403, 'Your account has been deactivated.');
    return ok(res, { token: `erp-token-${u.id}`, user: { id: u.id, name: u.name, email: req.body.email, role: u.role } });
  });
  app.get('/api/auth/me', (req, res) => ok(res, { user: { id: req.user.id, name: req.user.name, role: req.user.role } }));
  app.get('/api/auth/users', roles('Admin'), (_req, res) => ok(res, { users: Object.entries(USERS).map(([email, u]) => ({ id: u.id, email, name: u.name, role: u.role, approvalStatus: u.approvalStatus })) }));
  app.get('/api/artisans/me', (req, res) =>
    req.user.role === 'Artisan' ? ok(res, { artisan: { _id: ARTISAN_PROFILE_ID, name: req.user.name } }) : fail(res, 404, 'No artisan profile'));
  app.get('/api/orders', roles('Admin', 'Manager'), (_req, res) => ok(res, { orders: [], pagination: { total: 0 } }));
  app.post('/api/customers', roles('Admin', 'Manager'), (req, res) => {
    calls.push({ path: '/customers', by: req.user.role, body: req.body });
    ok(res, { customer: { _id: hex(50), ...req.body } });
  });
  app.patch('/api/assignments/:id/progress', (req, res) => {
    calls.push({ path: `/assignments/${req.params.id}/progress`, by: req.user.role, body: req.body });
    ok(res, { assignment: { _id: req.params.id } });
  });
  const server = await new Promise((resolve) => { const l = app.listen(0, '127.0.0.1', () => resolve(l)); });
  return { url: `http://127.0.0.1:${server.address().port}/api`, server };
}

async function setup() {
  const calls = [];
  const backend = await startStubBackend(calls);
  const port = await freePort();
  const config = loadConfig({
    nodeEnv: 'test',
    host: '127.0.0.1',
    port,
    oauthMode: 'builtin',
    mcpServerUrl: `http://127.0.0.1:${port}/mcp`,
    backendApiUrl: backend.url,
    internalAssertionSecret: ASSERTION_SECRET,
    oauthSigningSecret: SIGNING_SECRET,
    allowInsecureIssuer: true,
    rateLimitMaxRequests: 1000,
    accessTokenTtlSeconds: 3600,
  });
  const { app, close } = createMcpApp(config);
  const server = await new Promise((resolve) => { const l = app.listen(port, '127.0.0.1', () => resolve(l)); });
  const base = `http://127.0.0.1:${port}`;
  return {
    base, calls, config, backend,
    mcpUrl: `${base}/mcp`,
    async stop() {
      await close();
      await new Promise((r) => server.close(r));
      await new Promise((r) => backend.server.close(r));
    },
  };
}

const REDIRECT = 'https://client.example/callback';
const pkce = () => {
  const verifier = crypto.randomBytes(48).toString('base64url');
  return { verifier, challenge: crypto.createHash('sha256').update(verifier).digest('base64url') };
};
const formBody = (o) => new URLSearchParams(o).toString();

async function registerClient(env, redirect = REDIRECT) {
  const r = await fetch(`${env.base}/oauth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ redirect_uris: [redirect], client_name: 'Test Client' }),
  });
  return { status: r.status, body: await r.json() };
}

async function login(env, clientId, email, password, { challenge, scope = '' } = {}) {
  const q = new URLSearchParams({
    response_type: 'code', client_id: clientId, redirect_uri: REDIRECT, state: 'st8',
    code_challenge: challenge, code_challenge_method: 'S256', resource: env.mcpUrl, ...(scope ? { scope } : {}),
  });
  const page = await (await fetch(`${env.base}/oauth/authorize?${q}`)).text();
  const txn = /name="txn" value="([^"]+)"/.exec(page)?.[1];
  assert.ok(txn, 'login page should carry a txn');
  return fetch(`${env.base}/oauth/authorize`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formBody({ txn, email, password }),
  });
}

async function fullFlow(env, email, password, opts = {}) {
  const { body: client } = await registerClient(env);
  const { verifier, challenge } = pkce();
  const res = await login(env, client.client_id, email, password, { challenge, ...opts });
  assert.equal(res.status, 302, `expected redirect, got ${res.status}`);
  const loc = new URL(res.headers.get('location'));
  assert.equal(loc.searchParams.get('state'), 'st8');
  const tokenRes = await fetch(`${env.base}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formBody({ grant_type: 'authorization_code', code: loc.searchParams.get('code'), redirect_uri: REDIRECT, client_id: client.client_id, code_verifier: verifier }),
  });
  return { tokens: await tokenRes.json(), client, verifier, code: loc.searchParams.get('code'), tokenStatus: tokenRes.status };
}

const parse = (r) => r.structuredContent || JSON.parse(r.content[0].text);

test('Built-in OAuth: discovery metadata, client registration rules', async () => {
  const env = await setup();
  try {
    const as = await (await fetch(`${env.base}/.well-known/oauth-authorization-server`)).json();
    assert.equal(as.issuer, env.base);
    assert.equal(as.authorization_endpoint, `${env.base}/oauth/authorize`);
    assert.equal(as.token_endpoint, `${env.base}/oauth/token`);
    assert.equal(as.registration_endpoint, `${env.base}/oauth/register`);
    assert.deepEqual(as.code_challenge_methods_supported, ['S256']);

    const prm = await (await fetch(`${env.base}/.well-known/oauth-protected-resource/mcp`)).json();
    assert.equal(prm.resource, env.mcpUrl);
    assert.ok(prm.authorization_servers.some((s) => s.startsWith(env.base)));

    assert.equal((await registerClient(env)).status, 201);
    assert.equal((await registerClient(env, 'http://evil.example/cb')).status, 400, 'plain-http non-loopback redirect rejected');
    assert.equal((await registerClient(env, 'http://localhost:8123/cb')).status, 201, 'loopback allowed');
    assert.equal((await registerClient(env, 'javascript:alert(1)')).status, 400);

    const unauth = await fetch(env.mcpUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(unauth.status, 401);
    assert.match(unauth.headers.get('www-authenticate') || '', /resource_metadata=/);
  } finally {
    await env.stop();
  }
});

test('Built-in OAuth: Manager signs in with ERP credentials and gets manager access only', async () => {
  const env = await setup();
  try {
    const { tokens } = await fullFlow(env, 'manager@t.in', 'Mgr#12345');
    assert.equal(tokens.token_type, 'Bearer');
    const scopes = tokens.scope.split(' ');
    assert.ok(scopes.includes('orders:write') && scopes.includes('customers:write'));
    assert.ok(!scopes.includes('users:write'), 'Manager must not receive user-admin scope');
    assert.ok(!scopes.includes('payments:write'), 'Manager must not receive payment-write scope');

    const conn = await connectTestMcpClient(env.mcpUrl, tokens.access_token);
    try {
      const orders = await conn.client.callTool({ name: 'get_orders', arguments: {} });
      assert.ok(!orders.isError, 'manager can read orders');

      const users = await conn.client.callTool({ name: 'get_users', arguments: {} });
      assert.ok(users.isError);
      assert.equal(parse(users).error.code, 'FORBIDDEN');

      const pay = await conn.client.callTool({ name: 'prepare_create_payment', arguments: { artisanId: hex(3), periodStart: '2026-01-01', periodEnd: '2026-01-31' } });
      assert.ok(pay.isError, 'payments are admin-only');
    } finally {
      await conn.disconnect();
    }
  } finally {
    await env.stop();
  }
});

test('Built-in OAuth: Artisan is confined to self-service tools', async () => {
  const env = await setup();
  try {
    const { tokens } = await fullFlow(env, 'artisan@t.in', 'Art#12345');
    const scopes = tokens.scope.split(' ');
    assert.deepEqual(scopes.filter((s) => /write/.test(s)), ['progress:write']);

    const conn = await connectTestMcpClient(env.mcpUrl, tokens.access_token);
    try {
      for (const [name, args] of [
        ['get_orders', {}],
        ['prepare_create_customer', { name: 'X Y', phone: '1234567' }],
        ['get_users', {}],
        ['get_customers', {}],
      ]) {
        const r = await conn.client.callTool({ name, arguments: args });
        assert.ok(r.isError, `${name} must be denied to Artisan`);
        assert.equal(parse(r).error.code, 'FORBIDDEN', name);
      }
      const me = await conn.client.callTool({ name: 'get_my_profile', arguments: {} });
      assert.ok(!me.isError);
      assert.equal(parse(me).artisan._id, ARTISAN_PROFILE_ID, 'artisan id resolved at login');

      const prog = await conn.client.callTool({ name: 'update_my_assignment_progress', arguments: { assignmentId: hex(7), completedQuantity: 5 } });
      assert.ok(!prog.isError);
      assert.deepEqual(env.calls.at(-1).by, 'Artisan');
    } finally {
      await conn.disconnect();
    }
  } finally {
    await env.stop();
  }
});

test('Built-in OAuth: two-stage write with browser approval (Manager) and Artisan cannot approve', async () => {
  const env = await setup();
  try {
    const mgr = (await fullFlow(env, 'manager@t.in', 'Mgr#12345')).tokens;
    const conn = await connectTestMcpClient(env.mcpUrl, mgr.access_token);
    try {
      const prep = parse(await conn.client.callTool({ name: 'prepare_create_customer', arguments: { name: 'Lakshmi Stores', phone: '9876543210', customerType: 'Retail' } }));
      const { actionId, approvalUrl } = prep.confirmation;
      assert.equal(approvalUrl, `${env.base}/approve/${actionId}`);

      const early = await conn.client.callTool({ name: 'execute_create_customer', arguments: { actionId } });
      assert.ok(early.isError);
      assert.equal(parse(early).error.code, 'APPROVAL_REQUIRED');
      assert.equal(env.calls.length, 0, 'nothing written before approval');

      // Artisan credentials cannot approve
      const art = await fetch(approvalUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: formBody({ email: 'artisan@t.in', password: 'Art#12345' }) });
      assert.equal(art.status, 403);

      // Manager approves in the browser flow
      const review = await fetch(approvalUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: formBody({ email: 'manager@t.in', password: 'Mgr#12345' }) });
      assert.equal(review.status, 200);
      const html = await review.text();
      assert.match(html, /Lakshmi Stores/);
      const ticket = /name="ticket" value="([^"]+)"/.exec(html)[1];
      const decided = await fetch(`${approvalUrl}/decision`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: formBody({ ticket, decision: 'approve' }) });
      assert.match(await decided.text(), /Approved/);

      const done = await conn.client.callTool({ name: 'execute_create_customer', arguments: { actionId } });
      assert.ok(!done.isError, JSON.stringify(done));
      assert.equal(env.calls.length, 1);
      assert.equal(env.calls[0].by, 'Manager');
      assert.equal(env.calls[0].body.name, 'Lakshmi Stores');

      const replay = await conn.client.callTool({ name: 'execute_create_customer', arguments: { actionId } });
      assert.ok(replay.isError, 'single use');
      assert.equal(env.calls.length, 1);
    } finally {
      await conn.disconnect();
    }
  } finally {
    await env.stop();
  }
});

test('Built-in OAuth: login/PKCE/redirect attacks are rejected', async () => {
  const env = await setup();
  try {
    const { body: client } = await registerClient(env);
    const { challenge } = pkce();

    const bad = await login(env, client.client_id, 'manager@t.in', 'wrong', { challenge });
    assert.equal(bad.status, 401);
    const pending = await login(env, client.client_id, 'pending@t.in', 'Pen#12345', { challenge });
    assert.equal(pending.status, 403);

    // redirect_uri not registered => error page, never a redirect
    const q = new URLSearchParams({ response_type: 'code', client_id: client.client_id, redirect_uri: 'https://attacker.example/cb', code_challenge: challenge, code_challenge_method: 'S256' });
    const r = await fetch(`${env.base}/oauth/authorize?${q}`, { redirect: 'manual' });
    assert.equal(r.status, 400);

    // PKCE is mandatory
    const noPkce = new URLSearchParams({ response_type: 'code', client_id: client.client_id, redirect_uri: REDIRECT, state: 'x' });
    const r2 = await fetch(`${env.base}/oauth/authorize?${noPkce}`, { redirect: 'manual' });
    assert.equal(r2.status, 302);
    assert.equal(new URL(r2.headers.get('location')).searchParams.get('error'), 'invalid_request');

    // Wrong verifier, then code reuse
    const flow = await fullFlow(env, 'manager@t.in', 'Mgr#12345');
    const reuse = await fetch(`${env.base}/oauth/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: formBody({ grant_type: 'authorization_code', code: flow.code, redirect_uri: REDIRECT, client_id: flow.client.client_id, code_verifier: flow.verifier }) });
    assert.equal(reuse.status, 400);

    const { body: c2 } = await registerClient(env);
    const p2 = pkce();
    const res = await login(env, c2.client_id, 'manager@t.in', 'Mgr#12345', { challenge: p2.challenge });
    const code = new URL(res.headers.get('location')).searchParams.get('code');
    const wrong = await fetch(`${env.base}/oauth/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: formBody({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, client_id: c2.client_id, code_verifier: pkce().verifier }) });
    assert.equal(wrong.status, 400);
    assert.equal((await wrong.json()).error, 'invalid_grant');

    // A refresh token must not work as an access token
    const conn401 = await fetch(env.mcpUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${flow.tokens.refresh_token}` }, body: '{}' });
    assert.equal(conn401.status, 401);
    // Garbage / forged tokens
    const forged = await fetch(env.mcpUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer aaa.bbb.ccc' }, body: '{}' });
    assert.equal(forged.status, 401);
  } finally {
    await env.stop();
  }
});

test('Built-in OAuth: refresh rotates, old token dies, deactivated user is cut off', async () => {
  const env = await setup();
  try {
    const flow = await fullFlow(env, 'manager@t.in', 'Mgr#12345');
    const refresh = (rt) => fetch(`${env.base}/oauth/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: formBody({ grant_type: 'refresh_token', refresh_token: rt, client_id: flow.client.client_id }) });

    const r1 = await refresh(flow.tokens.refresh_token);
    assert.equal(r1.status, 200);
    const t2 = await r1.json();
    assert.notEqual(t2.refresh_token, flow.tokens.refresh_token);
    assert.equal((await refresh(flow.tokens.refresh_token)).status, 400, 'rotated-out refresh token is dead');

    USERS['manager@t.in'].isActive = false;
    try {
      assert.equal((await refresh(t2.refresh_token)).status, 400, 'deactivated account cannot refresh');
      const conn = await connectTestMcpClient(env.mcpUrl, t2.access_token);
      const r = await conn.client.callTool({ name: 'get_orders', arguments: {} });
      assert.ok(r.isError, 'live ERP check blocks an already-issued token for a deactivated user');
      await conn.disconnect();
    } finally {
      USERS['manager@t.in'].isActive = true;
    }
  } finally {
    await env.stop();
  }
});
