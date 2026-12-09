import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { connectTestMcpClient, startTestMcpServer } from './test-harness.js';

const requireFromBackend = createRequire(
  pathToFileURL(path.resolve(process.cwd(), '../backend/package.json')).href
);
const mongoose = requireFromBackend('mongoose');

test('End-to-end integration: MCP Server <-> Live Express Backend <-> MongoDB', async (t) => {
  const assertionSecret = 'integration_test_shared_assertion_secret_32_bytes';
  process.env.JWT_SECRET = 'integration_test_jwt_secret_key_32_bytes';
  process.env.MCP_INTERNAL_ASSERTION_SECRET = assertionSecret;

  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/artisan_erp_mcp_test', {
      serverSelectionTimeoutMS: 3000,
    });
  } catch (err) {
    t.skip(`Local MongoDB not reachable for integration test: ${err.message}`);
    return;
  }

  await mongoose.connection.dropDatabase();

  const { default: backendApp } = await import('../../backend/src/app.js');
  const { default: User } = await import('../../backend/src/models/User.js');
  const { default: Artisan } = await import('../../backend/src/models/Artisan.js');
  const { default: Customer } = await import('../../backend/src/models/Customer.js');
  const { default: Product } = await import('../../backend/src/models/Product.js');
  const { default: RawMaterial } = await import('../../backend/src/models/RawMaterial.js');
  const { default: Supplier } = await import('../../backend/src/models/Supplier.js');
  const { default: PurchaseOrder } = await import('../../backend/src/models/PurchaseOrder.js');
  const { default: Payment } = await import('../../backend/src/models/Payment.js');

  const backendHttp = await new Promise((resolve) => {
    const listener = backendApp.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const backendPort = backendHttp.address().port;
  const backendApiUrl = `http://127.0.0.1:${backendPort}/api`;

  const mcpSrv = await startTestMcpServer({
    configOverrides: {
      backendApiUrl,
      internalAssertionSecret: assertionSecret,
    },
  });

  try {
    // Seed users + domain documents
    const managerUser = await User.create({
      name: 'Meera Manager',
      email: 'meera.mcp@kottravai.in',
      password: 'Password123!',
      role: 'Manager',
      approvalStatus: 'Approved',
      isActive: true,
    });

    const artisanUser = await User.create({
      name: 'Kalaivani Artisan',
      email: 'kalaivani.mcp@kottravai.in',
      password: 'Password123!',
      role: 'Artisan',
      approvalStatus: 'Approved',
      isActive: true,
    });

    const artisanProfile = await Artisan.create({
      name: 'Kalaivani Artisan',
      phone: '9876543210',
      skills: ['Korai Weaving'],
      paymentType: 'Daily wage',
      dailyWage: 650,
      user: artisanUser._id,
    });

    const otherArtisan = await Artisan.create({
      name: 'Selvi Artisan',
      phone: '9876543211',
      skills: ['Natural Dyeing'],
      paymentType: 'Piece-rate',
    });

    const customer = await Customer.create({
      name: 'Poompuhar Heritage Store',
      phone: '9988776655',
      email: 'orders@poompuhar.example.com',
      customerType: 'Wholesale',
    });

    const product = await Product.create({
      name: 'Handwoven Korai Yoga Mat',
      sku: 'KTV-MAT-01',
      category: 'Mats',
      sellingPrice: 1450,
      unit: 'piece',
      isActive: true,
    });

    const supplier = await Supplier.create({
      name: 'Kaveri Natural Fibers',
      phone: '9123456780',
      materialsSupplied: ['Korai Grass'],
    });

    const material = await RawMaterial.create({
      name: 'Dried Korai Grass',
      category: 'Natural Fiber',
      unit: 'kg',
      availableStock: 12,
      minimumStock: 20,
      unitCost: 85,
      supplier: supplier._id,
    });

    const po = await PurchaseOrder.create({
      poNumber: 'PO-2026-10001',
      supplier: supplier._id,
      items: [
        {
          material: material._id,
          materialName: material.name,
          unit: 'kg',
          quantity: 50,
          receivedQuantity: 0,
          unitCost: 85,
          subtotal: 4250,
        },
      ],
      totalAmount: 4250,
      expectedDeliveryDate: new Date(Date.now() + 86400000 * 7),
      status: 'Ordered',
      createdBy: managerUser._id,
    });

    const ownPayment = await Payment.create({
      paymentNumber: 'PAY-2026-10001',
      artisan: artisanProfile._id,
      paymentType: 'Daily wage',
      periodStart: new Date('2026-12-01'),
      periodEnd: new Date('2026-12-05'),
      eligibleWorkingDays: 5,
      dailyWageRate: 650,
      amount: 3250,
      paymentStatus: 'Pending',
      createdBy: managerUser._id,
    });

    const otherPayment = await Payment.create({
      paymentNumber: 'PAY-2026-10002',
      artisan: otherArtisan._id,
      paymentType: 'Daily wage',
      periodStart: new Date('2026-12-01'),
      periodEnd: new Date('2026-12-05'),
      eligibleWorkingDays: 3,
      dailyWageRate: 600,
      amount: 1800,
      paymentStatus: 'Paid',
      createdBy: managerUser._id,
    });

    // Ready probe succeeds against real backend
    const readyRes = await fetch(`${mcpSrv.baseUrl}/ready`);
    assert.equal(readyRes.status, 200);

    // Connect as Manager
    const managerToken = await mcpSrv.authority.signAccessToken({
      userId: String(managerUser._id),
      email: managerUser.email,
      role: 'Manager',
    });
    const managerConn = await connectTestMcpClient(mcpSrv.mcpUrl, managerToken);

    try {
      // New backend endpoint GET /api/materials/:id
      const matRes = await managerConn.client.callTool({
        name: 'get_inventory_details',
        arguments: { materialId: String(material._id) },
      });
      assert.notEqual(matRes.isError, true);
      assert.equal(matRes.structuredContent.material.name, 'Dried Korai Grass');

      // New backend endpoint GET /api/purchase-orders/:id
      const poRes = await managerConn.client.callTool({
        name: 'get_purchase_order_details',
        arguments: { purchaseOrderId: String(po._id) },
      });
      assert.notEqual(poRes.isError, true);
      assert.equal(poRes.structuredContent.purchaseOrder.poNumber, 'PO-2026-10001');

      // Two-stage order creation against real MongoDB
      const prepOrder = await managerConn.client.callTool({
        name: 'prepare_order',
        arguments: {
          customerId: String(customer._id),
          items: [{ productId: String(product._id), quantity: 3 }],
          expectedDeliveryDate: '2026-12-30',
          priority: 'High',
        },
      });
      assert.notEqual(prepOrder.isError, true);
      const { actionId } = prepOrder.structuredContent.confirmation;

      // Approve via trusted HTTP route
      const approveRes = await fetch(`${mcpSrv.baseUrl}/approvals/${actionId}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${managerToken}` },
      });
      assert.equal(approveRes.status, 200);

      // Execute approved order -> persisted in MongoDB with server-computed total (3 * 1450 = 4350)
      const execOrder = await managerConn.client.callTool({
        name: 'execute_order',
        arguments: { actionId },
      });
      assert.notEqual(execOrder.isError, true);
      assert.equal(execOrder.structuredContent.order.totalAmount, 4350);

      // Date-filtered get_orders hits real backend startDate/endDate query
      const filteredOrders = await managerConn.client.callTool({
        name: 'get_orders',
        arguments: {
          startDate: new Date(Date.now() - 86400000).toISOString(),
          endDate: new Date(Date.now() + 86400000).toISOString(),
        },
      });
      assert.notEqual(filteredOrders.isError, true);
      assert.equal(filteredOrders.structuredContent.orders.length, 1);

      // Two-stage stock adjustment updates RawMaterial in MongoDB
      const prepAdj = await managerConn.client.callTool({
        name: 'prepare_stock_adjustment',
        arguments: {
          materialId: String(material._id),
          type: 'In',
          quantity: 15,
          notes: 'Verified warehouse intake',
        },
      });
      const adjActionId = prepAdj.structuredContent.confirmation.actionId;
      await fetch(`${mcpSrv.baseUrl}/approvals/${adjActionId}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${managerToken}` },
      });
      const execAdj = await managerConn.client.callTool({
        name: 'execute_stock_adjustment',
        arguments: { actionId: adjActionId },
      });
      assert.notEqual(execAdj.isError, true);
      const refreshedMat = await RawMaterial.findById(material._id);
      assert.equal(refreshedMat.availableStock, 27);
    } finally {
      await managerConn.disconnect();
    }

    // Connect as Artisan and verify /artisans/me + /payments/:id ownership isolation
    const artisanToken = await mcpSrv.authority.signAccessToken({
      userId: String(artisanUser._id),
      email: artisanUser.email,
      role: 'Artisan',
      artisanId: String(artisanProfile._id),
      scope: 'mcp artisans:read payments:read attendance:read production:read',
    });
    const artisanConn = await connectTestMcpClient(mcpSrv.mcpUrl, artisanToken);

    try {
      const meRes = await artisanConn.client.callTool({
        name: 'get_artisan_details',
        arguments: {},
      });
      assert.notEqual(meRes.isError, true);
      assert.equal(meRes.structuredContent.artisan.name, 'Kalaivani Artisan');

      const ownPayRes = await artisanConn.client.callTool({
        name: 'get_payment_details',
        arguments: { paymentId: String(ownPayment._id) },
      });
      assert.notEqual(ownPayRes.isError, true);
      assert.equal(ownPayRes.structuredContent.payment.amount, 3250);

      // Cross-artisan payment blocked cleanly by real backend (403)
      const otherPayRes = await artisanConn.client.callTool({
        name: 'get_payment_details',
        arguments: { paymentId: String(otherPayment._id) },
      });
      assert.equal(otherPayRes.isError, true);
      assert.equal(otherPayRes.structuredContent.error.code, 'FORBIDDEN');
    } finally {
      await artisanConn.disconnect();
    }
  } finally {
    await mcpSrv.stop();
    await new Promise((resolve, reject) => backendHttp.close((err) => (err ? reject(err) : resolve())));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
