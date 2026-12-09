import { runAuthorizedResource } from '../utils/mcp-helpers.js';
import { sanitizeData } from '../utils/response.js';

export function registerOrderResources(server, services) {
  const { backendClient } = services;

  server.registerResource(
    'orders_summary',
    'artisanerp://orders/summary',
    {
      title: 'ArtisanERP Orders Summary',
      description: 'Current customer order totals by status and most recent orders.',
      mimeType: 'application/json',
    },
    (uri, ctx) =>
      runAuthorizedResource({ resourceKey: 'orders_summary', uri, ctx, services }, async (identity) => {
        const [overview, sales, pending] = await Promise.all([
          backendClient.get('/dashboard/overview', undefined, identity),
          backendClient.get('/dashboard/sales', undefined, identity),
          backendClient.get('/orders', { page: 1, limit: 10, status: 'Pending' }, identity),
        ]);
        return sanitizeData({
          overview: overview?.overview || {},
          orderStatusBreakdown: sales?.orderStatusBreakdown || overview?.orderStatusCounts || [],
          recentOrders: overview?.recentOrders || [],
          pendingOrders: pending?.orders || [],
          pendingCount: pending?.pagination?.total || 0,
        });
      })
  );
}
