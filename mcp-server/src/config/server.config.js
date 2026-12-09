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
2. Mutating operations follow a two-stage confirmation workflow: call prepare_* tools first to validate inputs and create a pending approval actionId, obtain trusted human approval via the approval endpoint, then call execute_* tools. AI assistants cannot self-approve mutations.
3. Prefer filtered, paginated list queries and summary tools rather than broad unbounded queries.
`.trim();
