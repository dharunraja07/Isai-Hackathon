import { z } from 'zod';
import { runAuthorizedTool } from '../../utils/mcp-helpers.js';
import { registerWriteOperation } from '../write-operation.js';
import { changedFields, id, isoDate, mergeFields, oid, SELF_WRITE } from './common.js';

const emailOpt = z.string().trim().email().optional();
const partial = (shape) =>
  Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, v.optional()]));

const materialBase = {
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(1).max(60),
  unit: z.string().trim().min(1).max(30),
  minimumStock: z.number().min(0).optional(),
  unitCost: z.number().min(0),
};
const supplierBase = {
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(20),
  email: emailOpt,
  address: z.string().trim().max(300).optional(),
};
const PAYMENT_TYPE = z.enum(['Daily wage', 'Piece-rate']);
const artisanBase = {
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(20),
  skills: z.array(z.string().trim().max(60)).max(20).optional(),
  address: z.string().trim().max(300).optional(),
  location: z.string().trim().max(120).optional(),
  photo: z.string().trim().max(500).optional(),
  joiningDate: isoDate.optional(),
  paymentType: PAYMENT_TYPE.optional(),
  dailyWage: z.number().min(0).optional(),
  isActive: z.boolean().optional(),
};
const wageShape = {
  artisanId: oid,
  workAssignmentId: oid.optional(),
  periodStart: isoDate,
  periodEnd: isoDate,
  rejectionPolicy: z.enum(['exclude_rejected', 'pay_all_completed', 'half_for_rejected']).optional(),
  dailyWageRate: z.number().min(0).optional(),
  notes: z.string().trim().max(400).optional(),
};
const wageBody = (a) => ({
  artisan: a.artisanId,
  workAssignment: a.workAssignmentId,
  periodStart: a.periodStart,
  periodEnd: a.periodEnd,
  rejectionPolicy: a.rejectionPolicy,
  dailyWageRate: a.dailyWageRate,
  notes: a.notes,
});

