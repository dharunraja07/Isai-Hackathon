# ArtisanERP — Existing Architecture Analysis for MCP Integration

> **Phase 1 Deliverable:** Ground-truth architectural inspection of `d:\Isai Hackathon` prior to building `mcp-server/`.

---

## 1. Existing Backend Architecture

- **Runtime & Framework:** Node.js (ES Modules `"type": "module"`), Express `^4.21.2`, Mongoose `^8.12.1`, JWT (`jsonwebtoken`), `bcryptjs`, `multer`, `cloudinary`.
- **Entry Points:**
  - `backend/src/server.js` — Loads `.env`, calls `connectDB()`, starts HTTP server on `process.env.PORT || 5000`.
  - `backend/src/app.js` — Configures security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`), strict browser CORS allowlist (`localhost:5173`, `https://isai-hackathon.vercel.app`, Vercel preview regex), JSON/URL-encoded body limit (`2mb`), in-memory rate limiters on `/api/auth/login`, `/api/auth/register`, and `/api/ai`, mounts 16 REST route modules under `/api/*`, and provides standardized 404 + global error handlers.
- **Standard API Envelope:** All controllers return `{ success: boolean, message: string, data: object | null }`.
- **AI Microservice (`ai-service/`):** Python FastAPI service (`uvicorn app.main:app`, port `8000`) providing `/forecast/inventory`, `/forecast/demand`, and `/recommend/artisans` consumed server-to-server by `backend/src/services/aiService.js` (`AI_SERVICE_URL`).
- **Frontend (`frontend/`):** React 19 + Vite 8 + Tailwind CSS v4 + React Router v7 SPA using Axios (`src/services/api.js`) with `VITE_API_URL` (`/api` proxied locally, backend URL in Vercel production).

---

## 2. Existing Authentication Architecture

- **Mechanism:** Stateless HMAC-SHA256 JWT signed via `backend/src/utils/generateToken.js` (`{ id: user._id, role: user.role }`, `JWT_SECRET`, `JWT_EXPIRES_IN=7d`).
- **Middleware (`backend/src/middleware/authMiddleware.js`):**
  - `protect`: Extracts `Bearer <token>`, verifies via `jwt.verify(token, process.env.JWT_SECRET)`, loads `User` from MongoDB, rejects `approvalStatus === 'Pending'` (`403`), `approvalStatus === 'Rejected'` (`403`), and `!isActive` (`403`), attaches `req.user`.
  - `authorizeRoles(...allowedRoles)`: Enforces role check against `req.user.role`.
- **Registration & Approval (`authController.js` + `authValidator.js`):**
  - Public `POST /api/auth/register` only accepts `Artisan` registrations and creates `isActive: false, approvalStatus: 'Pending'` with no JWT.
  - Admin approves pending users via `PATCH /api/auth/users/:id/approve` (idempotently creating and linking a 1-to-1 `Artisan` profile).
  - Admin provisions `Manager` accounts via `POST /api/auth/managers`.

---

## 3. Existing Database Models (`backend/src/models/`)

Database name: `artisan_erp` (MongoDB). All 14 collections inspected:

