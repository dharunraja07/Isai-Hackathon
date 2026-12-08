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
