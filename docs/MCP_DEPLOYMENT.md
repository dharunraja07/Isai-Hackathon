# ArtisanERP MCP Deployment Guide

## 1. Deployment Target: Render

Deploy `mcp-server/` as a dedicated Render Web Service alongside the existing `backend/` and `ai-service/` services.

> **External Setup Status:** Render live provisioning and external Auth0/IdP tenant credentials are **Pending external configuration**—supply your tenant values via Render Environment Variables before going live.

### Render Service Configuration

- **Root Directory:** `mcp-server`
- **Environment:** `Node` (Node.js 20+ / 22+ / 24+)
- **Build Command:** `npm ci --omit=dev`
- **Start Command:** `npm start`
- **Health Check Path:** `/health`

### Required Production Environment Variables

Configure these in **Render Dashboard -> Environment**:

| Variable | Example / Notes |
|---|---|
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` |
| `PORT` | Injected automatically by Render |
| `MCP_SERVER_URL` | `https://<your-mcp-service>.onrender.com/mcp` |
| `BACKEND_API_URL` | `https://isai-hackathon-1.onrender.com/api` |
| `MCP_INTERNAL_ASSERTION_SECRET` | **Must exactly match** the `MCP_INTERNAL_ASSERTION_SECRET` set on the `backend` Render service (minimum 32 random characters) |
| `OAUTH_ISSUER_URL` | `https://<your-tenant>.us.auth0.com` (HTTPS required in production) |
| `OAUTH_JWKS_URI` | `https://<your-tenant>.us.auth0.com/.well-known/jwks.json` |
| `OAUTH_AUTHORIZATION_ENDPOINT` | `https://<your-tenant>.us.auth0.com/authorize` |
| `OAUTH_TOKEN_ENDPOINT` | `https://<your-tenant>.us.auth0.com/oauth/token` |
| `OAUTH_AUDIENCE` | `https://<your-mcp-service>.onrender.com/mcp` |
| `OAUTH_ALLOW_INSECURE_ISSUER` | `false` |
| `ALLOWED_ORIGINS` | `https://isai-hackathon.vercel.app,https://claude.ai,https://chatgpt.com` |

---

## 2. Client Connection Configurations

### Claude Desktop / Claude Code / Cursor (Remote HTTP with OAuth)

Add your deployed endpoint URL:
```text
https://<your-mcp-service>.onrender.com/mcp
```

### Claude Desktop / Cursor (Local Stdio Mode)

```json
{
  "mcpServers": {
    "artisanerp": {
      "command": "node",
      "args": ["D:/Isai Hackathon/mcp-server/src/stdio.js"],
      "env": {
        "BACKEND_API_URL": "http://localhost:5000/api",
        "MCP_INTERNAL_ASSERTION_SECRET": "<same-secret-as-backend>",
        "STDIO_USER_EMAIL": "manager@kottravai.in",
        "STDIO_USER_ROLE": "Manager"
      }
    }
  }
}
```

### MCP Inspector Verification

Run against a local or remote server:
```bash
npx @modelcontextprotocol/inspector http://localhost:3100/mcp
```
