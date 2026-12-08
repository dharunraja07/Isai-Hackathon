import assert from 'node:assert/strict';
import test from 'node:test';
import { connectTestMcpClient, startTestMcpServer } from './test-harness.js';

function createMockBackend() {
  return {
    calls: [],
    async get(path, query, identity) {
      this.calls.push({ method: 'GET', path, query, identity });
      if (path === '/artisans/me') {
        return {
          artisan: {
            _id: identity.artisanId || '6700000000000000000000aa',
            name: 'Lakshmi Devi',
            password: 'should-never-leak-hash',
            bankDetails: { accountNumber: '123456789012', ifscCode: 'SBIN0001234' },
          },
          payments: [
            { _id: '6700000000000000000000b1', amount: 1800, paymentStatus: 'Paid' },
          ],
        };
      }
      if (path === '/payments') {
        return {
          payments: [{ _id: '6700000000000000000000b1', amount: 1800 }],
          summary: { totalPaid: 1800, totalPending: 0 },
          pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
        };
      }
      return { ok: true };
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
}

test('Artisan role is denied manager/admin tools and cross-artisan reads, allowed self profile/payments', async () => {
  const mockBackend = createMockBackend();
  const srv = await startTestMcpServer({ backendClientOverride: mockBackend });

  const artisanId = '6700000000000000000000aa';
  const otherArtisanId = '6700000000000000000000bb';

  const artisanToken = await srv.authority.signAccessToken({
    role: 'Artisan',
    artisanId,
    scope: 'mcp artisans:read payments:read attendance:read production:read',
  });

  const conn = await connectTestMcpClient(srv.mcpUrl, artisanToken);

  try {
    // Denied manager-only tools
    const ordersAttempt = await conn.client.callTool({ name: 'get_orders', arguments: {} });
    assert.equal(ordersAttempt.isError, true);
    assert.equal(ordersAttempt.structuredContent.error.code, 'FORBIDDEN');

    const overviewAttempt = await conn.client.callTool({
      name: 'get_business_overview',
      arguments: {},
    });
    assert.equal(overviewAttempt.isError, true);
    assert.equal(overviewAttempt.structuredContent.error.code, 'FORBIDDEN');

    // Denied cross-artisan access
    const otherProfile = await conn.client.callTool({
      name: 'get_artisan_details',
      arguments: { artisanId: otherArtisanId },
    });
    assert.equal(otherProfile.isError, true);
    assert.equal(otherProfile.structuredContent.error.code, 'FORBIDDEN');

    // Allowed own profile + strips sensitive bank/password fields
    const selfProfile = await conn.client.callTool({
      name: 'get_artisan_details',
      arguments: {},
    });
    assert.notEqual(selfProfile.isError, true);
    assert.equal(selfProfile.structuredContent.artisan.name, 'Lakshmi Devi');
    assert.equal(selfProfile.structuredContent.artisan.password, undefined);
    assert.equal(selfProfile.structuredContent.artisan.bankDetails, undefined);

    // Allowed own payments
    const selfPayments = await conn.client.callTool({
      name: 'get_payment_summary',
      arguments: {},
    });
    assert.notEqual(selfPayments.isError, true);
    assert.equal(selfPayments.structuredContent.summary.totalPaid, 1800);
  } finally {
    await conn.disconnect();
    await srv.stop();
  }
});

test('Token missing write scope is rejected even if role is Admin', async () => {
  const mockBackend = createMockBackend();
  const srv = await startTestMcpServer({ backendClientOverride: mockBackend });

  const readOnlyAdmin = await srv.authority.signAccessToken({
    role: 'Admin',
    scope: 'mcp orders:read inventory:read',
  });

  const conn = await connectTestMcpClient(srv.mcpUrl, readOnlyAdmin);
  try {
    const res = await conn.client.callTool({
      name: 'prepare_order',
      arguments: {
        customerId: '670000000000000000000011',
        items: [{ productId: '670000000000000000000022', quantity: 2 }],
        expectedDeliveryDate: '2026-12-20',
      },
    });
    assert.equal(res.isError, true);
    assert.equal(res.structuredContent.error.code, 'FORBIDDEN');
    assert.match(res.structuredContent.error.message, /orders:write/);
  } finally {
    await conn.disconnect();
    await srv.stop();
  }
});
