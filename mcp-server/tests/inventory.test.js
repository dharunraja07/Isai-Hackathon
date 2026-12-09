import assert from 'node:assert/strict';
import test from 'node:test';
import { connectTestMcpClient, startTestMcpServer } from './test-harness.js';

function createInventoryMockBackend() {
  return {
    async get(path) {
      if (path === '/materials') {
        return {
          materials: [
            { _id: '670000000000000000000201', name: 'Natural Indigo Dye', availableStock: 4, minimumStock: 10, unitCost: 300 },
            { _id: '670000000000000000000202', name: 'Korai Grass Bundle', availableStock: 0, minimumStock: 20, unitCost: 120 },
          ],
          categories: ['Dye', 'Natural Fiber'],
          summary: { totalMaterials: 2, lowStockCount: 2, totalInventoryValue: 1200 },
          pagination: { total: 2, page: 1, limit: 20, totalPages: 1 },
        };
      }
      if (path === '/materials/low-stock') {
        return {
          materials: [
            { _id: '670000000000000000000201', name: 'Natural Indigo Dye', availableStock: 4, minimumStock: 10 },
            { _id: '670000000000000000000202', name: 'Korai Grass Bundle', availableStock: 0, minimumStock: 20 },
          ],
          count: 2,
        };
      }
      if (path === '/materials/670000000000000000000201') {
        return {
          material: { _id: '670000000000000000000201', name: 'Natural Indigo Dye', availableStock: 4, minimumStock: 10 },
          recentMovements: [{ _id: '670000000000000000000301', type: 'Out', quantity: 6 }],
        };
      }
      if (path === '/stock-movements') {
        return {
          movements: [{ _id: '670000000000000000000301', type: 'Out', quantity: 6 }],
          pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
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

test('Inventory tools detect low stock, out-of-stock, movements, and inventory resource', async () => {
  const mockBackend = createInventoryMockBackend();
  const srv = await startTestMcpServer({ backendClientOverride: mockBackend });
  const token = await srv.authority.signAccessToken({ role: 'Manager' });
  const conn = await connectTestMcpClient(srv.mcpUrl, token);

  try {
    const outRes = await conn.client.callTool({ name: 'get_out_of_stock_items', arguments: {} });
    assert.notEqual(outRes.isError, true);
    assert.equal(outRes.structuredContent.count, 1);
    assert.equal(outRes.structuredContent.materials[0].name, 'Korai Grass Bundle');

    const detailsRes = await conn.client.callTool({
      name: 'get_inventory_details',
      arguments: { materialId: '670000000000000000000201' },
    });
    assert.notEqual(detailsRes.isError, true);
    assert.equal(detailsRes.structuredContent.recentMovements.length, 1);

    const summaryRes = await conn.client.callTool({ name: 'get_inventory_summary', arguments: {} });
    assert.notEqual(summaryRes.isError, true);
    assert.equal(summaryRes.structuredContent.summary.outOfStockCount, 1);

    const resource = await conn.client.readResource({ uri: 'artisanerp://inventory/summary' });
    const parsed = JSON.parse(resource.contents[0].text);
    assert.equal(parsed.lowStockCount, 2);
  } finally {
    await conn.disconnect();
    await srv.stop();
  }
});
