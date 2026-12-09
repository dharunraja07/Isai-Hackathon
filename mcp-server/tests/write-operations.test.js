import assert from 'node:assert/strict';
import test from 'node:test';
import { connectTestMcpClient, startTestMcpServer } from './test-harness.js';

function createWriteMockBackend() {
  return {
    posted: [],
    async get(path) {
      if (path.startsWith('/customers/')) {
        return { customer: { _id: '670000000000000000000011', name: 'Meenakshi Emporium' } };
      }
      if (path.startsWith('/materials/')) {
        return { material: { _id: '670000000000000000000033', name: 'Banana Fiber', unit: 'kg', availableStock: 25 } };
      }
      return {};
    },
    async post(path, body, identity) {
      this.posted.push({ path, body, identity });
      if (path === '/orders') {
        return {
          order: {
            _id: '670000000000000000000099',
            orderNumber: 'ORD-2026-99001',
            status: 'Pending',
          },
        };
      }
      return { material: { _id: '670000000000000000000033', availableStock: 35 } };
    },
    async put() {
      return {};
    },
    async patch() {
      return {};
    },
  };
}

test('Two-stage confirmation enforces human approval, single-use execution, rejection, and cluster isolation', async () => {
  const mockBackend = createWriteMockBackend();
  const srv = await startTestMcpServer({ backendClientOverride: mockBackend });

  const managerToken = await srv.authority.signAccessToken({
    userId: '670000000000000000000001',
    role: 'Manager',
    clusterId: 'cluster-madurai',
  });
  const otherClusterManagerToken = await srv.authority.signAccessToken({
    userId: '670000000000000000000002',
    role: 'Manager',
    clusterId: 'cluster-kovai',
  });
  const artisanToken = await srv.authority.signAccessToken({
    userId: '670000000000000000000003',
    role: 'Artisan',
    clusterId: 'cluster-madurai',
  });

  const conn = await connectTestMcpClient(srv.mcpUrl, managerToken);

  try {
    // Stage 1: prepare_order
    const prep = await conn.client.callTool({
      name: 'prepare_order',
      arguments: {
        customerId: '670000000000000000000011',
        items: [{ productId: '670000000000000000000022', quantity: 5 }],
        expectedDeliveryDate: '2026-12-25',
      },
    });
    assert.notEqual(prep.isError, true);
    const { actionId, idempotencyKey, status } = prep.structuredContent.confirmation;
    assert.equal(status, 'pending');
    assert.ok(actionId.startsWith('act_'));
    assert.ok(idempotencyKey);

    // Stage 2 blocked before human approval (prevents AI self-approval)
    const unapprovedExec = await conn.client.callTool({
      name: 'execute_order',
      arguments: { actionId },
    });
    assert.equal(unapprovedExec.isError, true);
    assert.equal(unapprovedExec.structuredContent.error.code, 'APPROVAL_REQUIRED');
    assert.equal(mockBackend.posted.length, 0);

    // Artisan cannot approve
    const artisanApproveRes = await fetch(`${srv.baseUrl}/approvals/${actionId}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${artisanToken}` },
    });
    assert.equal(artisanApproveRes.status, 403);

    // Cross-cluster Manager cannot approve
    const crossClusterApproveRes = await fetch(`${srv.baseUrl}/approvals/${actionId}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${otherClusterManagerToken}` },
    });
    assert.equal(crossClusterApproveRes.status, 403);

    // Trusted human manager approves
    const approveRes = await fetch(`${srv.baseUrl}/approvals/${actionId}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${managerToken}` },
    });
    assert.equal(approveRes.status, 200);
    const approveBody = await approveRes.json();
    assert.equal(approveBody.data.action.status, 'approved');

    // Stage 2 execution succeeds once with idempotencyKey -> clientRequestId
    const execOk = await conn.client.callTool({
      name: 'execute_order',
      arguments: { actionId },
    });
    assert.notEqual(execOk.isError, true);
    assert.equal(execOk.structuredContent.order.orderNumber, 'ORD-2026-99001');
    assert.equal(mockBackend.posted.length, 1);
    assert.equal(mockBackend.posted[0].body.clientRequestId, idempotencyKey);

    // Replay with same actionId is blocked (single-use)
    const replayExec = await conn.client.callTool({
      name: 'execute_order',
      arguments: { actionId },
    });
    assert.equal(replayExec.isError, true);
    assert.equal(replayExec.structuredContent.error.code, 'CONFLICT');
    assert.equal(mockBackend.posted.length, 1);

    // Prepare stock adjustment -> reject -> execution blocked
    const stockPrep = await conn.client.callTool({
      name: 'prepare_stock_adjustment',
      arguments: {
        materialId: '670000000000000000000033',
        type: 'In',
        quantity: 10,
        notes: 'Cycle count adjustment',
      },
    });
    const stockActionId = stockPrep.structuredContent.confirmation.actionId;
    const rejectRes = await fetch(`${srv.baseUrl}/approvals/${stockActionId}/reject`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${managerToken}`,
      },
      body: JSON.stringify({ reason: 'Incorrect quantity' }),
    });
    assert.equal(rejectRes.status, 200);

    const execRejected = await conn.client.callTool({
      name: 'execute_stock_adjustment',
      arguments: { actionId: stockActionId },
    });
    assert.equal(execRejected.isError, true);
    assert.equal(execRejected.structuredContent.error.code, 'CONFLICT');
  } finally {
    await conn.disconnect();
    await srv.stop();
  }
});

test('Expired pending action cannot be approved or executed', async () => {
  const mockBackend = createWriteMockBackend();
  const srv = await startTestMcpServer({
    backendClientOverride: mockBackend,
    configOverrides: { confirmationTtlMs: 25 },
  });

  const managerToken = await srv.authority.signAccessToken({ role: 'Manager' });
  const conn = await connectTestMcpClient(srv.mcpUrl, managerToken);

  try {
    const prep = await conn.client.callTool({
      name: 'prepare_order',
      arguments: {
        customerId: '670000000000000000000011',
        items: [{ productId: '670000000000000000000022', quantity: 2 }],
        expectedDeliveryDate: '2026-12-25',
      },
    });
    const { actionId } = prep.structuredContent.confirmation;

    await new Promise((r) => setTimeout(r, 60));

    const approveRes = await fetch(`${srv.baseUrl}/approvals/${actionId}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${managerToken}` },
    });
    assert.equal(approveRes.status, 409);

    const execRes = await conn.client.callTool({
      name: 'execute_order',
      arguments: { actionId },
    });
    assert.equal(execRes.isError, true);
    assert.equal(execRes.structuredContent.error.code, 'CONFLICT');
  } finally {
    await conn.disconnect();
    await srv.stop();
  }
});