| Model | Key Fields | Constraints / Indexes |
| --- | --- | --- |
| `User` | `name`, `email`, `password` (`select: false`), `role` (`Admin \| Manager \| Artisan`), `phone`, `isActive`, `approvalStatus` (`Pending \| Approved \| Rejected`), `approvedBy`, `approvedAt` | Unique `email` |
| `Artisan` | `name`, `artisanCode`, `phone`, `skills[]`, `address`, `location`, `photo`, `joiningDate`, `paymentType` (`Daily wage \| Piece-rate`), `dailyWage`, `isActive`, `user` (ref `User`) | Partial unique index on `user` (`ObjectId`), text search on `name/phone/skills` |
| `Customer` | `name`, `phone`, `email`, `address`, `customerType` (`Individual \| Retail \| Wholesale \| Export`) | Text index |
| `Product` | `name`, `sku`, `category`, `description`, `sellingPrice`, `unit`, `image`, `gallery[]`, `estimatedProductionHours`, `finishedStock`, `isActive`, `materialRecipe[{ material, quantityPerUnit }]` | Text index; unique sparse `sku` |
| `Order` | `orderNumber`, `customer` (ref `Customer`), `items[{ product, productName, unit, quantity, unitPrice, subtotal }]`, `totalAmount`, `orderDate`, `expectedDeliveryDate`, `status` (11 states), `priority` (`Normal \| High \| Urgent`), `paymentStatus` (`Unpaid \| Partial \| Paid`), `notes`, `createdBy` | Unique `orderNumber`; indexes on `customer`, `status`, `expectedDeliveryDate` |
| `RawMaterial` | `name`, `sku`, `category`, `unit`, `availableStock`, `minimumStock`, `unitCost`, `image`, `supplier` (ref `Supplier`) | Unique index on `name` + `sku` sparse |
| `Supplier` | `name`, `phone`, `email`, `address` | Text index |
| `PurchaseOrder` | `poNumber`, `supplier`, `items[{ material, materialName, unit, quantity, receivedQuantity, unitCost, subtotal }]`, `totalAmount`, `orderDate`, `expectedDeliveryDate`, `status` (`Pending \| Ordered \| Partially Received \| Received \| Cancelled`), `receivedAt`, `notes`, `createdBy` | Unique `poNumber` |
| `StockMovement` | `material`, `movementType` (`IN \| OUT \| ADJUSTMENT`), `quantity`, `previousStock`, `newStock`, `referenceId`, `referenceType`, `reason`, `createdBy` | Immutable (`updatedAt: false`) |
| `Production` | `planNumber`, `order`, `product`, `plannedQuantity`, `completedQuantity`, `startDate`, `expectedEndDate`, `status` (`Planned \| Materials Pending \| Ready \| In Progress \| Quality Check \| Completed \| Cancelled`), `materialRequirements[]`, `materialsConsumed`, `materialsConsumedAt`, `history[]`, `createdBy` | Unique `planNumber` |
| `WorkAssignment` | `production`, `artisan`, `assignedQuantity`, `completedQuantity`, `ratePerUnit`, `status` (`Assigned \| In Progress \| Completed`), `notes`, `assignedBy` | Indexes on `(production, artisan)`, `(artisan, status)` |
| `Attendance` | `artisan`, `date` (UTC midnight), `status` (`Present \| Absent \| Half-day \| Leave`), `checkIn`, `checkOut`, `markedBy` | Unique `(artisan, date)` |
| `Payment` | `paymentNumber`, `artisan`, `workAssignment`, `paymentType`, `periodStart`, `periodEnd`, `rejectionPolicy`, `payableUnits`, `ratePerUnit`, `eligibleWorkingDays`, `dailyWageRate`, `amount`, `paymentDate`, `paymentStatus` (`Pending \| Paid \| Cancelled`), `notes`, `createdBy` | Unique `paymentNumber` |
| `QualityCheck` | `production`, `inspectionType` (`Initial \| Rework`), `parentQualityCheck`, `reworkInspectedQuantity`, `inspectedQuantity`, `acceptedQuantity`, `rejectedQuantity`, `reworkQuantity`, `reworkStatus`, `defectPercentage`, `defects[]`, `images[]`, `remarks`, `inspectedBy`, `inspectionDate` | Indexed `(production, inspectionDate)` |

> **Tenant / Cluster Observation:** Existing schemas represent a single-cluster ERP instance and do **not** contain a `clusterId` field. Multi-cluster isolation in MCP must therefore combine cluster-scoped identity validation (`DEFAULT_CLUSTER_ID` / user-bound `clusterId`) with strict user- and role-level authorization without breaking existing Mongoose models.

---

## 4. Available API Routes (`backend/src/routes/`)

