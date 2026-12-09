# Deploying the ArtisanERP MCP server on Render (backend already deployed)

You already have the **backend** on Render. The MCP server is a *second* Render web service that sits in front of it.

```
AI client (Claude / ChatGPT / Cursor) ──OAuth + MCP──▶  artisanerp-mcp  ──signed assertion──▶  your existing backend ──▶ MongoDB
                                                    (NEW Render service)                      (redeploy, 1 env var)
```

Users sign in on the MCP server's own login page with their **normal ArtisanERP email + password**.
Their ERP role (Admin / Manager / Artisan) decides what the AI can do. No Auth0 needed.

## 0. Prerequisites
- This branch pushed to the GitHub repo Render already watches.
- Backend URL, e.g. `https://isai-hackathon-1.onrender.com`.
- Two random secrets: run `openssl rand -hex 32` twice (call them **A** and **B**).

## 1. Update the EXISTING backend service (required, ~2 min)
The backend must contain this branch's code (it verifies the `X-MCP-Assertion` header) and share secret **A**.

1. Render → your backend service → **Environment** → add  
   `MCP_INTERNAL_ASSERTION_SECRET` = **A**
2. **Manual Deploy → Deploy latest commit** (from this branch).
3. Check: `https://<backend>/api/health` (or any public route) responds.

## 2. Create the MCP service

### Option A — Blueprint (one click)
Render → **New → Blueprint** → pick the repo → it reads `/render.yaml` and proposes *only* `artisanerp-mcp`.
Fill the prompted values, then go to step 3.

### Option B — Manual
Render → **New → Web Service** → same repo, then:

| Field | Value |
|---|---|
| Name | `artisanerp-mcp` (the name decides the URL) |
| Root Directory | `mcp-server` |
| Runtime | Node |
| Build Command | `npm ci --omit=dev` |
| Start Command | `npm start` |
| Health Check Path | `/health` |
| Instances | **1** (do not scale out) |
| Plan | **Starter** or higher (free plan sleeps → AI clients time out on the first call) |
| Region | Same region as the backend |

## 3. Environment variables for the MCP service

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `OAUTH_MODE` | `builtin` |
| `MCP_SERVER_URL` | `https://artisanerp-mcp.onrender.com/mcp` — **must equal the service's real URL + `/mcp`** |
| `BACKEND_API_URL` | `https://<your-backend>.onrender.com/api` |
| `MCP_INTERNAL_ASSERTION_SECRET` | **A** (identical to the backend) |
| `MCP_OAUTH_SIGNING_SECRET` | **B** (different from A, ≥ 32 chars; keep it stable — changing it signs everyone out) |
| `OAUTH_ALLOW_INSECURE_ISSUER` | `false` |
| `ALLOWED_ORIGINS` | `https://claude.ai,https://chatgpt.com` (+ any web client you use) |

Optional: `RATE_LIMIT_MAX_REQUESTS`, `OAUTH_ACCESS_TOKEN_TTL_SECONDS` (3600), `MCP_HIDE_UNAUTHORIZED_TOOLS` (see docs/MCP_AUTHENTICATION.md).
The server **refuses to start** in production if a secret is missing/short or `MCP_SERVER_URL` is not https — check the deploy log if it fails.

> If Render gives the service a different URL than you guessed (name taken → random suffix), correct `MCP_SERVER_URL` and redeploy.

## 4. Verify (copy-paste)
```bash
M=https://artisanerp-mcp.onrender.com
curl -s $M/health                                              # {"status":"ok",...}
curl -s $M/.well-known/oauth-authorization-server | head -c 300  # issuer == $M
curl -s -o /dev/null -w "%{http_code}\n" -X POST $M/mcp -H 'Content-Type: application/json' -d '{}'   # 401 (good: auth required)
curl -s $M/ready                                               # backend reachable
```

## 5. Connect an AI client
- **Claude.ai / Claude Desktop (web connector):** Settings → Connectors → *Add custom connector* → URL `https://artisanerp-mcp.onrender.com/mcp` → Connect → a ArtisanERP sign-in page opens → log in.
- **Claude Code:** `claude mcp add --transport http artisanerp https://artisanerp-mcp.onrender.com/mcp` then `/mcp` to sign in.
- **ChatGPT / Cursor / others:** add as a remote MCP server with the same URL; OAuth client registration is automatic.

## 6. Smoke test per role (5 min)
1. **Admin** — "list pending users" → works; "prepare to create customer X" → returns an `approvalUrl`; open it, sign in, **Approve**; tell the AI "execute it".
2. **Manager** — "show open orders" works; "list users" / "create a payment" are **denied**.
3. **Artisan** — "show my assignments", "my pending payments" work; "list orders" / "create customer" are **denied**; "set progress to 12 on assignment …" works.

## How approvals work
Anything that changes data is two-stage: the AI calls `prepare_*` (nothing changes), a human opens the `approvalUrl`, signs in and clicks **Approve**, then the AI calls `execute_*` (single-use, expires in 10 min). Artisans cannot approve; Managers can approve only what they prepared; Admins can approve any.

## Operating notes / limits (read these)
- **Single instance only.** Rate limits, single-use auth codes and refresh-token revocation are in memory.
- **Render's disk is ephemeral.** Pending approvals (`data/confirmations.json`) and the audit file (`logs/mcp-audit.jsonl`) are lost on redeploy/restart. Pending approvals only live 10 min (re-prepare if lost). For durable audit, stream logs to a log drain, or attach a Render Disk mounted at `/opt/render/project/src/mcp-server/data` and `.../logs`.
- **Restarts don't log users out**: tokens are stateless and signed with `MCP_OAUTH_SIGNING_SECRET`. Rotating that secret does.
- **Deactivating a user in ArtisanERP takes effect immediately** (every tool call is re-checked against the backend; refresh is refused).
- **Not exposed over MCP on purpose:** self-registration, password login (done on the OAuth page), creating Manager accounts (would put a password into the AI transcript), and product-image file upload (binary).
- **Secrets rotation:** change A on both services at once; change B only when you want everyone to re-login.

## Troubleshooting
| Symptom | Cause / fix |
|---|---|
| Deploy fails at start with a config error | Read the log; usually missing/short `MCP_OAUTH_SIGNING_SECRET` or `MCP_SERVER_URL` not https |
| Connector says "couldn't connect" / times out | Free plan asleep → use Starter; or `MCP_SERVER_URL` ≠ real URL |
| Login page: "Invalid email or password" | Same credentials as the ERP frontend; account must be *Approved* and active |
| Tools return 401 "assertion" errors | `MCP_INTERNAL_ASSERTION_SECRET` differs between services, or backend not redeployed from this branch |
| Tools return 404 on `/api/...` | `BACKEND_API_URL` missing `/api` |
| `Invalid Host` 403 | `MCP_SERVER_URL` hostname doesn't match the hostname clients use (custom domain? set `ALLOWED_HOSTS`) |
