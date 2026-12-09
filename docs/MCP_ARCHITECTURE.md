# ArtisanERP MCP Architecture

## System Topology

```text
+-------------------------------------------------------------------+
| MCP-Compatible AI Clients                                         |
| (Claude, ChatGPT, Gemini, Cursor, MCP Inspector, Custom Agents)   |
+---------------------------------+---------------------------------+
                                  |
         Streamable HTTP (/mcp) + OAuth 2.1 Bearer JWT (RS256/ES256)
         OR Local Stdio Transport (src/stdio.js)
                                  v
+-------------------------------------------------------------------+
| ArtisanERP MCP Server (mcp-server/)                               |
|  - @modelcontextprotocol/express + @modelcontextprotocol/node     |
|  - RFC 9728 /.well-known/oauth-protected-resource/mcp             |
|  - RFC 8414 /.well-known/oauth-authorization-server               |
|  - JWT JWKS Verifier + Revocation Registry (jose)                 |
|  - Policy Engine (Role + Scope + Cluster + Ownership)             |
|  - Two-Stage Write Confirmation Store (/approvals/:id/approve)    |
|  - Redacted JSONL Audit Logger                                    |
+---------------------------------+---------------------------------+
                                  |
         HTTPS REST API + Signed Short-Lived X-MCP-Assertion (HS256)
                                  v
+-------------------------------------------------------------------+
| Existing ArtisanERP Express Backend (backend/)                    |
|  - Verifies X-MCP-Assertion against MongoDB User                  |
|  - Enforces approvalStatus === 'Approved' & isActive === true     |
|  - Executes business rules, stock transactions, and validations   |
+-----------------+-------------------------------+-----------------+
                  |                               |
                  v                               v
       MongoDB (artisan_erp)         FastAPI AI Service (ai-service/)
```

---

## Key Architectural Decisions

1. **Zero Business-Logic Duplication:** Inventory deductions, piece-rate / daily wage calculations, order subtotals, and status transition state machines remain exclusively inside `backend/src/controllers/` and `backend/src/services/`.
2. **Backend Enhancements Added Cleanly for MCP Parity:**
   - `GET /api/materials/:id` (`backend/src/controllers/materialController.js`)
   - `GET /api/purchase-orders/:id` (`backend/src/controllers/purchaseOrderController.js`)
   - `GET /api/payments/:id` (`backend/src/controllers/paymentController.js` with `Artisan` ownership check)
   - `GET /api/artisans/me` (`backend/src/controllers/artisanController.js`)
   - `startDate` / `endDate` filtering on `GET /api/orders` (`backend/src/controllers/orderController.js`)
   - Optional `clientRequestId` idempotency guard on `Order` and `PurchaseOrder` creation
   - `X-MCP-Assertion` verification in `backend/src/middleware/authMiddleware.js`
3. **Stateless / Modern + Legacy MCP Protocol Support:** `createMcpHandler` serves modern Streamable HTTP MCP exchanges and stateless HTTP compatibility using a fresh `McpServer` instance per exchange bridged through `toNodeHandler`.
4. **Two-Stage Write Approvals (`prepare_*` -> Approval -> `execute_*`):**
   - `prepare_*` tools only inspect/validate prerequisites and issue a cryptographically random `actionId` (`act_*`) and `idempotencyKey` (UUIDv4) with a configurable TTL (`CONFIRMATION_TTL_MS`).
   - Trusted human operators approve or reject via authenticated REST endpoints `POST /approvals/:actionId/approve` or `POST /approvals/:actionId/reject`.
   - `execute_*` tools require `status === 'approved'`, enforce cluster/actor alignment, transition atomically through `executing` to `executed`, and forward `clientRequestId` to the backend to prevent duplicate records.
