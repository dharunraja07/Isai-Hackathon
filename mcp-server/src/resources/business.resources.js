import { runAuthorizedResource } from '../utils/mcp-helpers.js';
import { sanitizeData } from '../utils/response.js';

export function registerBusinessResources(server, services) {
  const { backendClient } = services;

  server.registerResource(
    'business_overview',
    'artisanerp://business/overview',
    {
      title: 'ArtisanERP Business Overview',
      description: 'Real-time KPIs, revenue, order breakdowns, low-stock alerts, and delayed plans.',
      mimeType: 'application/json',
    },
    (uri, ctx) =>
      runAuthorizedResource({ resourceKey: 'business_overview', uri, ctx, services }, async (identity) => {
        const data = await backendClient.get('/dashboard/overview', undefined, identity);
        return sanitizeData(data);
      })
  );

  server.registerResource(
    'artisans_summary',
    'artisanerp://artisans/summary',
    {
      title: 'ArtisanERP Workforce Summary',
      description: 'Active artisan workforce roster summary and recent assignment metrics.',
      mimeType: 'application/json',
    },
    (uri, ctx) =>
      runAuthorizedResource({ resourceKey: 'artisans_summary', uri, ctx, services }, async (identity) => {
        const [artisans, assignments] = await Promise.all([
          backendClient.get('/artisans', { page: 1, limit: 50 }, identity),
          backendClient.get('/assignments', { page: 1, limit: 50 }, identity),
        ]);
        const list = artisans?.artisans || [];
        const activeCount = list.filter((a) => a.isActive).length;
        return sanitizeData({
          totalArtisans: artisans?.pagination?.total || list.length,
          activeArtisans: activeCount,
          recentAssignmentsCount: assignments?.assignments?.length || 0,
          artisans: list.slice(0, 20),
        });
      })
  );
}
