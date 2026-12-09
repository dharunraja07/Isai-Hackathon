import { runAuthorizedResource } from '../utils/mcp-helpers.js';
import { sanitizeData } from '../utils/response.js';

export function registerPeopleResources(server, services) {
  const { backendClient } = services;

  server.registerResource(
    'me_profile',
    'artisanerp://me/profile',
    {
      title: 'My ArtisanERP Profile',
      description: 'The signed-in user\'s account and role (artisan profile included for Artisans).',
      mimeType: 'application/json',
    },
    (uri, ctx) =>
      runAuthorizedResource({ resourceKey: 'me_profile', uri, ctx, services }, async (identity) => {
        const me = await backendClient.get('/auth/me', undefined, identity);
        const artisan =
          identity.role === 'Artisan'
            ? (await backendClient.get('/artisans/me', undefined, identity))?.artisan
            : undefined;
        return sanitizeData({ user: me?.user, ...(artisan ? { artisan } : {}) });
      })
  );

  server.registerResource(
    'users_pending',
    'artisanerp://users/pending',
    {
      title: 'Pending User Registrations',
      description: 'Admin only. Accounts waiting for approval.',
      mimeType: 'application/json',
    },
    (uri, ctx) =>
      runAuthorizedResource({ resourceKey: 'users_pending', uri, ctx, services }, async (identity) => {
        const data = await backendClient.get('/auth/users', undefined, identity);
        return sanitizeData({
          pending: (data?.users || []).filter((u) => u.approvalStatus === 'Pending'),
        });
      })
  );
}