- **Auth (`/api/auth`):** `POST /register`, `POST /login`, `GET /me`, `PATCH /me`, `GET /users` (`Admin`), `POST /managers` (`Admin`), `PATCH /users/:id/approve` (`Admin`), `PATCH /users/:id/reject` (`Admin`)
- **Customers (`/api/customers`, `Admin | Manager`):** `GET /`, `POST /`, `GET /:id`, `PUT /:id`, `DELETE /:id`
- **Products (`/api/products`, `Admin | Manager`):** `GET /`, `POST /`, `POST /upload-image`, `GET /:id`, `PUT /:id`, `DELETE /:id`
- **Orders (`/api/orders`, `Admin | Manager`):** `GET /`, `POST /`, `GET /:id`, `PUT /:id`, `PATCH /:id/status`
- **Materials (`/api/materials`, `Admin | Manager`):** `GET /`, `GET /low-stock`, `POST /`, `PUT /:id`, `POST /:id/adjust`
- **Suppliers (`/api/suppliers`, `Admin | Manager`):** `GET /`, `POST /`, `GET /:id`, `PUT /:id`
- **Purchase Orders (`/api/purchase-orders`, `Admin | Manager`):** `GET /`, `POST /`, `PATCH /:id/status`, `PATCH /:id/receive`
- **Stock Movements (`/api/stock-movements`, `Admin | Manager`):** `GET /`
- **Productions (`/api/productions`, `Admin | Manager`):** `GET /`, `POST /`, `GET /:id`, `PATCH /:id/status`
- **Assignments (`/api/assignments`):** `GET /` (`Admin | Manager | Artisan`), `POST /` (`Admin | Manager`), `PATCH /:id/progress` (`Admin | Manager | Artisan`)
- **Artisans (`/api/artisans`, `Admin | Manager`):** `GET /`, `POST /`, `GET /:id`, `PUT /:id`
- **Quality (`/api/quality`, `Admin | Manager`):** `GET /`, `POST /`, `PATCH /:id/rework`
- **Attendance (`/api/attendance`):** `GET /` (`Admin | Manager | Artisan`), `POST /` (`Admin | Manager`)
- **Payments (`/api/payments`):** `GET /` (`Admin | Manager | Artisan`), `POST /calculate` (`Admin | Manager`), `POST /` (`Admin`), `PATCH /:id/status` (`Admin`)
- **Dashboard (`/api/dashboard`):** `GET /overview` (`Admin | Manager | Artisan`), `GET /sales` (`Admin | Manager`), `GET /production` (`Admin | Manager`)
- **AI (`/api/ai`):** `POST /chat` (`Admin | Manager | Artisan`), `GET /inventory-forecast` (`Admin | Manager`), `GET /demand-forecast` (`Admin | Manager`), `GET /artisan-recommendations` (`Admin | Manager`)
- **Health (`/api/health`):** `GET /` (Public)

---

## 5. Existing Roles & Permissions

- **Admin:** Full operational control across all routes, including user approval, Manager creation, and creating/marking `Payment` payouts.
- **Manager:** Full operational access to Orders, Customers, Products, Inventory, Suppliers, Purchase Orders, Production, Assignments, Quality, Attendance, Analytics, AI Forecasts, and Payment calculation previews (`POST /payments/calculate`). Cannot create payments, mark payments paid, or manage Users.
- **Artisan:** Restricted strictly to:
  - `GET /api/dashboard/overview` (personal stats only)
  - `GET /api/assignments` & `PATCH /api/assignments/:id/progress` (only assignments belonging to `Artisan.findOne({ user: req.user._id })`)
  - `GET /api/attendance` (own attendance only)
  - `GET /api/payments` (own payments only)
  - `POST /api/ai/chat` (personal scope)

---

## 6. Business Operations Supported

- Server-calculated order totals from active product catalog (`sellingPrice`) + 11-stage order tracking.
- Raw material inventory control with non-negative stock guards, minimum reorder thresholds, and immutable `StockMovement` logs.
- Supplier directory and Purchase Order lifecycle (`Pending` -> `Ordered` -> `Partially Received` -> `Received`) incrementing stock atomically.
- Recipe-driven production planning (`Planned` -> `Materials Pending`/`Ready` -> `In Progress` -> `Quality Check` -> `Completed`), single-time atomic stock consumption, and artisan piece-rate allocation.
- Batch-aware quality inspection with `Initial`/`Rework` tracking and single-credit `Product.finishedStock` increments.
- Bulk atomic artisan attendance (UTC day normalized) and authoritative piece-rate / daily-wage payout calculation.

---

## 7. Reusable Backend APIs for MCP

Most MCP tools can reuse existing endpoints directly:
- `GET/POST/PUT /api/orders`, `PATCH /api/orders/:id/status`, `GET /api/orders/:id`
- `GET /api/materials`, `GET /api/materials/low-stock`, `POST /api/materials/:id/adjust`, `GET /api/stock-movements`
- `GET /api/artisans`, `GET /api/artisans/:id`, `GET /api/assignments`, `POST /api/assignments`
- `GET /api/productions`, `GET /api/productions/:id`, `PATCH /api/productions/:id/status`
- `GET /api/suppliers`, `GET /api/suppliers/:id`, `GET/POST /api/purchase-orders`, `PATCH /api/purchase-orders/:id/status`
- `GET /api/attendance`, `GET /api/payments`, `GET /api/quality`
- `GET /api/dashboard/overview`, `/api/dashboard/sales`, `/api/dashboard/production`, `/api/ai/inventory-forecast`, `/api/ai/demand-forecast`

---

## 8. Missing Backend APIs / Enhancements Required

1. **Single-Record Read Endpoints (for MCP `*_details` tools without full-list scans):**
   - `GET /api/materials/:id` (material details + recent stock movements)
   - `GET /api/purchase-orders/:id` (single purchase order details)
   - `GET /api/payments/:id` (single payment details with Artisan ownership enforcement for `Artisan` role)
