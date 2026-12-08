import { z } from 'zod';
import { runAuthorizedPrompt } from '../utils/mcp-helpers.js';

export function registerInventoryPrompts(server, services) {
  server.registerPrompt(
    'inventory_risk_analysis',
    {
      title: 'Inventory Risk Analysis',
      description: 'Evaluate stockouts, low-stock raw materials, consumption velocity, and reorder urgency.',
      argsSchema: z.object({
        category: z.string().trim().optional().describe('Optional raw material category filter'),
      }),
    },
    (args, ctx) =>
      runAuthorizedPrompt({ promptName: 'inventory_risk_analysis', ctx, services }, () => ({
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Run a raw material inventory risk audit${args?.category ? ` focused on category "${args.category}"` : ''}.
Call get_inventory_summary, get_low_stock_items, get_out_of_stock_items, and get_pending_purchase_orders.
Rank materials by stockout severity and note which low-stock items already have open purchase orders.`,
            },
          },
        ],
      }))
  );

  server.registerPrompt(
    'procurement_recommendation',
    {
      title: 'Procurement Recommendation',
      description: 'Recommend purchase orders for low-stock raw materials grouped by preferred suppliers.',
      argsSchema: z.object({}),
    },
    (_args, ctx) =>
      runAuthorizedPrompt({ promptName: 'procurement_recommendation', ctx, services }, () => ({
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Generate a raw material procurement plan for Kottravai ArtisanERP.
Call get_low_stock_items, get_suppliers, and get_pending_purchase_orders.
Recommend suggested reorder quantities and matching suppliers, and prepare draft purchase orders using prepare_purchase_order only if requested by the operator.`,
            },
          },
        ],
      }))
  );
}
