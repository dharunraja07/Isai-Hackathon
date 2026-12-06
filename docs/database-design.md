# ArtisanERP — Database Design

ArtisanERP uses MongoDB (local MongoDB Compass or MongoDB Atlas) with Mongoose ODM.

## Collections & Schemas

1. **User** (`users`)
   - `name`, `email` (unique), `password` (`bcryptjs` hashed, `select: false`), `role` (`Admin` | `Manager` | `Artisan`), `phone`, `isActive`.
2. **Customer** (`customers`)
   - `name`, `phone`, `email`, `address`, `customerType` (`Individual` | `Retail` | `Wholesale` | `Export`).
3. **Product** (`products`)
   - `name`, `category`, `description`, `sellingPrice`, `unit`, `image`, `isActive`, `finishedStock`, `materialRecipe` (`[{ material -> RawMaterial, quantityPerUnit }]`).
4. **Order** (`orders`)
   - `orderNumber` (unique), `customer -> Customer`, `items` (`[{ product -> Product, productName, unit, quantity, unitPrice, subtotal }]`), `totalAmount` (server-recalculated), `orderDate`, `expectedDeliveryDate`, `status` (`Pending`, `Confirmed`, `Material Procurement`, `In Production`, `Quality Check`, `Completed`, `Delivered`, `Cancelled`), `paymentStatus` (`Unpaid`, `Partial`, `Paid`), `createdBy -> User`.
5. **RawMaterial** (`rawmaterials`)
   - `name`, `category`, `unit`, `availableStock` (`min: 0`), `minimumStock` (`min: 0`), `unitCost`.
6. **Supplier** (`suppliers`)
   - `name`, `phone`, `email`, `address`.
7. **PurchaseOrder** (`purchaseorders`)
   - `poNumber` (unique), `supplier -> Supplier`, `items` (`[{ material -> RawMaterial, materialName, unit, quantity, receivedQuantity, unitCost, subtotal }]`), `totalAmount`, `orderDate`, `expectedDeliveryDate`, `status` (`Pending`, `Ordered`, `Partially Received`, `Received`, `Cancelled`), `receivedAt`.
8. **StockMovement** (`stockmovements`)
   - `material -> RawMaterial`, `movementType` (`IN` | `OUT` | `ADJUSTMENT`), `quantity`, `previousStock`, `newStock`, `referenceId`, `referenceType`, `reason`, `createdAt`.
9. **Production** (`productions`)
   - `planNumber` (unique), `order -> Order`, `product -> Product`, `plannedQuantity`, `completedQuantity`, `startDate`, `expectedEndDate`, `status` (`Planned`, `Materials Pending`, `Ready`, `In Progress`, `Quality Check`, `Completed`), `materialRequirements`, `materialsConsumed` (idempotent deduction guard), `history`.
10. **Artisan** (`artisans`)
    - `name`, `phone`, `skills` (`[String]`), `address`, `joiningDate`, `paymentType` (`Daily wage` | `Piece-rate`), `dailyWage`, `isActive`, `user -> User`.
11. **WorkAssignment** (`workassignments`)
    - `production -> Production`, `artisan -> Artisan`, `assignedQuantity`, `completedQuantity`, `ratePerUnit`, `status` (`Assigned`, `In Progress`, `Completed`).
12. **QualityCheck** (`qualitychecks`)
    - `production -> Production`, `inspectedQuantity`, `acceptedQuantity`, `rejectedQuantity`, `reworkQuantity`, `reworkStatus`, `defectPercentage`, `defects`, `images`, `remarks`, `inspectedBy -> User`, `inspectionDate`.
13. **Attendance** (`attendances`)
    - `artisan -> Artisan`, `date`, `status` (`Present`, `Absent`, `Half-day`, `Leave`), `checkIn`, `checkOut`.
    - **Compound Unique Index**: `{ artisan: 1, date: 1 }`.
14. **Payment** (`payments`)
    - `paymentNumber` (unique), `artisan -> Artisan`, `workAssignment -> WorkAssignment`, `paymentType`, `periodStart`, `periodEnd`, `rejectionPolicy`, `payableUnits`, `ratePerUnit`, `eligibleWorkingDays`, `dailyWageRate`, `amount`, `paymentDate`, `paymentStatus` (`Pending`, `Paid`, `Cancelled`).
