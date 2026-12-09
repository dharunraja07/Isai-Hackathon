import assert from 'node:assert/strict';
import test from 'node:test';
import { connectTestMcpClient, startTestMcpServer } from './test-harness.js';

function createProductionMockBackend() {
  const pastDate = new Date(Date.now() - 86400000 * 3).toISOString();
  const futureDate = new Date(Date.now() + 86400000 * 5).toISOString();

  return {
    async get(path) {
      if (path === '/productions') {
        return {
          productions: [
            { _id: '670000000000000000000401', planNumber: 'PRD-2026-001', status: 'In Progress', plannedQuantity: 100, completedQuantity: 40, expectedEndDate: pastDate },
            { _id: '670000000000000000000402', planNumber: 'PRD-2026-002', status: 'Completed', plannedQuantity: 50, completedQuantity: 50, expectedEndDate: futureDate },
          ],
          pagination: { total: 2, page: 1, limit: 50, totalPages: 1 },
        };
      }
      if (path === '/quality') {
        return {
          qualityChecks: [
            { _id: '670000000000000000000501', inspectedQuantity: 40, acceptedQuantity: 35, rejectedQuantity: 5, reworkStatus: 'Pending Rework' },
          ],
          summary: { totalInspected: 40, totalAccepted: 35, totalRejected: 5, acceptanceRate: 87.5, pendingRework: 5 },
          pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
        };
      }
      if (path === '/dashboard/production') {
        return { productionProgress: [], artisanProductivity: [], inventoryStock: [], qualitySummary: {} };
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

test('Production & Quality tools detect delayed plans, failed quality checks, and efficiency KPIs', async () => {
  const mockBackend = createProductionMockBackend();
  const srv = await startTestMcpServer({ backendClientOverride: mockBackend });
  const token = await srv.authority.signAccessToken({ role: 'Admin' });
  const conn = await connectTestMcpClient(srv.mcpUrl, token);

  try {
    const delayedRes = await conn.client.callTool({ name: 'get_delayed_production', arguments: {} });
    assert.notEqual(delayedRes.isError, true);
    assert.equal(delayedRes.structuredContent.count, 1);
    assert.equal(delayedRes.structuredContent.productions[0].planNumber, 'PRD-2026-001');

    const failedQc = await conn.client.callTool({ name: 'get_failed_quality_checks', arguments: {} });
    assert.notEqual(failedQc.isError, true);
    assert.equal(failedQc.structuredContent.count, 1);

    const effRes = await conn.client.callTool({ name: 'get_production_efficiency', arguments: {} });
    assert.notEqual(effRes.isError, true);
    assert.equal(effRes.structuredContent.completionRatePct, 60);

    const resource = await conn.client.readResource({ uri: 'artisanerp://production/status' });
    const parsed = JSON.parse(resource.contents[0].text);
    assert.equal(parsed.delayedCount, 1);
  } finally {
    await conn.disconnect();
    await srv.stop();
  }
});
