# ArtisanERP MCP Authentication & Authorization Model

## 1. OAuth 2.1 Resource Server Flow

The MCP server exposes discovery metadata per MCP Authorization specifications:

- `GET /.well-known/oauth-protected-resource/mcp` (RFC 9728 Protected Resource Metadata)
- `GET /.well-known/oauth-authorization-server` (RFC 8414 Authorization Server Metadata)

Unauthenticated requests to `/mcp` receive `401 Unauthorized` with:
```http
WWW-Authenticate: Bearer error="invalid_token", resource_metadata="https://<host>/.well-known/oauth-protected-resource/mcp"
```

---

## 2. Access Token Verification (`src/auth/token-verifier.js`)

Every Bearer JWT presented to `/mcp` or `/approvals/*` is verified cryptographically using `jose` against the Authorization Server's JWKS endpoint (`OAUTH_JWKS_URI`):

- Signature verified asymmetrically (`RS256` / `ES256`)
- `iss` must match `OAUTH_ISSUER_URL`
- `aud` must match `OAUTH_AUDIENCE`
- `exp` and `nbf` enforced with minimal 5-second clock skew tolerance
- `jti` checked against the token revocation store (`tokenService.isTokenRevoked`)
- Role claim checked strictly against allowlisted roles (`Admin`, `Manager`, `Artisan`)
- Identity must include `userId` (`https://artisanerp.in/userId`) or `email`

---

## 3. Cryptographic Backend Assertion (`X-MCP-Assertion`)

Never trusting unsigned headers, `backend-client.js` signs a short-lived (default `60s`) HS256 JWT per upstream REST call using `MCP_INTERNAL_ASSERTION_SECRET`:

```json
{
  "iss": "artisanerp-mcp",
  "aud": "artisanerp-backend",
  "sub": "<userId-or-email>",
  "userId": "<ObjectId>",
  "email": "manager@kottravai.in",
  "role": "Manager"
}
```

In `backend/src/middleware/authMiddleware.js`, `protect()` validates `X-MCP-Assertion`, loads the live `User` document from MongoDB, and rejects pending, rejected, or deactivated users with `403`.

---

## 4. Two-Stage Write Approval Flow

```text
AI Assistant                MCP Server (/mcp)         Human Operator (/approvals)      Backend (/api)
    |                              |                             |                           |
    |-- prepare_order(args) ------>|                             |                           |
    |                              |-- validates customer/items ---------------------------->|
    |<-- { actionId, pending } ----|                             |                           |
    |                              |                             |                           |
    |-- execute_order(actionId) -->|                             |                           |
    |<-- 409 APPROVAL_REQUIRED ----|                             |                           |
    |                              |                             |                           |
    |                              |<-- POST /approvals/:id/approve (OAuth Bearer) ----------|
    |                              |-- marks approved ---------->|                           |
    |                              |                             |                           |
    |-- execute_order(actionId) -->|                             |                           |
    |                              |-- consumes single-use token + forwards clientRequestId >|
    |<-- 200 Created Order --------|<--------------------------------------------------------|
```

Security properties enforced by `src/services/confirmation.service.js`:
- AI tools cannot approve actions (`approveAction` is only exposed on authenticated HTTP `/approvals/:actionId/approve`).
- Artisans cannot approve writes (`403 Forbidden`).
- Managers cannot approve writes across `clusterId` boundaries (`403 Forbidden`).
- Expired, rejected, or already executed `actionId` values return `409 Conflict`.


---

## Built-in authorization server (`OAUTH_MODE=builtin`)

The MCP server can act as its own OAuth 2.1 authorization server, authenticating users against the ArtisanERP backend login:

- Discovery: `/.well-known/oauth-authorization-server`, `/.well-known/oauth-protected-resource/mcp`
- Dynamic client registration: `POST /oauth/register` (stateless; redirect URIs must be `https://` or `http://localhost`)
- `GET/POST /oauth/authorize` — login page, **PKCE (S256) mandatory**, single-use 5-min codes
- `POST /oauth/token` — `authorization_code` and rotating `refresh_token` (refresh re-validates the live ERP account and role)
- Tokens are HS256, signed with purpose-bound keys derived from `MCP_OAUTH_SIGNING_SECRET` (a refresh/code/approval token can never be used as an access token)
- Scopes granted = the user's role scopes (`src/auth/role-scopes.js`): Admin = all; Manager = all except `users:*` and `payments:write`; Artisan = read-own + `progress:write`
- Login is rate limited (per IP, plus 8 failures/15 min per email); `/approve/:actionId` offers browser approval of prepared actions

`OAUTH_MODE=external` (Auth0/Keycloak/...) is unchanged and still rejects symmetric/`none` algorithms.

`MCP_HIDE_UNAUTHORIZED_TOOLS=true` hides tools a role cannot use from `tools/list`. It is off by default because the SDK
rejects calls to hidden tools before the audit layer, so probing of hidden tools would not be audit-logged.


---

## Confirmation modes and session behaviour (v1.2)

- `MCP_APPROVAL_MODE=chat` (default): `prepare_*` is pre-approved and the AI must get the user's explicit yes **in the chat** before `execute_*`. No browser redirect and no re-login per task. `execute_*` remains single-use, role-checked and audit-logged.
- `MCP_APPROVAL_MODE=browser`: strict mode; each change needs approval on `/approve/:actionId`.
- `MCP_BROWSER_APPROVAL_ACTIONS=a,b`: action types that always need browser approval, even in chat mode.
- Session: 8h access token (`OAUTH_ACCESS_TOKEN_TTL_SECONDS`), 30-day rotating refresh token. A refresh retried within `OAUTH_REFRESH_REUSE_GRACE_MS` (60s) returns the same tokens, and a sleeping/failing backend no longer forces a re-login (only a definite 401/403 from the backend ends the session). Every tool call is still checked live against the backend.
