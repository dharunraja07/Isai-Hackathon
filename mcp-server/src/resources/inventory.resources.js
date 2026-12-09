import { runAuthorizedResource } from '../utils/mcp-helpers.js';
import { sanitizeData } from '../utils/response.js';

export function registerInventoryResources(server, services) {
  const { backendClient } = services;

  server.registerResource(
    'inventory_summary',
    'artisanerp://inventory/summary',
    {
      title: 'ArtisanERP Inventory Summary',
      description: 'Raw material inventory valuation, categories, and low-stock risk materials.',
      mimeType: 'application/json',
    },
    (uri, ctx) =>
      runAuthorizedResource({ resourceKey: 'inventory_summary', uri, ctx, services }, async (identity) => {
        const [materials, lowStock] = await Promise.all([
          backendClient.get('/materials', { page: 1, limit: 20 }, identity),
          backendClient.get('/materials/low-stock', undefined, identity),
        ]);
        return sanitizeData({
          summary: materials?.summary || {},
          categories: materials?.categories || [],
          lowStockCount: lowStock?.count ?? lowStock?.materials?.length ?? 0,
          lowStockMaterials: lowStock?.materials || [],
        });
      })
  );
}
