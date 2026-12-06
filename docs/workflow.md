# ArtisanERP — End-to-End Business Workflow

1. **Order Capture**: Customer places an order (e.g., `100` Handmade Cotton Bags). Backend validates product prices and recalculates `subtotal` and `totalAmount`.
2. **Order Confirmation & Material Calculation**: Manager confirms the order and creates a Production Plan. Backend multiplies `plannedQuantity × product.materialRecipe` (e.g., `200m` cotton + `20kg` thread + `100` zippers) and compares against `RawMaterial.availableStock`.
3. **Shortage Detection & Procurement**: Any shortages flag the plan as `Materials Pending`. Manager creates a Purchase Order with a Supplier and receives materials (`PATCH /api/purchase-orders/:id/receive`), increasing stock and recording `IN` `StockMovement`s.
4. **Production Execution & Material Consumption**: Moving the plan to `In Progress` deducts the required materials **once** (`materialsConsumed` guard) via `recordStockOut` (`OUT` `StockMovement`).
5. **Artisan Assignment & Progress**: Manager assigns batches (optionally guided by AI recommendations). Artisans log in from mobile or desktop to update `completedQuantity` (capped at `assignedQuantity`).
6. **Quality Inspection & Rework**: Inspector records `inspectedQuantity`, `acceptedQuantity`, `rejectedQuantity`, defects, and rework status. Only accepted units increment `Product.finishedStock`.
7. **Attendance & Wage Settlement**: Attendance is recorded (unique per artisan + date). Admin calculates and generates Piece-rate (with configurable rejection policy) or Daily-wage payments, preventing duplicate payouts.
8. **Analytics & AI Insights**: Dashboard KPIs, Chart.js visualizations, CSV/PDF reports, Python ML forecasts, and the grounded Gemini ERP Assistant reflect every update in real time.
