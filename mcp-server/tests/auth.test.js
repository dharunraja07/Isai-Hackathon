import assert from 'node:assert/strict';
import test from 'node:test';
import { connectTestMcpClient, startTestMcpServer } from './test-harness.js';

const noopBackend = {
  async get() {
    return {};
  },
  async post() {
    return {};
  },
  async put() {
    return {};
  },
  async patch() {
    return {};
  },
};

test('OAuth metadata discovery and Bearer challenge enforcement', async () => {
  const srv = await startTestMcpServer({ backendClientOverride: noopBackend });
  try {
    const healthRes = await fetch(`${srv.baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, 'ok');

    const prmRes = await fetch(`${srv.baseUrl}/.well-known/oauth-protected-resource/mcp`);
    assert.equal(prmRes.status, 200);
    const prm = await prmRes.json();
    assert.equal(prm.resource, 'http://127.0.0.1/mcp');
    assert.ok(Array.isArray(prm.authorization_servers));

    const asRes = await fetch(`${srv.baseUrl}/.well-known/oauth-authorization-server`);
    assert.equal(asRes.status, 200);
    const asMeta = await asRes.json();
    assert.equal(asMeta.issuer, 'https://auth.artisanerp.test');

    // Missing token -> 401 + WWW-Authenticate header
    const unauthRes = await fetch(srv.mcpUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    });
    assert.equal(unauthRes.status, 401);
    const wwwAuth = unauthRes.headers.get('www-authenticate') || '';
    assert.match(wwwAuth, /Bearer/i);
    assert.match(wwwAuth, /resource_metadata=/i);
  } finally {
    await srv.stop();
  }
});

test('Rejects expired, wrong-audience, wrong-issuer, missing-role, and revoked tokens', async () => {
  const srv = await startTestMcpServer({ backendClientOverride: noopBackend });
  try {
    const expired = await srv.authority.signAccessToken({ expiresIn: '-10s' });
    const wrongAud = await srv.authority.signAccessToken({ audience: 'https://other.api' });
    const wrongIss = await srv.authority.signAccessToken({ issuer: 'https://evil.example.com' });
    const missingRole = await srv.authority.signAccessToken({ omitRole: true });
    const revokedJti = 'revoked-token-123';
    const revoked = await srv.authority.signAccessToken({ jti: revokedJti });
    srv.services.tokenService.revokeToken(revokedJti);

    for (const badToken of [expired, wrongAud, wrongIss, missingRole, revoked, 'not-a-jwt']) {
      const res = await fetch(srv.mcpUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${badToken}`,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      });
      assert.equal(res.status, 401, 'Expected 401 for rejected token');
    }
  } finally {
    await srv.stop();
  }
});

test('Valid OAuth Bearer token connects via MCP client and lists tools, resources, and prompts', async () => {
  const srv = await startTestMcpServer({ backendClientOverride: noopBackend });
  const token = await srv.authority.signAccessToken({ role: 'Admin' });
  const conn = await connectTestMcpClient(srv.mcpUrl, token);

  try {
    const toolsList = await conn.client.listTools();
    assert.ok(toolsList.tools.length >= 40);
    const toolNames = new Set(toolsList.tools.map((t) => t.name));
    assert.ok(toolNames.has('get_orders'));
    assert.ok(toolNames.has('prepare_order'));
    assert.ok(toolNames.has('execute_order'));
    assert.ok(toolNames.has('prepare_stock_adjustment'));
    assert.ok(toolNames.has('get_business_overview'));

    const resourcesList = await conn.client.listResources();
    assert.equal(resourcesList.resources.length, 5);

    const promptsList = await conn.client.listPrompts();
    assert.equal(promptsList.prompts.length, 7);
  } finally {
    await conn.disconnect();
    await srv.stop();
  }
});
