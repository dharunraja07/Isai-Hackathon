# Kottravai ArtisanERP

**AI-Powered Enterprise Resource Planning (ERP) Platform for Village-Level Heritage Craft Clusters**

Built for **Kottravai — Revival of Heritage** (Mathalampaarai & Tenkasi artisan clusters producing coconut shell crafts, bamboo items, terracotta, soy wax candles, and corporate gift hampers).

---
## 1. Demo Login Accounts

*(Created automatically by `npm run seed:demo`; One-Tap Demo Login buttons are also available on `/login` in development mode.)*

| Role | Email | Password |
|---|---|---|
| **Admin** | `admin@artisanerp.com` | `Password@123` |
| **Manager** | `manager@artisanerp.com` | `Password@123` |
| **Artisan** | `artisan@artisanerp.com` | `Password@123` |

---

## 2. What Problem Does This Project Solve?

Village-level craft enterprises often manage orders, raw materials, artisan work, quality checks, and wages across paper notebooks, scattered spreadsheets, and phone calls. Generic ERPs (like Odoo or Tally) are either too complex for rural supervisors or lack craft-specific workflows like **piece-rate vs. daily-wage payroll tied to quality rework**, **BOM material shortage alerts**, and **mobile unit-logging for artisans**.

**Kottravai ArtisanERP** unifies the entire craft cluster into one mobile-first web application with built-in AI forecasting, a grounded ERP assistant, and a **live Model Context Protocol (MCP) Server** for external AI agents.

---

## Core Highlight: Live MCP Server (`https://isai-hackathon-2.onrender.com/mcp`)

> **Live Streamable HTTP MCP Endpoint:** **https://isai-hackathon-2.onrender.com/mcp**

The **MCP Server (`mcp-server/`)** is a core pillar of this project. It exposes Kottravai ArtisanERP as a secure, OAuth 2.1–protected **Model Context Protocol (MCP)** server built on the official MCP v2 SDK (`@modelcontextprotocol/server`, `@modelcontextprotocol/express`, `@modelcontextprotocol/node`).

- **What It Enables:** External MCP-compatible AI platforms (**Claude**, **ChatGPT Connectors**, **Gemini CLI**, **Cursor**, **MCP Inspector**, and custom enterprise agents) can securely query live ERP data, inspect operational resources (`artisanerp://*`), run executive prompts, and prepare validated ERP actions without bypassing business rules.
- **Single Source of Truth:** Communicates strictly over HTTP/HTTPS with the Express backend (`/api/*`)—no duplicate database or duplicated wage/stock logic.
- **Enterprise Security & Human-in-the-Loop Safety:**
  - **OAuth 2.1 + JWKS Verification:** Serves RFC 9728 / RFC 8414 metadata (`/.well-known/oauth-protected-resource/mcp`) and verifies Bearer JWTs.
  - **Cryptographic Identity Assertion:** Mints short-lived HS256 `X-MCP-Assertion` tokens so the backend enforces `Admin`, `Manager`, and `Artisan` RBAC, cluster isolation, and active/approved user status.
  - **Two-Stage Write Protection:** AI agents cannot self-approve mutations. Write actions follow `prepare_*` → trusted human approval (`POST /approvals/:actionId/approve`) → single-use `execute_*` with idempotency protection.
- **MCP Documentation:** See [MCP Architecture](docs/MCP_ARCHITECTURE.md), [MCP Tools](docs/MCP_TOOLS.md), [MCP Authentication](docs/MCP_AUTHENTICATION.md), and [MCP Render Deployment](docs/MCP_RENDER_DEPLOYMENT.md).

---

## 3. System Architecture (How Everything Connects)

