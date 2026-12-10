export const SERVER_INFO = {
  name: 'artisanerp-mcp',
  title: 'ArtisanERP MCP Server',
  version: '1.0.0',
  description:
    'Multi-platform Model Context Protocol (MCP) server for Kottravai ArtisanERP operations, analytics, procurement, production, workforce, and quality management.',
};

export const SERVER_PAGINATION = {
  defaultLimit: 20,
  maxLimit: 50,
};

export const SERVER_INSTRUCTIONS = `
ArtisanERP MCP Server connects AI assistants safely to Kottravai's ArtisanERP platform.
Security & workflow rules:
1. All requests are authenticated and scoped by your verified role (Admin, Manager, or Artisan) and OAuth scopes.
2. Mutating operations are two-step: call prepare_* first (it validates and shows a preview; NOTHING changes), show the preview to the user and ask them to confirm in this chat, and only after their explicit yes call the matching execute_* tool. Never execute without a clear confirmation for that specific action. Do not send the user to any website or ask them to sign in again; they are already signed in. (If a prepare_* result includes an approvalUrl, that action is configured for strict approval: give the user that link.)
3. Prefer filtered, paginated list queries and summary tools rather than broad unbounded queries.
`.trim();
