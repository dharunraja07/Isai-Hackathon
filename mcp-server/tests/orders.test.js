import assert from 'node:assert/strict';
import test from 'node:test';
import { NotFoundError } from '../src/utils/errors.js';
import { connectTestMcpClient, startTestMcpServer } from './test-harness.js';

function createOrdersMockBackend() {
  return {
    lastCalls: [],
    async get(path, query) {
      this.lastCalls.push({ path, query });
      if (path === '/orders') {
        return {
          orders: [
            {
              _id: '670000000000000000000101',
              orderNumber: 'ORD-2026-10001',
              status: query.status || 'Pending',
              totalAmount: 4200,
            },
          ],
          pagination: { total: 1, page: query.page || 1, limit: query.limit || 20, totalPages: 1 },
        };
      }
      if (path === '/orders/670000000000000000000101') {
        return {
          order: {
            _id: '670000000000000000000101',
            orderNumber: 'ORD-2026-10001',
            status: 'Pending',
            totalAmount: 4200,
          },
        };
      }
      if (path === '/orders/670000000000000000000999') {
        throw new NotFoundError('Order not found.');
      }
      if (path === '/dashboard/overview') {
        return {
          overview: { totalOrders: 12, pendingOrders: 3, totalRevenue: 54000 },
          recentOrders: [],
        };
      }
      if (path === '/dashboard/sales') {
        return {
          monthlySales: [{ month: '2026-12', totalSales: 54000, orderCount: 12 }],
          orderStatusBreakdown: [{ status: 'Pending', count: 3, amount: 12000 }],
        };
      }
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
}

test('Orders tools handle pagination, filters, details lookup, error mapping, and resource/prompt reads', async () => {
  const mockBackend = createOrdersMockBackend();
  const srv = await startTestMcpServer({ backendClientOverride: mockBackend });
  const token = await srv.authority.signAccessToken({ role: 'Manager' });
  const conn = await connectTestMcpClient(srv.mcpUrl, token);

  try {
    const ordersRes = await conn.client.callTool({
      name: 'get_orders',
      arguments: {
        status: 'Pending',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        page: 1,
        limit: 15,
      },
    });
    assert.notEqual(ordersRes.isError, true);
    assert.equal(ordersRes.structuredContent.orders[0].orderNumber, 'ORD-2026-10001');
    const lastCall = mockBackend.lastCalls.at(-1);
    assert.equal(lastCall.query.startDate, '2026-12-01');
    assert.equal(lastCall.query.endDate, '2026-12-31');

    // Invalid ObjectId / path traversal attempt rejected by Zod validation (returns isError tool result, never calls backend)
    const callCountBefore = mockBackend.lastCalls.length;
    const traversalRes = await conn.client.callTool({
      name: 'get_order_details',
      arguments: { orderId: '../../users' },
    });
    assert.equal(traversalRes.isError, true);
    assert.equal(mockBackend.lastCalls.length, callCountBefore);

    // Nonexistent valid ObjectId maps cleanly to NOT_FOUND
    const notFoundRes = await conn.client.callTool({
      name: 'get_order_details',
      arguments: { orderId: '670000000000000000000999' },
    });
    assert.equal(notFoundRes.isError, true);
    assert.equal(notFoundRes.structuredContent.error.code, 'NOT_FOUND');

    // Summary tool + resource + prompt
    const summaryRes = await conn.client.callTool({
      name: 'get_order_summary',
      arguments: {},
    });
    assert.notEqual(summaryRes.isError, true);
    assert.equal(summaryRes.structuredContent.overview.totalRevenue, 54000);

    const resource = await conn.client.readResource({ uri: 'artisanerp://orders/summary' });
    const parsedResource = JSON.parse(resource.contents[0].text);
    assert.equal(parsedResource.pendingCount, 1);

    const prompt = await conn.client.getPrompt({ name: 'pending_order_analysis', arguments: {} });
    assert.equal(prompt.messages[0].role, 'user');
    assert.match(prompt.messages[0].content.text, /get_pending_orders/);
  } finally {
    await conn.disconnect();
    await srv.stop();
  }
});
