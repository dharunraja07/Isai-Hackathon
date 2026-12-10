import { z } from 'zod';
import { runAuthorizedPrompt } from '../utils/mcp-helpers.js';

const msg = (text) => ({ messages: [{ role: 'user', content: { type: 'text', text } }] });

export function registerPeoplePrompts(server, services) {
  server.registerPrompt(
    'my_work_summary',
    {
      title: 'My Work Summary (Artisan)',
      description: 'Artisan: summarise your assignments, attendance and pending payments.',
      argsSchema: z.object({}),
    },
    (_args, ctx) =>
      runAuthorizedPrompt({ promptName: 'my_work_summary', ctx, services }, () =>
        msg(`Give me a friendly summary of my own work in ArtisanERP.
Call get_my_profile, get_work_assignments, get_artisan_attendance, and get_pending_payments.
List my open assignments with remaining quantities, my recent attendance, and any wages still pending. Only use my own data.`)
      )
  );

  server.registerPrompt(
    'pending_user_review',
    {
      title: 'Pending User Review (Admin)',
      description: 'Admin: review pending registrations and recommend approve/reject.',
      argsSchema: z.object({}),
    },
    (_args, ctx) =>
      runAuthorizedPrompt({ promptName: 'pending_user_review', ctx, services }, () =>
        msg(`Review pending ArtisanERP registrations.
Call get_users with approvalStatus=Pending. For each, show name, email, role and registration date.
Do not approve anyone without my explicit yes: if I ask, use prepare_approve_user, show me the summary, and only call execute_approve_user after I confirm in this chat.`)
      )
  );
}
