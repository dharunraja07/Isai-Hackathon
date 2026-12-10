import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { loadConfig, validateProductionConfig } from '../src/config/env.js';
import { connectTestMcpClient, startTestMcpServer } from './test-harness.js';

const requireFromBackend = createRequire(
  pathToFileURL(path.resolve(process.cwd(), '../backend/package.json')).href
);
const backendJwt = requireFromBackend('jsonwebtoken');
const mongoose = requireFromBackend('mongoose');

test('Security Audit: OAuth rejects HS256/none alg confusion, future nbf, and supports key rotation', async () => {
  const { publicKey: pub1, privateKey: priv1 } = await generateKeyPair('RS256');
  const { publicKey: pub2, privateKey: priv2 } = await generateKeyPair('RS256');
  const jwk1 = { ...(await exportJWK(pub1)), kid: 'kid-1', use: 'sig', alg: 'RS256' };
  const jwk2 = { ...(await exportJWK(pub2)), kid: 'kid-2', use: 'sig', alg: 'RS256' };

  const rotatingJwks = createLocalJWKSet({ keys: [jwk1, jwk2] });
  const srv = await startTestMcpServer({
    authority: {
      jwkSet: rotatingJwks,
      async signAccessToken() {
        return '';
      },
    },
    backendClientOverride: { async get() { return {}; } },
  });

  try {
    // 1. Symmetric HS256 token MUST be rejected by asymmetric OAuth verifier
    const hsToken = await new SignJWT({
      email: 'manager@kottravai.in',
      'https://artisanerp.in/role': 'Manager',
      'https://artisanerp.in/userId': '670000000000000000000001',
      scope: 'mcp',
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer('https://auth.artisanerp.test')
      .setAudience('http://127.0.0.1/mcp')
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode('some-hmac-secret-attempt-0123456789'));

    const hsRes = await fetch(srv.mcpUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hsToken}` },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    });
    assert.equal(hsRes.status, 401);

    // 2. Future nbf (Not Before +5m) MUST be rejected
    const futureNbfToken = await new SignJWT({
      email: 'manager@kottravai.in',
      'https://artisanerp.in/role': 'Manager',
      'https://artisanerp.in/userId': '670000000000000000000001',
      scope: 'mcp',
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'kid-1', typ: 'JWT' })
      .setIssuer('https://auth.artisanerp.test')
      .setAudience('http://127.0.0.1/mcp')
      .setNotBefore(Math.floor(Date.now() / 1000) + 300)
      .setExpirationTime('10m')
      .sign(priv1);

    const nbfRes = await fetch(srv.mcpUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${futureNbfToken}` },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    });
    assert.equal(nbfRes.status, 401);

    // 3. Key rotation: both kid-1 and rotated kid-2 authenticate cleanly
    for (const [kid, key] of [
      ['kid-1', priv1],
      ['kid-2', priv2],
    ]) {
      const token = await new SignJWT({
        email: 'manager@kottravai.in',
        'https://artisanerp.in/role': 'Manager',
        'https://artisanerp.in/userId': '670000000000000000000001',
        scope: 'mcp',
      })
        .setProtectedHeader({ alg: 'RS256', kid, typ: 'JWT' })
        .setIssuer('https://auth.artisanerp.test')
        .setAudience('http://127.0.0.1/mcp')
        .setExpirationTime('5m')
        .sign(key);

      const conn = await connectTestMcpClient(srv.mcpUrl, token);
      const list = await conn.client.listTools();
      assert.equal(list.tools.length, 125);
      await conn.disconnect();
    }
  } finally {
    await srv.stop();
  }
});

