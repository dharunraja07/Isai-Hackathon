# ArtisanERP MCP Reference — Tools, Resources & Prompts

## 1. Tools Inventory

Every tool enforces authenticated identity, role membership, OAuth scopes, Zod schema validation, bounded pagination (`limit <= 50`), and sensitive-field redaction.

### Orders (`src/tools/orders/orders.tools.js`)
| Tool | Access Roles | Required Scope | Stage / Mode |
|---|---|---|---|
| `get_orders` | Admin, Manager | `orders:read` | Read-only (supports `status`, `paymentStatus`, `customerId`, `startDate`, `endDate`, `search`, pagination) |
| `get_order_details` | Admin, Manager | `orders:read` | Read-only (ObjectId validated) |
| `get_pending_orders` | Admin, Manager | `orders:read` | Read-only |
| `get_completed_orders` | Admin, Manager | `orders:read` | Read-only (`Completed` & `Delivered`) |
| `get_cancelled_orders` | Admin, Manager | `orders:read` | Read-only |
| `get_order_summary` | Admin, Manager | `orders:read` | Read-only summary |
| `prepare_order` | Admin, Manager | `orders:write` | Stage 1 Prepare |
| `execute_order` | Admin, Manager | `orders:write` | Stage 2 Execute (approved `actionId`, idempotent via `clientRequestId`) |
| `prepare_order_update` | Admin, Manager | `orders:write` | Stage 1 Prepare |
| `execute_order_update` | Admin, Manager | `orders:write` | Stage 2 Execute |
| `prepare_order_status_update` | Admin, Manager | `orders:write` | Stage 1 Prepare |
| `execute_order_status_update` | Admin, Manager | `orders:write` | Stage 2 Execute |

### Inventory (`src/tools/inventory/inventory.tools.js`)
| Tool | Access Roles | Required Scope | Stage / Mode |
|---|---|---|---|
| `get_inventory` | Admin, Manager | `inventory:read` | Read-only |
| `get_inventory_details` | Admin, Manager | `inventory:read` | Read-only (`GET /api/materials/:id`) |
| `get_low_stock_items` | Admin, Manager | `inventory:read` | Read-only |
| `get_out_of_stock_items` | Admin, Manager | `inventory:read` | Read-only (`availableStock <= 0`) |
| `get_stock_movements` | Admin, Manager | `inventory:read` | Read-only |
| `get_inventory_summary` | Admin, Manager | `inventory:read` | Read-only valuation & risk summary |
| `prepare_stock_adjustment` | Admin, Manager | `inventory:write` | Stage 1 Prepare |
| `execute_stock_adjustment` | Admin, Manager | `inventory:write` | Stage 2 Execute |

### Artisans & Workforce (`src/tools/artisans/artisans.tools.js`, `src/tools/attendance/attendance.tools.js`)
| Tool | Access Roles | Required Scope | Self-Service Rule |
|---|---|---|---|
| `get_artisans` | Admin, Manager | `artisans:read` | — |
| `get_artisan_details` | Admin, Manager, Artisan | `artisans:read` | `Artisan` can read own profile only (`/artisans/me`) |
| `get_artisan_attendance` | Admin, Manager, Artisan | `attendance:read` | `Artisan` can read own attendance only |
| `get_artisan_productivity` | Admin, Manager | `artisans:read` | — |
| `get_artisan_payments` | Admin, Manager, Artisan | `payments:read` | `Artisan` can read own payments only |
| `get_work_assignments` | Admin, Manager, Artisan | `production:read` | `Artisan` can read own assignments only |
| `get_artisan_work_history` | Admin, Manager, Artisan | `production:read` | `Artisan` can read own work history only |
| `get_attendance` | Admin, Manager | `attendance:read` | — |
| `get_attendance_summary` | Admin, Manager | `attendance:read` | — |
| `get_absent_artisans` | Admin, Manager | `attendance:read` | — |

### Production (`src/tools/production/production.tools.js`)
| Tool | Access Roles | Required Scope | Stage / Mode |
|---|---|---|---|
| `get_production_status` | Admin, Manager | `production:read` | Read-only |
| `get_production_details` | Admin, Manager | `production:read` | Read-only |
| `get_production_summary` | Admin, Manager | `production:read` | Read-only |
| `get_pending_production` | Admin, Manager | `production:read` | Read-only |
| `get_delayed_production` | Admin, Manager | `production:read` | Read-only |
| `prepare_work_assignment` | Admin, Manager | `production:write` | Stage 1 Prepare |
| `execute_work_assignment` | Admin, Manager | `production:write` | Stage 2 Execute |
| `prepare_production_status_update` | Admin, Manager | `production:write` | Stage 1 Prepare |
| `execute_production_status_update` | Admin, Manager | `production:write` | Stage 2 Execute |

### Procurement & Suppliers (`src/tools/procurement/procurement.tools.js`, `src/tools/suppliers/suppliers.tools.js`)
| Tool | Access Roles | Required Scope | Stage / Mode |
|---|---|---|---|
| `get_suppliers` | Admin, Manager | `procurement:read` | Read-only |
| `get_supplier_details` | Admin, Manager | `procurement:read` | Read-only |
| `get_purchase_orders` | Admin, Manager | `procurement:read` | Read-only |
| `get_purchase_order_details` | Admin, Manager | `procurement:read` | Read-only (`GET /api/purchase-orders/:id`) |
| `get_pending_purchase_orders` | Admin, Manager | `procurement:read` | Read-only |
| `prepare_purchase_order` | Admin, Manager | `procurement:write` | Stage 1 Prepare |
| `execute_purchase_order` | Admin, Manager | `procurement:write` | Stage 2 Execute (idempotent via `clientRequestId`) |
| `prepare_purchase_order_status_update` | Admin, Manager | `procurement:write` | Stage 1 Prepare |
| `execute_purchase_order_status_update` | Admin, Manager | `procurement:write` | Stage 2 Execute |