```text
┌───────────────────────────┐         HTTP / JSON (JWT)         ┌─────────────────────────────┐         HTTP / HTTPS          ┌─────────────────────────────┐
│   React + Vite Frontend   │ ◄───────────────────────────────► │  Node.js + Express Backend  │ ◄───────────────────────────► │     ArtisanERP MCP Server   │
│   http://localhost:5173   │                                   │    http://localhost:5000    │   (/api/* + X-MCP-Assertion)  │  .../mcp (Streamable HTTP)  │
└───────────────────────────┘                                   └──────────────┬──────────────┘                               └─────────────────────────────┘
                                                                               │
                                               ┌───────────────────────────────┼───────────────────────────────┐
                                               ▼                               ▼                               ▼
                                ┌─────────────────────────────┐ ┌─────────────────────────────┐ ┌─────────────────────────────┐
                                │      MongoDB Database       │ │   Python FastAPI AI Service │ │   Google Gemini REST API    │
                                │  mongodb://127.0.0.1:27017  │ │    http://127.0.0.1:8000    │ │  (gemini-3.5-flash-lite)    │
                                └─────────────────────────────┘ └─────────────────────────────┘ └─────────────────────────────┘
```

- **MCP Server (`mcp-server/`):** Official MCP v2 SDK (`@modelcontextprotocol/server`, `@modelcontextprotocol/express`, `@modelcontextprotocol/node`), Express, `jose`, Zod v4, OAuth 2.1 + two-stage human approval (`https://isai-hackathon-2.onrender.com/mcp`).
- **Frontend (`frontend/`):** React 19, Vite 8, Tailwind CSS v4, Chart.js, Axios, React Router v7, i18next (**English & தமிழ்**).
- **Backend (`backend/`):** Node.js (ES Modules), Express 4, Mongoose 8, JWT authentication, `bcryptjs`, `multer` + optional Cloudinary, Gemini AI orchestration.
- **AI Service (`ai-service/`):** Python FastAPI, Pydantic v2, Pandas, NumPy, Scikit-learn (`LinearRegression`).

---

## 4. User Roles & Access Control (Who Can Do What?)

| Capability | Admin | Manager | Artisan |
|---|:---:|:---:|:---:|
| View Dashboard & Morning AI Daily Briefing | Full Cluster | Full Cluster | Personal Only |
| Approve / Deactivate Artisan Registrations | Yes | Yes (Artisans only) | No |
| Create Managers, Edit Any User Profile, Delete Users | Yes | No | No |
| Manage Products (BOM), Customers, Orders | Yes | Yes | No |
| Manage Inventory, Suppliers, Purchase Orders | Yes | Yes | No |
| Create Production Plans & Assign Artisans | Yes | Yes | No |
| Update Completed Craft Units (`In Progress` batches) | Yes | Yes | Own Batches Only |
| Record Quality & Rework Inspections | Yes | Yes | No |
| Mark Daily Cluster Attendance | Yes | Yes | No (Read-Only) |
| Preview Wage Calculations | Yes | Yes | No |
| Create & Settle Wage Payments (`Mark Paid`) | Yes | No | No (Read-Only) |
| Edit Own Profile & Upload Profile Picture (Role Locked) | Yes | Yes | Yes |

---

## 5. Complete End-to-End Business Workflow

This is the exact lifecycle from customer order to artisan wage payout:

1. **Onboarding & Account Creation**
   - Artisans can self-register at `/register` (status starts as **Pending** until an **Admin** or **Manager** approves them in **Users & Access**).
   - Admins/Managers can also create Artisans directly in **Artisans** (with login email, password, and auto-generated sequential IDs like `ART-KTV-001`, `ART-KTV-002`, ...).
   - Admins can create Managers in **Users & Access**.
2. **Product Catalog & Material Recipe (BOM)**
   - In **Products**, Managers define each craft item, its selling price, and its **Material Recipe** (exact raw materials and quantities required per unit).
3. **Customer Order Capture**
   - In **Orders**, Managers create a customer order. The backend ignores any client-side price tampering, looks up authoritative product prices, calculates subtotals/totals, and creates the order as `Pending` → `Confirmed`.
