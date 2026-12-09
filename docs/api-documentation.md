# ArtisanERP — REST API Documentation This is my reference docs

Base URL: `http://localhost:5000/api`

All responses follow:
```json
{
  "success": true,
  "message": "...",
  "data": {}
}
```

## Health & Authentication
- `GET /api/health` — API & MongoDB connection status
- `POST /api/auth/register` — Register `Artisan` or `Manager`
- `POST /api/auth/login` — Authenticate and receive JWT
- `GET /api/auth/me` — Current authenticated user
- `GET /api/auth/users` — List all users (`Admin`)

## CRM, Products & Orders (`Admin`, `Manager`)
- `GET/POST /api/customers`, `GET/PUT/DELETE /api/customers/:id`
- `GET/POST /api/products`, `GET/PUT/DELETE /api/products/:id`, `POST /api/products/upload-image`
- `GET/POST /api/orders`, `GET/PUT /api/orders/:id`, `PATCH /api/orders/:id/status`

## Inventory & Procurement (`Admin`, `Manager`)
- `GET/POST /api/materials`, `GET /api/materials/low-stock`, `PUT /api/materials/:id`, `POST /api/materials/:id/adjust`
- `GET/POST /api/suppliers`, `GET/PUT /api/suppliers/:id`
- `GET/POST /api/purchase-orders`, `PATCH /api/purchase-orders/:id/status`, `PATCH /api/purchase-orders/:id/receive`
- `GET /api/stock-movements`

## Production & Work Assignments
- `GET/POST /api/productions`, `GET /api/productions/:id`, `PATCH /api/productions/:id/status` (`Admin`, `Manager`)
- `GET /api/assignments` (`Admin`, `Manager`, `Artisan` — scoped for Artisan)
- `POST /api/assignments` (`Admin`, `Manager`)
- `PATCH /api/assignments/:id/progress` (`Admin`, `Manager`, `Artisan` — own assignments only)

## Quality, Artisans, Attendance & Payments
- `GET/POST /api/quality`, `PATCH /api/quality/:id/rework` (`Admin`, `Manager`)
- `GET/POST /api/artisans`, `GET/PUT /api/artisans/:id` (`Admin`, `Manager`)
- `GET /api/attendance` (`Admin`, `Manager`, `Artisan` — scoped), `POST /api/attendance` (`Admin`, `Manager`)
- `GET /api/payments` (`Admin`, `Manager`, `Artisan` — scoped), `POST /api/payments/calculate` (`Admin`, `Manager`), `POST /api/payments` (`Admin`), `PATCH /api/payments/:id/status` (`Admin`)

## Dashboard & AI
- `GET /api/dashboard/overview` (`Admin`, `Manager`, `Artisan`)
- `GET /api/dashboard/sales`, `GET /api/dashboard/production` (`Admin`, `Manager`)
- `POST /api/ai/chat` (`Admin`, `Manager`, `Artisan`)
- `GET /api/ai/inventory-forecast`, `GET /api/ai/demand-forecast`, `GET /api/ai/artisan-recommendations?productionId=...` (`Admin`, `Manager`)
