import { z } from 'zod';
import { runAuthorizedPrompt } from '../utils/mcp-helpers.js';

export function registerProductionPrompts(server, services) {
  server.registerPrompt(
    'production_delay_analysis',
    {
      title: 'Production Delay Analysis',
      description: 'Investigate delayed production batches, material shortages, quality rejections, and artisan capacity.',
      argsSchema: z.object({}),
    },
    (_args, ctx) =>
      runAuthorizedPrompt({ promptName: 'production_delay_analysis', ctx, services }, () => ({
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Diagnose delayed or blocked production batches in ArtisanERP.
Call get_delayed_production, get_pending_production, get_low_stock_items, and get_failed_quality_checks.
Summarize root causes (raw material shortage, rework bottleneck, or staffing) and propose recovery steps.`,
            },
          },
        ],
      }))
  );

  server.registerPrompt(
    'artisan_productivity_report',
    {
      title: 'Artisan Productivity Report',
      description: 'Evaluate artisan output, attendance consistency, quality rework, and pending wage settlements.',
      argsSchema: z.object({}),
    },
    (_args, ctx) =>
      runAuthorizedPrompt({ promptName: 'artisan_productivity_report', ctx, services }, () => ({
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Compile an artisan cluster productivity & workforce welfare report.
Call get_artisan_productivity, get_attendance_summary, get_payment_summary, and get_quality_summary.
Highlight top contributors, absenteeism patterns, and pending wage obligations.`,
            },
          },
        ],
      }))
  );
}