4. **Production Planning & Automatic Shortage Detection**
   - In **Production**, Managers create a Production Plan from a `Confirmed` order.
   - The backend multiplies `plannedQuantity × materialRecipe` and compares against `RawMaterial.availableStock`:
     - If all materials are available → plan starts as **`Ready`**.
     - If any material is short → plan starts as **`Materials Pending`** (and the order moves to `Material Procurement`).
5. **Procurement & Stock Receiving**
   - When materials are low, Managers create a **Purchase Order** in **Procurement** and mark deliveries received (`PATCH /api/purchase-orders/:id/receive`).
   - Receiving materials atomically increments `RawMaterial.availableStock` and logs an `IN` record in **Stock Movements**.
6. **Production Execution & Single-Time Material Deduction**
   - Moving a plan to **`In Progress`** atomically deducts the required raw materials **once** (`materialsConsumed` guard) and logs `OUT` stock movements.
   - If an `In Progress` plan is later **`Cancelled`**, consumed raw materials are automatically refunded back to stock.
7. **Artisan Assignment & Progress Logging**
   - Managers assign batch quantities to artisans (manually or via **AI Insights → Artisan Match**).
   - Artisans log in from mobile or desktop and click **Update Units** on `In Progress` batches (capped at `assignedQuantity`).
8. **Quality Inspection & Rework**
   - Once planned units are completed, the plan moves to **`Quality Check`**.
   - Inspectors record `Inspected`, `Accepted`, `Rejected`, and `Rework` quantities in **Quality Control**.
   - Accepted units automatically increment `Product.finishedStock`.
   - When all planned units have been inspected and pending rework reaches `0`, both the Production Plan and the Order automatically complete to **`Completed`**.
9. **Daily Attendance & Authoritative Wage Settlement**
   - Managers/Admins mark daily attendance (`Present`, `Half-day`, `Absent`, `Leave`) in **Attendance** (duplicate artisan+date entries are prevented).
   - **Admins** open **Payments**, click **Calculate & Pay Wages**, preview the server-computed payout (**Piece-rate** adjusted by quality policy without double-counting rework, or **Daily wage** based on eligible attendance days), create the payment, and mark it **`Paid`**.

---

## 6. Module & Sidebar Page Guide

- **Dashboard (`/dashboard`):** **Morning AI Daily Briefing** card, live KPIs, 6 Chart.js analytics charts, recent orders, low-stock alerts, AI insights, and recent artisan activity.
- **Products (`/products`):** Craft catalog, pricing, finished stock, and BOM recipes.
- **Orders (`/orders`):** Order creation, status tracking, and printable **Kottravai Invoices**.
- **Customers (`/customers`):** Buyer directory (`Individual`, `Retail`, `Wholesale`, `Export`) with purchase history.
- **Inventory (`/inventory`):** Three tabs — **Raw Materials**, **Finished Products**, and **Stock Movements** audit log.
- **Procurement (`/procurement`):** **Purchase Orders** (partial/full receiving) and **Suppliers** directory.
- **Production (`/production`):** **Production Plans** (7-stage workflow timeline + BOM check) and **Artisan Allocation** progress tracking.
- **Quality Control (`/quality`):** Pass/reject metrics, defect charts, rework tracking, and inspection logging.
- **Artisans (`/artisans`):** Artisan directory, auto-generated sequential IDs, skills, wage models, and individual performance/payout profiles.
- **Attendance (`/attendance`):** Daily Log, Calendar Matrix, and bulk **Mark Daily Attendance** (Admin/Manager only).
- **Payments (`/payments`):** Wage calculation preview, payment generation, printable receipts, and settlement status.
- **AI Insights (`/ai-assistant`):** Chat assistant, Material Stockout Forecast, Demand Forecast, Delays & ETA, and Artisan Match tabs (plus the floating **Ask Kottravai AI** widget on all pages).
- **Reports (`/reports`):** Operational summary with **Inventory CSV**, **Payments CSV**, and **Print / Save PDF** exports.
- **Users & Access (`/users`):** Approve/deactivate accounts, Admin profile editing for any user, permanent deletion, and Manager creation.
- **Settings (`/settings`):** Account details, live Express API & MongoDB health status, and **English / தமிழ்** language switcher.
- **Top-Right Profile Menu → Edit Profile:** Any user can update their **Name**, **Mobile Number**, **Email**, **Address**, and upload/change/remove their **Profile Picture** (under **More**), while **Role** remains locked and read-only.