2. **Date-Range Filtering on `GET /api/orders`:**
   - Currently `orderController.getOrders` filters by `status`, `paymentStatus`, `customer`, `search`, but lacks `startDate` / `endDate` query filters required by MCP `get_orders`.
3. **Artisan Self-Profile Endpoint (`GET /api/artisans/me`):**
   - Allows an authenticated `Artisan` (via MCP or app) to inspect their own linked `Artisan` profile without opening `GET /api/artisans` (which stays `Admin | Manager`-only).
4. **Order Idempotency Support (`Idempotency-Key` / `clientRequestId` on `Order` / `PurchaseOrder`):**
   - Prevents duplicate orders or purchase orders on MCP retries or executed confirmations.
5. **Cryptographically Signed MCP Internal Identity Assertion Exchange:**
   - Existing `protect` middleware only verifies app-login JWTs (`JWT_SECRET`). For OAuth 2.1 remote MCP integration, the backend needs a small, strict verification branch accepting a short-lived signed `X-MCP-Assertion` JWT (`MCP_INTERNAL_ASSERTION_SECRET`, dedicated `iss`, `aud`, `exp <= 60s`, `sub`/`email`, `clusterId`) ONLY when valid, resolving the live approved `User` from MongoDB (never trusting raw client-supplied roles).

---

## 9. Potential Security Issues Identified

1. **Application JWT vs. OAuth 2.1 Access Tokens:** Reusing browser login JWTs as remote MCP OAuth tokens violates OAuth 2.1 resource-server isolation (missing RFC 9728 protected resource metadata, audience binding, and fine-grained MCP scopes).
2. **No Explicit `clusterId` on Mongoose Records:** Multi-cluster deployments could expose cross-tenant data unless cluster membership is verified in the MCP identity context and enforced before invoking backend operations.
3. **Sensitive Fields in Error/List Payloads:** Returning Mongoose internal fields (`__v`, raw user references, phone/bank details) or Mongoose stack/CastError hints directly to AI models increases data-leakage risk; MCP tools must filter and project safe DTO fields.
4. **Self-Approving AI Writes:** Allowing AI tool arguments like `{ confirmed: true }` enables prompt injection to trigger destructive state mutations; a two-stage server-side Prepare + Trusted Human Approval Store + Execute flow is mandatory.
5. **Rate Limiting on Shared MCP Proxy:** Express's `rateLimitBuckets` keys on `req.ip + req.baseUrl` — when MCP calls backend from a single Render IP, `X-Forwarded-For` / `app.set('trust proxy', 1)` and MCP-side per-user rate limiting prevent false-positive `429` throttling.

---

## 10. Recommended MCP Integration Strategy

1. **Architecture:** Build an independent ES Module Node.js package (`mcp-server/`) using the official MCP v2 SDK packages (`@modelcontextprotocol/server`, `@modelcontextprotocol/express`, `@modelcontextprotocol/node`) + `zod` + `jose`.
2. **OAuth 2.1 Resource Server + Protected Resource Metadata:**
   - Expose RFC 9728 metadata via `mcpAuthMetadataRouter` at `/.well-known/oauth-protected-resource`.
   - Verify remote OAuth Bearer JWTs via `jose` against `OAUTH_JWKS_URL`, checking signature, `iss`, `aud` (`MCP_PUBLIC_URL/mcp`), `exp`, optional token revocation blocklist/introspection, and required scopes (`orders:read`, `orders:write`, etc.).
3. **Secure Backend Identity Exchange:**
   - After OAuth verification resolves `{ userId / email, role, clusterId, scopes }` (mapping OAuth claims cleanly and validating against backend user/cluster rules), `backend-client.js` signs a short-lived (30s) HS256 assertion token (`iss: 'artisanerp-mcp'`, `aud: 'artisanerp-backend'`) so Express `protect` verifies the cryptographically signed identity, checks live `User.isActive` & `approvalStatus === 'Approved'` in MongoDB, and executes existing controllers without exposing DB credentials or trusting client-supplied IDs/roles.
4. **Two-Stage Human-Confirmed Writes + Immutable Audit Logging:**
   - High-impact write tools use `prepare_*` (validates permissions/constraints, generates cryptographic `actionId` + `idempotencyKey`, stores pending action with TTL) -> trusted out-of-band / authenticated admin-manager approval endpoint (`/approvals/:actionId/approve`) -> `execute_*` (verifies same user/cluster approval, single-use consumption, idempotent backend execution, full audit trail).
