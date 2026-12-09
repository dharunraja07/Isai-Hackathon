import { runAuthorizedResource } from '../utils/mcp-helpers.js';
import { sanitizeData } from '../utils/response.js';

export function registerProductionResources(server, services) {
  const { backendClient } = services;

  server.registerResource(
    'production_status',
    'artisanerp://production/status',
    {
      title: 'ArtisanERP Production Status',
      description: 'Live production plans, status counts, and delayed batch overview.',
      mimeType: 'application/json',
    },
    (uri, ctx) =>
      runAuthorizedResource({ resourceKey: 'production_status', uri, ctx, services }, async (identity) => {
        const data = await backendClient.get('/productions', { page: 1, limit: 30 }, identity);
        const plans = data?.productions || [];
        const now = Date.now();
        const delayed = plans.filter(
          (p) =>
            p.status !== 'Completed' &&
            p.status !== 'Cancelled' &&
            p.expectedEndDate &&
            new Date(p.expectedEndDate).getTime() < now
        );
        return sanitizeData({
          totalPlans: data?.pagination?.total || plans.length,
          delayedCount: delayed.length,
          delayedPlans: delayed,
          productions: plans,
        });
      })
  );
}