---

## 7. AI & Analytics Features Explained

1. **Morning AI Daily Briefing (`GET /api/ai/daily-briefing`):**
   - Summarizes overdue/due-soon orders, critical low-stock materials, batches awaiting quality check or materials, and pending wages (or personal tasks/wages for Artisans) with direct action links.
   - Polishes the summary via Gemini (`gemini-3.5-flash-lite`) when `GEMINI_API_KEY` is set, and falls back seamlessly to live database summaries when omitted.
2. **Ask Kottravai AI (`POST /api/ai/chat`):**
   - Strictly grounded: queries live MongoDB data (including top-ordered products, low stock, delayed orders, quality, procurement, attendance, and pending wages) and instructs Gemini to report **only** verified numbers.
   - Artisans only receive their own personal data context.
3. **Python FastAPI ML Service (`ai-service/`):**
   - **Material Forecast (`/forecast/inventory`):** Estimates daily burn rate from `OUT` stock movements + upcoming production demand, predicts days until stockout, and recommends reorder quantities.
   - **Demand Forecast (`/forecast/demand`):** Aggregates monthly orders (filling zero-order months) and forecasts future monthly demand using `Scikit-learn LinearRegression` (or moving-average baseline when < 3 months exist).
   - **Artisan Match (`/recommendations/artisans`):** Scores active artisans by skill match, pending workload, recent attendance, and historical output—always requiring Manager approval before assigning.

---

## 8. Frequently Asked Questions (For Reviewers)

- **Q: Can an Artisan sit at home and mark their own attendance?**
  - **No.** Both the UI button and `POST /api/attendance` API are restricted to `Admin` and `Manager` roles (`403 Forbidden` for Artisans). Artisans have read-only access to **My Attendance**.
- **Q: Can a user change their own Role when editing their profile?**
  - **No.** The **Role** field is read-only in the UI and explicitly rejected (`403 Forbidden`) by `PATCH /api/auth/me` if tampered with via API.
- **Q: Does the app still work if `GEMINI_API_KEY` or `CLOUDINARY_*` are left blank?**
  - **Yes.** When `GEMINI_API_KEY` is blank, **Morning AI Daily Briefing** and **Ask Kottravai AI** automatically use verified deterministic ERP summaries. When `CLOUDINARY_*` keys are blank, profile picture uploads fall back to validated base64 image data URIs.
- **Q: What happens if a production batch has permanently damaged/scrapped units?**
  - A production plan completes once all planned units have been inspected and pending rework is `0`—so permanent scrap never deadlocks a batch in `Quality Check`.
- **Q: What happens if a production plan is cancelled mid-way?**
  - If materials were already consumed (`materialsConsumed: true`), cancelling the plan automatically refunds those raw materials back into inventory and logs `IN` stock movements.
- **Q: What happens when an Admin deletes an Artisan or Manager?**
  - Their account is deactivated (`isActive: false`, `approvalStatus: 'Rejected'`) and deleted (along with the linked Artisan profile for Artisans), immediately invalidating active sessions.

---

## 9. Local Setup & Running the Project

### Prerequisites
- **Node.js** v18+ (tested on v24)
- **Python** 3.10+
- **MongoDB** (local MongoDB on `127.0.0.1:27017` or MongoDB Atlas)

### Step 1: Configure Environment Files

Create `backend/.env` and `frontend/.env` from the examples:

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

