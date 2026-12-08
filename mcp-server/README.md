# ArtisanERP MCP Server

Production-oriented **Model Context Protocol (MCP) Server** for **Kottravai ArtisanERP**, built on the official MCP TypeScript/JavaScript v2 SDK (`@modelcontextprotocol/server`, `@modelcontextprotocol/express`, `@modelcontextprotocol/node`), Node.js ES Modules, Express, `jose`, and Zod v4.

It enables MCP-compatible AI platforms (Claude, ChatGPT Connectors, Gemini CLI, Cursor, MCP Inspector, and custom enterprise agents) to query ERP data, generate operational summaries, and prepare validated write actions safely through authenticated ArtisanERP REST APIs.

---

## Architecture Highlights

- **Single Source of Truth:** Communicates strictly over HTTP/HTTPS with the existing ArtisanERP Express backend (`/api/*`)—no duplicate database or duplicated business calculations.
- **Official MCP v2 SDK:** Uses `McpServer`, `createMcpHandler`, `@modelcontextprotocol/express` (`createMcpExpressApp`, `mcpAuthMetadataRouter`, `requireBearerAuth`), `@modelcontextprotocol/node` (`toNodeHandler`), and `@modelcontextprotocol/server/stdio` (`serveStdio`).
- **OAuth 2.1 Resource Server:** Serves RFC 9728 Protected Resource Metadata (`/.well-known/oauth-protected-resource/mcp`) and RFC 8414 Authorization Server Metadata (`/.well-known/oauth-authorization-server`), verifying Bearer JWTs against JWKS (`issuer`, `audience`, `exp`, `nbf`, token revocation).
- **Cryptographic Backend Identity Assertion:** Mints short-lived HS256 `X-MCP-Assertion` tokens signed with `MCP_INTERNAL_ASSERTION_SECRET`. The backend verifies the signature and resolves live `User` records from MongoDB, enforcing `approvalStatus === 'Approved'` and `isActive === true`.
- **Two-Stage Write Protection:** AI agents cannot self-approve mutations. Write workflows use `prepare_*` -> trusted human approval (`POST /approvals/:actionId/approve`) -> single-use `execute_*` with server-generated `idempotencyKey` mapped to backend `clientRequestId`.
- **RBAC + Scope + Cluster + Ownership Controls:** Enforces `Admin`, `Manager`, and `Artisan` roles, OAuth scopes, `clusterId` isolation, self-only `Artisan` record access, sensitive field stripping (`password`, `bankDetails`, `accountNumber`, `ifscCode`), and append-only redacted JSONL audit logs.

---

## Quick Start (Local Development)

### 1. Configure Environment Variables

In `backend/.env`:
```env
MCP_INTERNAL_ASSERTION_SECRET=your_random_32_byte_shared_secret
```

In `mcp-server/.env` (copy from `.env.example`):
```bash
cp .env.example .env
```
Set matching `MCP_INTERNAL_ASSERTION_SECRET`, `BACKEND_API_URL=http://localhost:5000/api`, and your OAuth 2.1 provider settings (`OAUTH_ISSUER_URL`, `OAUTH_JWKS_URI`, `OAUTH_AUDIENCE`, etc.).

### 2. Install & Run

```bash
cd mcp-server
npm install
npm start        # Starts Streamable HTTP MCP server on PORT (default 3100)
```

For local stdio MCP clients (Claude Desktop / Cursor local):
```bash
npm run start:stdio
```

### 3. Run Automated Tests

```bash
cd mcp-server
npm test
```

If local MongoDB is running on `127.0.0.1:27017`, `tests/integration.test.js` automatically runs an end-to-end suite against the live Express backend in an isolated `artisan_erp_mcp_test` database.

---

## Folder Structure

```text
mcp-server/
├── src/
│   ├── index.js                # Streamable HTTP entrypoint + graceful shutdown
│   ├── stdio.js                # Local stdio transport entrypoint
│   ├── app.js                  # Express + Helmet + CORS + OAuth metadata + /mcp + /approvals
│   ├── server.js               # McpServer factory registering tools, resources, and prompts
│   ├── config/                 # env.js, oauth.js, server.config.js
│   ├── auth/                   # token-verifier.js, permissions.js, authorization.js, identity-context.js
│   ├── middleware/             # request-context.js, rate-limiter.js, error-handler.js
│   ├── services/               # backend-client.js, token.service.js, confirmation.service.js, audit.service.js
│   ├── tools/                  # orders, inventory, artisans, production, procurement, suppliers, attendance, payments, quality, analytics
│   ├── resources/              # 5 artisanerp://* operational JSON resources
│   ├── prompts/                # 7 structured executive & operational prompts
│   └── utils/                  # logger.js, errors.js, response.js, mcp-helpers.js
├── tests/                      # Automated unit & live integration tests
├── .env.example
└── package.json
```

---

## Related Documentation

- [docs/MCP_EXISTING_ARCHITECTURE.md](../docs/MCP_EXISTING_ARCHITECTURE.md)
- [docs/MCP_ARCHITECTURE.md](../docs/MCP_ARCHITECTURE.md)
- [docs/MCP_TOOLS.md](../docs/MCP_TOOLS.md)
- [docs/MCP_AUTHENTICATION.md](../docs/MCP_AUTHENTICATION.md)
- [docs/MCP_DEPLOYMENT.md](../docs/MCP_DEPLOYMENT.md)
