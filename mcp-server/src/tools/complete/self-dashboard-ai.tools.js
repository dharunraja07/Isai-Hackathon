import { z } from 'zod';
import { runAuthorizedTool } from '../../utils/mcp-helpers.js';
import { ValidationError } from '../../utils/errors.js';
import { oid, READ_ONLY, SELF_WRITE } from './common.js';

export function registerSelfDashboardAiTools(server, services) {
  const { backendClient } = services;

  server.registerTool(
    'get_my_profile',
    {
      title: 'Get My Profile',
      description:
        'Return the signed-in user\'s account (name, role, approval status). Artisans also receive their linked artisan profile.',
      inputSchema: z.object({}),
      annotations: READ_ONLY,
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_my_profile', ctx, services }, async (identity) => {
        const me = await backendClient.get('/auth/me', undefined, identity);
        let artisan;
        if (identity.role === 'Artisan') {
          artisan = (await backendClient.get('/artisans/me', undefined, identity))?.artisan;
        }
        return {
          summary: `Signed in as ${me?.user?.name || identity.email} (${identity.role}).`,
          data: { user: me?.user, ...(artisan ? { artisan } : {}) },
        };
      })
  );

  server.registerTool(
    'update_my_profile',
    {
      title: 'Update My Profile',
      description:
        'Update your own name, email, phone, address and/or profile picture URL. Self-service only: role, approval and active status can never be changed here. (Uploading an image file is not possible over MCP; give a picture URL instead.)',
      inputSchema: z.object({
        name: z.string().trim().min(2).max(80).optional(),
        email: z.string().trim().email().optional(),
        phone: z.string().trim().max(20).optional(),
        address: z.string().trim().max(300).optional(),
        profilePicture: z.string().trim().url().max(2000).optional(),
      }),
      annotations: SELF_WRITE,
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'update_my_profile', ctx, services }, async (identity) => {
        const fields = ['name', 'email', 'phone', 'address', 'profilePicture'];
        const body = Object.fromEntries(fields.filter((f) => args[f] !== undefined).map((f) => [f, args[f]]));
        if (Object.keys(body).length === 0) {
          throw new ValidationError(`Provide at least one of: ${fields.join(', ')}.`);
        }
        const data = await backendClient.patch('/auth/me', body, identity);
        return { summary: 'Profile updated.', data };
      })
  );

  server.registerTool(
    'get_dashboard_overview',
    {
      title: 'Get Dashboard Overview',
      description:
        'ERP dashboard KPIs. Admins/Managers see business-wide figures; Artisans see only their own dashboard (scoped by the ERP backend).',
      inputSchema: z.object({}),
      annotations: READ_ONLY,
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_dashboard_overview', ctx, services }, async (identity) => ({
        summary: 'Retrieved dashboard overview.',
        data: await backendClient.get('/dashboard/overview', undefined, identity),
      }))
  );

  server.registerTool(
    'get_sales_analytics',
    {
      title: 'Get Sales Analytics',
      description: 'Sales analytics: revenue trends, order status breakdown, top products and customers.',
      inputSchema: z.object({}),
      annotations: READ_ONLY,
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_sales_analytics', ctx, services }, async (identity) => ({
        summary: 'Retrieved sales analytics.',
        data: await backendClient.get('/dashboard/sales', undefined, identity),
      }))
  );

  server.registerTool(
    'get_production_analytics',
    {
      title: 'Get Production Analytics',
      description: 'Production analytics: throughput, status mix, delays and quality outcomes.',
      inputSchema: z.object({}),
      annotations: READ_ONLY,
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_production_analytics', ctx, services }, async (identity) => ({
        summary: 'Retrieved production analytics.',
        data: await backendClient.get('/dashboard/production', undefined, identity),
      }))
  );

  server.registerTool(
    'get_inventory_forecast',
    {
      title: 'Get Inventory Forecast (AI)',
      description: 'AI/ML forecast of raw-material consumption and stock-out risk from the ArtisanERP AI service.',
      inputSchema: z.object({}),
      annotations: READ_ONLY,
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_inventory_forecast', ctx, services }, async (identity) => ({
        summary: 'Generated inventory forecast.',
        data: await backendClient.get('/ai/inventory-forecast', undefined, identity),
      }))
  );

  server.registerTool(
    'get_demand_forecast',
    {
      title: 'Get Demand Forecast (AI)',
      description: 'AI/ML product demand forecast for the next 1-12 months.',
      inputSchema: z.object({ months: z.number().int().min(1).max(12).optional() }),
      annotations: READ_ONLY,
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_demand_forecast', ctx, services }, async (identity) => ({
        summary: `Generated ${args.months || 3}-month demand forecast.`,
        data: await backendClient.get('/ai/demand-forecast', { months: args.months || 3 }, identity),
      }))
  );

  server.registerTool(
    'get_artisan_recommendations',
    {
      title: 'Get Artisan Assignment Recommendations (AI)',
      description:
        'AI-ranked artisans for a production plan. Advisory only — use prepare_work_assignment to actually assign.',
      inputSchema: z.object({ productionId: oid }),
      annotations: READ_ONLY,
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'get_artisan_recommendations', ctx, services }, async (identity) => ({
        summary: 'Generated artisan recommendations.',
        data: await backendClient.get(
          '/ai/artisan-recommendations',
          { productionId: args.productionId },
          identity
        ),
      }))
  );

  server.registerTool(
    'get_daily_briefing',
    {
      title: 'Get Morning Daily Briefing (AI)',
      description:
        'The AI morning briefing for the signed-in user, tailored to their role (Admins/Managers: business priorities; Artisans: their own work).',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, idempotentHint: false, openWorldHint: true },
    },
    (_args, ctx) =>
      runAuthorizedTool({ name: 'get_daily_briefing', ctx, services }, async (identity) => ({
        summary: 'Retrieved daily briefing.',
        data: await backendClient.get('/ai/daily-briefing', undefined, identity),
      }))
  );

  server.registerTool(
    'ask_erp_assistant',
    {
      title: 'Ask ERP Assistant',
      description:
        'Ask the built-in ArtisanERP Gemini assistant a question. Answers are scoped to the caller\'s role by the ERP backend.',
      inputSchema: z.object({
        question: z.string().trim().min(2).max(1000),
        language: z.enum(['en', 'ta']).optional(),
      }),
      annotations: { readOnlyHint: true, idempotentHint: false, openWorldHint: true },
    },
    (args, ctx) =>
      runAuthorizedTool({ name: 'ask_erp_assistant', ctx, services }, async (identity) => ({
        summary: 'ERP assistant responded.',
        data: await backendClient.post(
          '/ai/chat',
          { question: args.question, language: args.language || 'en' },
          identity
        ),
      }))
  );
}
