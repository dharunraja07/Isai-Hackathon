import { z } from 'zod';
import { runAuthorizedPrompt } from '../utils/mcp-helpers.js';

export function registerBusinessPrompts(server, services) {
  server.registerPrompt(
    'monthly_business_report',
    {
      title: 'Monthly Business Report',
      description: 'Generate an executive monthly ArtisanERP performance brief across orders, revenue, production, and wages.',
      argsSchema: z.object({
        month: z.string().trim().optional().describe('Target month (e.g. 2026-12 or December 2026)'),
      }),
    },
    (args, ctx) =>
      runAuthorizedPrompt({ promptName: 'monthly_business_report', ctx, services }, () => ({
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Prepare a comprehensive monthly ArtisanERP business report${args?.month ? ` for ${args.month}` : ''}.
Use the following tools before writing conclusions:
1. get_business_overview and get_monthly_revenue for revenue & KPI figures
2. get_order_summary and get_order_trends for fulfillment rates
3. get_production_efficiency and get_quality_summary for manufacturing & quality health
4. get_payment_summary and get_inventory_valuation for cash & stock posture
Present concise metrics, anomalies, and prioritized recommendations.`,
            },
          },
        ],
      }))
  );

  server.registerPrompt(
    'daily_business_summary',
    {
      title: 'Daily Business Summary',
      description: 'Morning operations briefing covering pending orders, attendance, alerts, and urgent tasks.',
      argsSchema: z.object({
        date: z.string().trim().optional().describe('Target ISO date (YYYY-MM-DD)'),
      }),
    },
    (args, ctx) =>
      runAuthorizedPrompt({ promptName: 'daily_business_summary', ctx, services }, () => ({
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Generate today's daily operations briefing for Kottravai ArtisanERP${args?.date ? ` (${args.date})` : ''}.
Call get_business_alerts, get_pending_orders, get_attendance_summary${args?.date ? ` (date: ${args.date})` : ''}, and get_delayed_production.
Highlight critical blockers first, followed by actionable recommendations.`,
            },
          },
        ],
      }))
  );

  server.registerPrompt(
    'pending_order_analysis',
    {
      title: 'Pending Order Analysis',
      description: 'Analyze open customer orders, delivery risk, and material/production readiness.',
      argsSchema: z.object({}),
    },
    (_args, ctx) =>
      runAuthorizedPrompt({ promptName: 'pending_order_analysis', ctx, services }, () => ({
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Review all pending customer orders in ArtisanERP.
Call get_pending_orders, get_pending_production, and get_low_stock_items.
Identify orders at risk of missing expectedDeliveryDate and recommend production or procurement actions.`,
            },
          },
        ],
      }))
  );
}
