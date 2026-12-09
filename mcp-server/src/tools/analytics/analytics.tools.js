import { z } from 'zod';
import { runAuthorizedTool } from '../../utils/mcp-helpers.js';

export function registerAnalyticsTools(server, services) {
  const { backendClient } = services;

  server.registerTool(
    'get_business_overview',
    {
      title: 'Get Business Overview',
      description: 'Retrieve high-level KPIs, order status breakdown, recent orders, low-stock alerts, and delayed plans.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_business_overview', ctx, services }, async (identity) => {
        const data = await backendClient.get('/dashboard/overview', undefined, identity);
        return {
          summary: 'Retrieved ArtisanERP executive business overview.',
          data,
        };
      })
  );

  server.registerTool(
    'get_monthly_revenue',
    {
      title: 'Get Monthly Revenue Analytics',
      description: 'Retrieve monthly revenue series, totals, and top customer/product breakdown.',
      inputSchema: z.object({ months: z.number().int().min(1).max(24).optional() }),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_monthly_revenue', ctx, services }, async (identity) => {
        const [sales, overview] = await Promise.all([
          backendClient.get('/dashboard/sales', undefined, identity),
          backendClient.get('/dashboard/overview', undefined, identity),
        ]);
        const series = sales?.monthlySales || [];
        const sliced = args.months ? series.slice(-args.months) : series;
        return {
          summary: `Retrieved monthly revenue across ${sliced.length} month(s).`,
          data: {
            totalRevenue: overview?.overview?.totalRevenue ?? 0,
            monthlySales: sliced,
            orderStatusBreakdown: sales?.orderStatusBreakdown || [],
          },
        };
      })
  );

  server.registerTool(
    'get_order_trends',
    {
      title: 'Get Order Trends & Demand Insights',
      description: 'Analyze order status trends and AI demand/order recommendations.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_order_trends', ctx, services }, async (identity) => {
        const [sales, demandForecast] = await Promise.all([
          backendClient.get('/dashboard/sales', undefined, identity),
          backendClient.get('/ai/demand-forecast', undefined, identity).catch(() => null),
        ]);
        return {
          summary: 'Generated order trends and demand analytics.',
          data: {
            orderStatusBreakdown: sales?.orderStatusBreakdown || [],
            monthlySales: sales?.monthlySales || [],
            demandForecast,
          },
        };
      })
  );

  server.registerTool(
    'get_inventory_valuation',
    {
      title: 'Get Inventory Valuation',
      description: 'Calculate raw material valuation, category totals, and reorder exposure.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_inventory_valuation', ctx, services }, async (identity) => {
        const [materialsResp, lowStockResp] = await Promise.all([
          backendClient.get('/materials', { page: 1, limit: 50 }, identity),
          backendClient.get('/materials/low-stock', undefined, identity),
        ]);
        return {
          summary: `Total inventory valuation: ${materialsResp?.summary?.totalInventoryValue ?? 0}.`,
          data: {
            summary: materialsResp?.summary || {},
            categories: materialsResp?.categories || [],
            lowStockCount: lowStockResp?.count ?? lowStockResp?.materials?.length ?? 0,
            lowStockMaterials: lowStockResp?.materials || [],
          },
        };
      })
  );

  server.registerTool(
    'get_production_efficiency',
    {
      title: 'Get Production Efficiency',
      description: 'Measure production completion rates, quality pass rate, and schedule adherence.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_production_efficiency', ctx, services }, async (identity) => {
        const [prodResp, qualityResp, prodAnalytics] = await Promise.all([
          backendClient.get('/productions', { page: 1, limit: 50 }, identity),
          backendClient.get('/quality', { page: 1, limit: 20 }, identity),
          backendClient.get('/dashboard/production', undefined, identity),
        ]);
        const plans = prodResp?.productions || [];
        const totalPlanned = plans.reduce((s, p) => s + Number(p.plannedQuantity || 0), 0);
        const totalCompleted = plans.reduce((s, p) => s + Number(p.completedQuantity || 0), 0);
        const now = Date.now();
        const delayedCount = plans.filter(
          (p) =>
            p.status !== 'Completed' &&
            p.status !== 'Cancelled' &&
            p.expectedEndDate &&
            new Date(p.expectedEndDate).getTime() < now
        ).length;

        return {
          summary: 'Computed production completion and quality efficiency metrics.',
          data: {
            totalPlans: plans.length,
            totalPlanned,
            totalCompleted,
            completionRatePct:
              totalPlanned > 0 ? Number(((totalCompleted / totalPlanned) * 100).toFixed(1)) : 0,
            delayedCount,
            qualitySummary: qualityResp?.summary || prodAnalytics?.qualitySummary || {},
            productionProgress: prodAnalytics?.productionProgress || [],
            artisanProductivity: prodAnalytics?.artisanProductivity || [],
          },
        };
      })
  );

  server.registerTool(
    'get_business_alerts',
    {
      title: 'Get Business Alerts',
      description: 'Aggregate urgent operational alerts across low stock, delayed production, pending approvals/orders, and quality rework.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_business_alerts', ctx, services }, async (identity) => {
        const [prodResp, lowStock, quality, pendingPayments] = await Promise.all([
          backendClient.get('/productions', { page: 1, limit: 50 }, identity),
          backendClient.get('/materials/low-stock', undefined, identity),
          backendClient.get('/quality', { page: 1, limit: 20 }, identity),
          backendClient.get('/payments', { page: 1, limit: 10, paymentStatus: 'Pending' }, identity),
        ]);
        const now = Date.now();
        const delayedProductions = (prodResp?.productions || []).filter(
          (p) =>
            p.status !== 'Completed' &&
            p.status !== 'Cancelled' &&
            p.expectedEndDate &&
            new Date(p.expectedEndDate).getTime() < now
        );

        return {
          summary: 'Aggregated real-time operational business alerts.',
          data: {
            lowStockAlerts: lowStock?.materials || [],
            delayedProductions,
            pendingRework: quality?.summary?.pendingRework || 0,
            pendingPaymentsCount: pendingPayments?.pagination?.total || 0,
            pendingPaymentsTotal: pendingPayments?.summary?.totalPending || 0,
          },
        };
      })
  );
}