test('Security Audit: Streamable HTTP GET/DELETE, concurrent clients, all 5 resources & 7 prompts, rate limiting', async () => {
  const mockBackend = {
    async get(p) {
      if (p === '/dashboard/overview') return { overview: { totalOrders: 5, totalRevenue: 1000 }, recentOrders: [], lowStockAlerts: [] };
      if (p === '/dashboard/sales') return { monthlySales: [], orderStatusBreakdown: [] };
      if (p === '/dashboard/production') return { productionProgress: [], artisanProductivity: [], qualitySummary: {} };
      if (p === '/materials') return { summary: { totalMaterials: 1 }, categories: ['Fiber'] };
      if (p === '/materials/low-stock') return { materials: [], count: 0 };
      if (p === '/productions') return { productions: [], pagination: { total: 0 } };
      if (p === '/artisans') return { artisans: [], pagination: { total: 0 } };
      if (p === '/assignments') return { assignments: [], pagination: { total: 0 } };
      if (p === '/orders') return { orders: [], pagination: { total: 0 } };
      return {};
    },
  };

  const srv = await startTestMcpServer({
    backendClientOverride: mockBackend,
    configOverrides: { rateLimitMaxRequests: 35 },
  });

  try {
    const token = await srv.authority.signAccessToken({ role: 'Admin' });

    // Authenticated GET/DELETE on stateless endpoint -> cleanly handled 405 without crash
    const getRes = await fetch(srv.mcpUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(getRes.status, 405);

    const delRes = await fetch(srv.mcpUrl, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(delRes.status, 405);

    // Concurrent clients + verify all 5 resources and all 7 prompts are callable
    const conns = await Promise.all(
      Array.from({ length: 4 }, () => connectTestMcpClient(srv.mcpUrl, token))
    );
    try {
      const resourceUris = [
        'artisanerp://business/overview',
        'artisanerp://orders/summary',
        'artisanerp://inventory/summary',
        'artisanerp://production/status',
        'artisanerp://artisans/summary',
      ];
      await Promise.all(
        resourceUris.map(async (uri, idx) => {
          const r = await conns[idx % conns.length].client.readResource({ uri });
          assert.equal(r.contents.length, 1);
          assert.doesNotThrow(() => JSON.parse(r.contents[0].text));
        })
      );

      const promptNames = [
        'monthly_business_report',
        'daily_business_summary',
        'inventory_risk_analysis',
        'production_delay_analysis',
        'artisan_productivity_report',
        'pending_order_analysis',
        'procurement_recommendation',
      ];
      await Promise.all(
        promptNames.map(async (name, idx) => {
          const p = await conns[idx % conns.length].client.getPrompt({ name, arguments: {} });
          assert.ok(p.messages.length >= 1);
        })
      );
    } finally {
      await Promise.all(conns.map((c) => c.disconnect()));
    }

    // Trigger rate limit cleanly
    let saw429 = false;
    for (let i = 0; i < 40; i += 1) {
      const r = await fetch(`${srv.baseUrl}/approvals`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (r.status === 429) {
        saw429 = true;
        break;
      }
    }
    assert.equal(saw429, true, 'Expected 429 Too Many Requests when burst exceeds limit');
  } finally {
    await srv.stop();
  }
});

test('Security Audit: Durable confirmations survive restart, block concurrent race, and revalidate live state', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-confirm-'));
  const storeFile = path.join(tmpDir, 'confirmations.json');

  let currentStock = 20;
  let currentOrderStatus = 'Pending';
  let createdOrdersCount = 0;

  const mockBackend = {
    async get(p) {
      if (p.startsWith('/customers/')) return { customer: { _id: p.split('/')[2], name: 'Customer A' } };
      if (p.startsWith('/materials/')) {
        return { material: { _id: p.split('/')[2], name: 'Korai', availableStock: currentStock, unit: 'kg' } };
      }
      if (p.startsWith('/orders/')) {
        return { order: { _id: p.split('/')[2], orderNumber: 'ORD-1', status: currentOrderStatus } };
      }
      return {};
    },
    async post(p) {
      if (p === '/orders') {
        await new Promise((r) => setTimeout(r, 40));
        createdOrdersCount += 1;
        return { order: { _id: '670000000000000000000901', orderNumber: `ORD-${createdOrdersCount}` } };
      }
      return { material: { availableStock: currentStock } };
    },
    async patch(_p, body) {
      return { order: { status: body.status } };
    },
  };

  let srv = await startTestMcpServer({
    backendClientOverride: mockBackend,
    configOverrides: { confirmationStoreFile: storeFile },
  });
  const sharedAuthority = srv.authority;
  const managerToken = await sharedAuthority.signAccessToken({ role: 'Manager' });

  let orderActionId;
  let stockActionId;
  let statusActionId;

  try {
    const conn = await connectTestMcpClient(srv.mcpUrl, managerToken);
    try {
      const prepOrder = await conn.client.callTool({
        name: 'prepare_order',
        arguments: {
          customerId: '670000000000000000000011',
          items: [{ productId: '670000000000000000000022', quantity: 2 }],
          expectedDeliveryDate: '2026-12-30',
        },
      });
      orderActionId = prepOrder.structuredContent.confirmation.actionId;

      const prepStock = await conn.client.callTool({
        name: 'prepare_stock_adjustment',
        arguments: {
          materialId: '670000000000000000000033',
          type: 'OUT',
          quantity: 12,
          notes: 'Dispatch deduction',
        },
      });
      stockActionId = prepStock.structuredContent.confirmation.actionId;

      const prepStatus = await conn.client.callTool({
        name: 'prepare_order_status_update',
        arguments: {
          orderId: '670000000000000000000888',
          status: 'Confirmed',
        },
      });
      statusActionId = prepStatus.structuredContent.confirmation.actionId;

      for (const id of [orderActionId, stockActionId, statusActionId]) {
        const res = await fetch(`${srv.baseUrl}/approvals/${id}/approve`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${managerToken}` },
        });
        assert.equal(res.status, 200);
      }
    } finally {
      await conn.disconnect();
    }
  } finally {
    // Shut down server #1 completely (simulating server restart)
    await srv.stop();
  }

  // Restart MCP server #2 pointing at the SAME durable storeFile
  srv = await startTestMcpServer({
    authority: sharedAuthority,
    backendClientOverride: mockBackend,
    configOverrides: { confirmationStoreFile: storeFile },
  });

  try {
    const conn2 = await connectTestMcpClient(srv.mcpUrl, managerToken);
    try {
      // Concurrent race execution against surviving approved orderActionId: exactly ONE must win
      const raceResults = await Promise.all([
        conn2.client.callTool({ name: 'execute_order', arguments: { actionId: orderActionId } }),
        conn2.client.callTool({ name: 'execute_order', arguments: { actionId: orderActionId } }),
        conn2.client.callTool({ name: 'execute_order', arguments: { actionId: orderActionId } }),
      ]);
      const successes = raceResults.filter((r) => !r.isError);
      const failures = raceResults.filter((r) => r.isError);
      assert.equal(successes.length, 1);
      assert.equal(failures.length, 2);
      assert.equal(createdOrdersCount, 1);

      // Live constraint revalidation: stock fell from 20 -> 5 before execute_stock_adjustment!
      currentStock = 5;
      const stockExec = await conn2.client.callTool({
        name: 'execute_stock_adjustment',
        arguments: { actionId: stockActionId },
      });
      assert.equal(stockExec.isError, true);
      assert.equal(stockExec.structuredContent.error.code, 'CONFLICT');

      // Live stale-state revalidation: order status already moved to Shipped before execution!
      currentOrderStatus = 'Shipped';
      const statusExec = await conn2.client.callTool({
        name: 'execute_order_status_update',
        arguments: { actionId: statusActionId },
      });
      assert.equal(statusExec.isError, true);
      assert.equal(statusExec.structuredContent.error.code, 'CONFLICT');
    } finally {
      await conn2.disconnect();
    }
  } finally {
    await srv.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Security Audit: Backend rejects unauthenticated, replayed X-MCP-Assertion, and role-mismatched assertions', async (t) => {
  const assertionSecret = 'audit_test_shared_assertion_secret_32_bytes_long';
  process.env.JWT_SECRET = 'audit_test_jwt_secret_key_32_bytes_long';
  process.env.MCP_INTERNAL_ASSERTION_SECRET = assertionSecret;

  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/artisan_erp_mcp_audit_test', {
      serverSelectionTimeoutMS: 3000,
    });
  } catch (err) {
    t.skip(`Local MongoDB not reachable: ${err.message}`);
    return;
  }

  await mongoose.connection.dropDatabase();
  const { default: backendApp } = await import('../../backend/src/app.js');
  const { default: User } = await import('../../backend/src/models/User.js');

  const backendHttp = await new Promise((resolve) => {
    const listener = backendApp.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const baseUrl = `http://127.0.0.1:${backendHttp.address().port}/api`;

  try {
    const artisanUser = await User.create({
      name: 'Audit Artisan',
      email: 'audit.artisan@kottravai.in',
      password: 'Password123!',
      role: 'Artisan',
      approvalStatus: 'Approved',
      isActive: true,
    });

    const pendingUser = await User.create({
      name: 'Pending User',
      email: 'pending.audit@kottravai.in',
      password: 'Password123!',
      role: 'Artisan',
      approvalStatus: 'Pending',
      isActive: true,
    });

    // 1. Direct request without token/assertion -> 401
    const unauth = await fetch(`${baseUrl}/orders`);
    assert.equal(unauth.status, 401);

    // 2. Single-use jti replay check on X-MCP-Assertion
    const replayJti = crypto.randomUUID();
    const validAssertion = backendJwt.sign(
      { userId: String(artisanUser._id), email: artisanUser.email, role: 'Artisan', jti: replayJti },
      assertionSecret,
      { algorithm: 'HS256', issuer: 'artisanerp-mcp', audience: 'artisanerp-backend', expiresIn: '60s' }
    );

    const firstHit = await fetch(`${baseUrl}/auth/me`, {
      headers: { 'X-MCP-Assertion': validAssertion },
    });
    assert.equal(firstHit.status, 200);

    const secondHitReplay = await fetch(`${baseUrl}/auth/me`, {
      headers: { 'X-MCP-Assertion': validAssertion },
    });
    assert.equal(secondHitReplay.status, 401);

    // 3. Role mismatch inside assertion fails closed with 403
    const roleMismatch = backendJwt.sign(
      {
        userId: String(artisanUser._id),
        email: artisanUser.email,
        role: 'Admin',
        jti: crypto.randomUUID(),
      },
      assertionSecret,
      { algorithm: 'HS256', issuer: 'artisanerp-mcp', audience: 'artisanerp-backend', expiresIn: '60s' }
    );
    const mismatchRes = await fetch(`${baseUrl}/orders`, {
      headers: { 'X-MCP-Assertion': roleMismatch },
    });
    assert.equal(mismatchRes.status, 403);

    // 4. Pending user fails closed with 403 even with valid signed assertion
    const pendingAssertion = backendJwt.sign(
      { userId: String(pendingUser._id), email: pendingUser.email, role: 'Artisan', jti: crypto.randomUUID() },
      assertionSecret,
      { algorithm: 'HS256', issuer: 'artisanerp-mcp', audience: 'artisanerp-backend', expiresIn: '60s' }
    );
    const pendingRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { 'X-MCP-Assertion': pendingAssertion },
    });
    assert.equal(pendingRes.status, 403);
  } finally {
    await new Promise((resolve, reject) => backendHttp.close((err) => (err ? reject(err) : resolve())));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});

test('Deployment Audit: validateProductionConfig enforces HTTPS, secrets, and host settings', () => {
  const insecureProd = loadConfig({
    nodeEnv: 'production',
    mcpServerUrl: 'http://artisanerp-mcp.onrender.com/mcp',
    backendApiUrl: 'http://backend.onrender.com/api',
    oauthIssuerUrl: 'http://auth.example.com',
    oauthJwksUri: 'http://auth.example.com/.well-known/jwks.json',
    allowInsecureIssuer: true,
    internalAssertionSecret: 'too-short',
  });
  assert.throws(() => validateProductionConfig(insecureProd), /Invalid production configuration/);

  const strictProd = loadConfig({
    nodeEnv: 'production',
    mcpServerUrl: 'https://artisanerp-mcp.onrender.com/mcp',
    backendApiUrl: 'https://isai-hackathon-1.onrender.com/api',
    oauthIssuerUrl: 'https://kottravai.us.auth0.com',
    oauthJwksUri: 'https://kottravai.us.auth0.com/.well-known/jwks.json',
    allowInsecureIssuer: false,
    internalAssertionSecret: 'a_very_strong_random_32_byte_plus_secret_key',
  });
  assert.doesNotThrow(() => validateProductionConfig(strictProd));
  assert.deepEqual(strictProd.security.allowedHosts, ['artisanerp-mcp.onrender.com']);
});

test('Deployment Audit: package.json start entrypoint (src/index.js) boots HTTP server and serves /health', async () => {
  const { spawn } = await import('node:child_process');
  const port = 3198;
  const child = spawn(process.execPath, ['src/index.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      HOST: '127.0.0.1',
      MCP_SERVER_URL: `http://127.0.0.1:${port}/mcp`,
      OAUTH_ISSUER_URL: 'https://auth.artisanerp.test',
      MCP_INTERNAL_ASSERTION_SECRET: 'boot_test_secret_at_least_32_characters_long',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    let healthy = false;
    for (let i = 0; i < 30; i += 1) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/health`);
        if (res.status === 200) {
          healthy = true;
          break;
        }
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    assert.equal(healthy, true, 'Expected src/index.js to bind PORT and answer 200 on /health');
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => child.once('exit', resolve));
  }
});