export function registerOperationsTools(server, services) {
  const { backendClient } = services;

  // ---------- Raw materials ----------
  registerWriteOperation(server, services, {
    name: 'create_material',
    title: 'Create Raw Material',
    description: 'Create a raw material. Opening stock is set via a stock adjustment afterwards for a clean audit trail.',
    inputSchema: z.object({ ...materialBase, availableStock: z.number().min(0).optional() }),
    build: async (args) => ({
      method: 'POST',
      path: '/materials',
      body: args,
      preview: args,
      summary: `Create raw material '${args.name}' (${args.unit})`,
    }),
  });

  registerWriteOperation(server, services, {
    name: 'update_material',
    title: 'Update Raw Material',
    description:
      'Update name, category, unit, minimum stock or unit cost. Stock levels cannot be changed here — use prepare_stock_adjustment.',
    inputSchema: z.object({ materialId: oid, ...partial(materialBase) }),
    build: async (args, identity) => {
      const mid = id(args.materialId, 'materialId');
      const current = (await backendClient.get(`/materials/${mid}`, undefined, identity))?.material;
      return {
        method: 'PUT',
        path: `/materials/${mid}`,
        body: mergeFields(current, args, ['name', 'category', 'unit', 'minimumStock', 'unitCost']),
        preview: { material: current?.name, changes: changedFields(args, ['materialId']) },
        summary: `Update raw material '${current?.name || mid}'`,
      };
    },
  });

  // ---------- Suppliers & purchase receiving ----------
  registerWriteOperation(server, services, {
    name: 'create_supplier',
    title: 'Create Supplier',
    description: 'Create a supplier record.',
    inputSchema: z.object(supplierBase),
    build: async (args) => ({
      method: 'POST',
      path: '/suppliers',
      body: args,
      preview: args,
      summary: `Create supplier '${args.name}'`,
    }),
  });

  registerWriteOperation(server, services, {
    name: 'update_supplier',
    title: 'Update Supplier',
    description: 'Update supplier details (unspecified fields are kept).',
    inputSchema: z.object({ supplierId: oid, ...partial(supplierBase) }),
    build: async (args, identity) => {
      const sid = id(args.supplierId, 'supplierId');
      const current = (await backendClient.get(`/suppliers/${sid}`, undefined, identity))?.supplier;
      return {
        method: 'PUT',
        path: `/suppliers/${sid}`,
        body: mergeFields(current, args, ['name', 'phone', 'email', 'address']),
        preview: { supplier: current?.name, changes: changedFields(args, ['supplierId']) },
        summary: `Update supplier '${current?.name || sid}'`,
      };
    },
  });

  registerWriteOperation(server, services, {
    name: 'receive_purchase_order',
    title: 'Receive Purchase Order Stock',
    description:
      'Record goods received against a purchase order, increasing raw-material stock. Omit items to receive all outstanding quantities.',
    inputSchema: z.object({
      purchaseOrderId: oid,
      items: z
        .array(z.object({ materialId: oid, receiveQuantity: z.number().positive() }))
        .min(1)
        .max(50)
        .optional(),
    }),
    build: async (args, identity) => {
      const pid = id(args.purchaseOrderId, 'purchaseOrderId');
      const po = (await backendClient.get(`/purchase-orders/${pid}`, undefined, identity))?.purchaseOrder;
      return {
        method: 'PATCH',
        path: `/purchase-orders/${pid}/receive`,
        body: args.items
          ? { items: args.items.map((i) => ({ material: i.materialId, receiveQuantity: i.receiveQuantity })) }
          : {},
        preview: { poNumber: po?.poNumber, status: po?.status, receiving: args.items || 'all outstanding' },
        summary: `Receive stock for PO ${po?.poNumber || pid}`,
      };
    },
  });

  // ---------- Workforce ----------
  registerWriteOperation(server, services, {
    name: 'create_artisan',
    title: 'Create Artisan Profile',
    description: 'Create an artisan profile. The artisan code (ART-KTV-###) is generated automatically. Logins come from registration + approval (passwords are never handled over MCP).',
    inputSchema: z.object(artisanBase),
    build: async (args) => ({
      method: 'POST',
      path: '/artisans',
      body: args,
      preview: args,
      summary: `Create artisan '${args.name}'`,
    }),
  });

  registerWriteOperation(server, services, {
    name: 'update_artisan',
    title: 'Update Artisan Profile',
    description: 'Update artisan details such as pay type, daily wage, skills or active status.',
    inputSchema: z.object({ artisanId: oid, ...partial(artisanBase) }),
    build: async (args, identity) => {
      const aid = id(args.artisanId, 'artisanId');
      const current = (await backendClient.get(`/artisans/${aid}`, undefined, identity))?.artisan;
      const existing = { ...current, user: current?.user?._id || current?.user || undefined };
      const body = mergeFields(existing, args, [
        'name', 'phone', 'skills', 'address', 'location', 'photo',
        'joiningDate', 'paymentType', 'dailyWage', 'isActive', 'user',
      ]);
      if (!body.user) delete body.user;
      return {
        method: 'PUT',
        path: `/artisans/${aid}`,
        body,
        preview: { artisan: current?.name, changes: changedFields(args, ['artisanId']) },
        summary: `Update artisan '${current?.name || aid}'`,
      };
    },
  });

  registerWriteOperation(server, services, {
    name: 'mark_attendance',
    title: 'Mark Attendance',
    description: 'Record attendance for one or more artisans. Set overwrite=true to replace existing records for the date.',
    inputSchema: z.object({
      records: z
        .array(
          z.object({
            artisanId: oid,
            date: isoDate,
            status: z.enum(['Present', 'Absent', 'Half-day', 'Leave']),
            checkIn: z.string().trim().max(20).optional(),
            checkOut: z.string().trim().max(20).optional(),
          })
        )
        .min(1)
        .max(100),
      overwrite: z.boolean().optional(),
    }),
    build: async (args) => ({
      method: 'POST',
      path: '/attendance',
      body: {
        overwrite: Boolean(args.overwrite),
        records: args.records.map((r) => ({
          artisan: r.artisanId,
          date: r.date,
          status: r.status,
          checkIn: r.checkIn || '',
          checkOut: r.checkOut || '',
        })),
      },
      preview: {
        recordCount: args.records.length,
        overwrite: Boolean(args.overwrite),
        statusBreakdown: args.records.reduce((m, r) => ({ ...m, [r.status]: (m[r.status] || 0) + 1 }), {}),
      },
      summary: `Mark attendance for ${args.records.length} record(s)`,
    }),
  });

  // ---------- Production & assignments ----------
  registerWriteOperation(server, services, {
    name: 'create_production',
    title: 'Create Production Plan',
    description: 'Create a production plan for an order line; the ERP computes material requirements.',
    inputSchema: z.object({
      orderId: oid,
      productId: oid,
      plannedQuantity: z.number().int().min(1),
      startDate: isoDate.optional(),
      expectedEndDate: isoDate,
    }),
    build: async (args) => ({
      method: 'POST',
      path: '/productions',
      body: {
        order: args.orderId,
        product: args.productId,
        plannedQuantity: args.plannedQuantity,
        startDate: args.startDate,
        expectedEndDate: args.expectedEndDate,
      },
      preview: args,
      summary: `Create production plan (qty ${args.plannedQuantity}) for order ${args.orderId}`,
    }),
  });

  registerWriteOperation(server, services, {
    name: 'assignment_progress_update',
    title: 'Update Assignment Progress',
    description: 'Set the completed quantity on a work assignment (manager-side).',
    inputSchema: z.object({ assignmentId: oid, completedQuantity: z.number().int().min(0) }),
    build: async (args) => ({
      method: 'PATCH',
      path: `/assignments/${id(args.assignmentId, 'assignmentId')}/progress`,
      body: { completedQuantity: args.completedQuantity },
      preview: args,
      summary: `Set assignment ${args.assignmentId} completed quantity to ${args.completedQuantity}`,
    }),
  });

  server.registerTool(
    'update_my_assignment_progress',
    {
      title: 'Update My Assignment Progress',
      description:
        'Artisan self-service: report completed quantity on YOUR OWN work assignment. The ERP rejects assignments belonging to anyone else.',
      inputSchema: z.object({ assignmentId: oid, completedQuantity: z.number().int().min(0) }),
      annotations: SELF_WRITE,
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'update_my_assignment_progress', ctx, services }, async (identity) => ({
        summary: `Progress on assignment ${args.assignmentId} set to ${args.completedQuantity}.`,
        data: await backendClient.patch(
          `/assignments/${id(args.assignmentId, 'assignmentId')}/progress`,
          { completedQuantity: args.completedQuantity },
          identity
        ),
      }))
  );

  // ---------- Payments (Admin-only writes) ----------
  server.registerTool(
    'calculate_wages',
    {
      title: 'Calculate Wages (Preview)',
      description: 'Preview an artisan wage calculation for a period without creating a payment record.',
      inputSchema: z.object(wageShape),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'calculate_wages', ctx, services }, async (identity) => ({
        summary: 'Wage calculation preview generated.',
        data: await backendClient.post('/payments/calculate', wageBody(args), identity),
      }))
  );

  registerWriteOperation(server, services, {
    name: 'create_payment',
    title: 'Create Artisan Payment',
    description: 'Admin only. Create an artisan payment record (wages are recomputed authoritatively by the ERP).',
    inputSchema: z.object({ ...wageShape, markAsPaid: z.boolean().optional() }),
    build: async (args, identity) => {
      const calc = await backendClient.post('/payments/calculate', wageBody(args), identity);
      return {
        method: 'POST',
        path: '/payments',
        body: { ...wageBody(args), markAsPaid: Boolean(args.markAsPaid) },
        preview: { calculation: calc?.calculation, markAsPaid: Boolean(args.markAsPaid) },
        summary: `Create payment for artisan ${args.artisanId} (${args.periodStart} to ${args.periodEnd})`,
      };
    },
  });

  registerWriteOperation(server, services, {
    name: 'payment_status_update',
    title: 'Update Payment Status',
    description: 'Admin only. Mark a payment Pending, Paid or Cancelled.',
    inputSchema: z.object({ paymentId: oid, paymentStatus: z.enum(['Pending', 'Paid', 'Cancelled']) }),
    build: async (args) => ({
      method: 'PATCH',
      path: `/payments/${id(args.paymentId, 'paymentId')}/status`,
      body: { paymentStatus: args.paymentStatus },
      preview: args,
      summary: `Set payment ${args.paymentId} to ${args.paymentStatus}`,
    }),
  });

  // ---------- Quality ----------
  registerWriteOperation(server, services, {
    name: 'create_quality_check',
    title: 'Record Quality Inspection',
    description: 'Record an inspection result. accepted + rejected must equal inspected. Rework inspections need parentQualityCheckId.',
    inputSchema: z.object({
      productionId: oid,
      inspectionType: z.enum(['Initial', 'Rework']).optional(),
      parentQualityCheckId: oid.optional(),
      inspectedQuantity: z.number().int().min(1),
      acceptedQuantity: z.number().int().min(0),
      rejectedQuantity: z.number().int().min(0),
      reworkQuantity: z.number().int().min(0).optional(),
      defects: z.array(z.string().trim().max(100)).max(20).optional(),
      remarks: z.string().trim().max(500).optional(),
      inspectionDate: isoDate.optional(),
    }),
    build: async (args) => ({
      method: 'POST',
      path: '/quality',
      body: {
        production: args.productionId,
        inspectionType: args.inspectionType || 'Initial',
        parentQualityCheck: args.parentQualityCheckId,
        inspectedQuantity: args.inspectedQuantity,
        acceptedQuantity: args.acceptedQuantity,
        rejectedQuantity: args.rejectedQuantity,
        reworkQuantity: args.reworkQuantity,
        defects: args.defects || [],
        remarks: args.remarks || '',
        inspectionDate: args.inspectionDate,
      },
      preview: args,
      summary: `Record ${args.inspectionType || 'Initial'} inspection (${args.acceptedQuantity} accepted / ${args.rejectedQuantity} rejected)`,
    }),
  });

  registerWriteOperation(server, services, {
    name: 'rework_status_update',
    title: 'Update Rework Status',
    description: 'Advance the rework status of a quality check.',
    inputSchema: z.object({
      qualityCheckId: oid,
      reworkStatus: z.enum(['None', 'Pending Rework', 'In Rework', 'Rework Completed']),
      remarks: z.string().trim().max(500).optional(),
    }),
    build: async (args) => ({
      method: 'PATCH',
      path: `/quality/${id(args.qualityCheckId, 'qualityCheckId')}/rework`,
      body: { reworkStatus: args.reworkStatus, remarks: args.remarks },
      preview: args,
      summary: `Set rework status of ${args.qualityCheckId} to ${args.reworkStatus}`,
    }),
  });
}