### Payments, Quality & Analytics
| Tool | Access Roles | Required Scope | Self-Service Rule |
|---|---|---|---|
| `get_payment_summary` | Admin, Manager, Artisan | `payments:read` | `Artisan` scoped to own payments |
| `get_artisan_payment_history` | Admin, Manager, Artisan | `payments:read` | `Artisan` scoped to own payments |
| `get_pending_payments` | Admin, Manager, Artisan | `payments:read` | `Artisan` scoped to own payments |
| `get_payment_details` | Admin, Manager, Artisan | `payments:read` | `Artisan` denied access to other artisans' payment IDs (`403`) |
| `get_quality_checks` | Admin, Manager | `quality:read` | — |
| `get_quality_summary` | Admin, Manager | `quality:read` | — |
| `get_failed_quality_checks` | Admin, Manager | `quality:read` | — |
| `get_quality_history` | Admin, Manager | `quality:read` | — |
| `get_business_overview` | Admin, Manager | `analytics:read` | — |
| `get_monthly_revenue` | Admin, Manager | `analytics:read` | — |
| `get_order_trends` | Admin, Manager | `analytics:read` | — |
| `get_inventory_valuation` | Admin, Manager | `analytics:read` | — |
| `get_production_efficiency` | Admin, Manager | `analytics:read` | — |
| `get_business_alerts` | Admin, Manager | `analytics:read` | — |

---

## 2. MCP Resources

| URI | Title | Scope |
|---|---|---|
| `artisanerp://business/overview` | ArtisanERP Business Overview | `analytics:read` |
| `artisanerp://orders/summary` | ArtisanERP Orders Summary | `orders:read` |
| `artisanerp://inventory/summary` | ArtisanERP Inventory Summary | `inventory:read` |
| `artisanerp://production/status` | ArtisanERP Production Status | `production:read` |
| `artisanerp://artisans/summary` | ArtisanERP Workforce Summary | `artisans:read` |

---

## 3. MCP Prompts

| Prompt Name | Required Scope | Arguments |
|---|---|---|
| `monthly_business_report` | `analytics:read` | `month` (optional) |
| `daily_business_summary` | `analytics:read` | `date` (optional) |
| `inventory_risk_analysis` | `inventory:read` | `category` (optional) |
| `production_delay_analysis` | `production:read` | — |
| `artisan_productivity_report` | `artisans:read` | — |
| `pending_order_analysis` | `orders:read` | — |
| `procurement_recommendation` | `procurement:read` | — |


---

## Complete-coverage additions (v1.1)

Every backend REST operation now has an MCP tool (enforced by `tests/coverage.test.js`). Write operations use the generic
`prepare_<name>` → human approval → `execute_<name>` pair.

| Area | Read tools | Write operations (prepare/execute) | Roles |
|---|---|---|---|
| Profile | `get_my_profile` | `update_my_profile` (direct, self only) | All |
| Dashboards | `get_dashboard_overview` (artisans see only their own) / `get_sales_analytics`, `get_production_analytics` | – | All / Admin+Manager |
| AI | `get_inventory_forecast`, `get_demand_forecast`, `get_artisan_recommendations`, `ask_erp_assistant` | – | Admin+Manager (assistant: all) |
| Users | `get_users` | `approve_user`, `reject_user` | **Admin** |
| Customers | `get_customers`, `get_customer_details` | `create_customer`, `update_customer`, `delete_customer` | Admin+Manager |
| Products | `get_products`, `get_product_details` | `create_product`, `update_product`, `delete_product` | Admin+Manager |
| Raw materials | – | `create_material`, `update_material` | Admin+Manager |
| Suppliers / POs | – | `create_supplier`, `update_supplier`, `receive_purchase_order` | Admin+Manager |
| Artisans | – | `create_artisan`, `update_artisan`, `mark_attendance` | Admin+Manager |
| Production | – | `create_production`, `assignment_progress_update`; `update_my_assignment_progress` (Artisan, direct, own assignments only) | Admin+Manager / Artisan |
| Payments | `calculate_wages` | `create_payment`, `payment_status_update` | **Admin** (writes) |
| Quality | – | `create_quality_check`, `rework_status_update` | Admin+Manager |

Resources added: `artisanerp://me/profile`, `artisanerp://users/pending` (Admin). Prompts added: `my_work_summary` (Artisan), `pending_user_review` (Admin).
Role → OAuth scope mapping lives in `src/auth/role-scopes.js`; per-tool policy in `src/auth/permissions.js`.


## Backend sync (v1.2)
Aligned with the latest backend:
- `get_users`, `prepare/execute_approve_user`, `prepare/execute_reject_user` are now **Admin + Manager** (Managers: Artisan accounts only, enforced by the backend).
- New `prepare/execute_update_user_profile` (**Admin**): another user's name, email, phone, address, profile-picture URL.
- `update_my_profile` now accepts `email`, `address`, `profilePicture` (URL) besides `name`/`phone`.
- New `get_daily_briefing` (all roles).
- `create_artisan`: the artisan code is generated by the backend; `artisanCode` is no longer sent. Passwords are never handled over MCP (artisans register, then are approved).
- Not exposed (binary uploads): `POST /auth/me/profile-picture`, `POST /auth/users/:id/profile-picture`. Use a picture URL instead.