In `backend/.env`, set at minimum:
```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/artisan_erp
JWT_SECRET=replace_with_a_strong_secret
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
AI_SERVICE_URL=http://127.0.0.1:8000
GEMINI_API_KEY=
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
```

### Step 2: Start Backend & Seed Demo Data (`http://localhost:5000`)

```powershell
cd backend
npm install
npm run seed:demo
npm run dev
```

### Step 3: Start Python AI Service (`http://127.0.0.1:8000`)

```powershell
cd ai-service
python -m venv .venv --system-site-packages
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### Step 4: Start Frontend (`http://localhost:5173`)

```powershell
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

### Step 5 (Optional Local): Start MCP Server (`http://localhost:3100/mcp`)

> Production MCP endpoint is already live at **https://isai-hackathon-2.onrender.com/mcp**. To run it locally:

```powershell
Copy-Item mcp-server\.env.example mcp-server\.env
cd mcp-server
npm install
npm start
```

---


## 10. Project Structure

```text
Isai-Hackathon/
├── ai-service/                 # Python FastAPI ML forecasting & artisan recommendation service
│   ├── app/
│   │   ├── routes/             # /forecast/* and /recommendations/*
│   │   ├── schemas/            # Pydantic request/response models
│   │   ├── services/           # Inventory, demand, and artisan scoring logic
│   │   └── utils/              # Time-series preprocessing & tokenization
│   └── requirements.txt
├── backend/                    # Node.js + Express REST API
│   ├── src/
│   │   ├── config/             # MongoDB & Cloudinary configuration
│   │   ├── controllers/        # Business logic for all ERP modules
│   │   ├── middleware/         # JWT auth & role-based authorization
│   │   ├── models/             # Mongoose schemas
│   │   ├── routes/             # Express route definitions
│   │   ├── services/           # Stock movement & AI orchestration services
│   │   ├── utils/              # Pagination, transactions, demo seed scripts
│   │   └── validators/         # Input validation rules
│   └── package.json
├── frontend/                   # React + Vite + Tailwind CSS web application
│   ├── public/assets/          # .webp product, brand, and artisan imagery
│   ├── src/
│   │   ├── components/         # Layout (Navbar, Sidebar, GlobalChatbot), charts, modals
│   │   ├── context/            # AuthContext
│   │   ├── locales/            # English & Tamil translations
│   │   ├── pages/              # All 15 ERP pages + auth pages
│   │   ├── routes/             # Role-based ProtectedRoute
│   │   └── services/           # Axios client with JWT & 401 handling
│   └── package.json
├── mcp-server/                 # Official MCP v2 Server (live at https://isai-hackathon-2.onrender.com/mcp)
│   ├── src/
│   │   ├── auth/               # OAuth 2.1 verifier, RBAC permissions, identity context
│   │   ├── config/             # Environment, OAuth, and server configuration
│   │   ├── middleware/         # Request context, rate limiting, error handling
│   │   ├── prompts/            # 7 executive & operational MCP prompts
│   │   ├── resources/          # 5 artisanerp://* operational JSON resources
│   │   ├── services/           # Backend API client, assertion tokens, approvals, audit logs
│   │   ├── tools/              # Orders, inventory, artisans, production, procurement, quality, wages, analytics
│   │   ├── index.js            # Streamable HTTP entrypoint (/mcp)
│   │   └── stdio.js            # Local stdio transport entrypoint
│   ├── tests/                  # Automated unit & live integration tests
│   └── package.json
├── docs/
│   ├── database-design.md
│   ├── api-documentation.md
│   ├── workflow.md
│   ├── MCP_ARCHITECTURE.md
│   ├── MCP_AUTHENTICATION.md
│   ├── MCP_DEPLOYMENT.md
│   ├── MCP_EXISTING_ARCHITECTURE.md
│   ├── MCP_RENDER_DEPLOYMENT.md
│   └── MCP_TOOLS.md
├── render.yaml                 # Render deployment configuration
└── README.md
```
