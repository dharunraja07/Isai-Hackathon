import { registerAnalyticsTools } from './analytics/analytics.tools.js';
import { registerArtisanTools } from './artisans/artisans.tools.js';
import { registerAttendanceTools } from './attendance/attendance.tools.js';
import { registerInventoryTools } from './inventory/inventory.tools.js';
import { registerOrderTools } from './orders/orders.tools.js';
import { registerPaymentTools } from './payments/payments.tools.js';
import { registerProcurementTools } from './procurement/procurement.tools.js';
import { registerProductionTools } from './production/production.tools.js';
import { registerQualityTools } from './quality/quality.tools.js';
import { registerSupplierTools } from './suppliers/suppliers.tools.js';

import { registerSelfDashboardAiTools } from './complete/self-dashboard-ai.tools.js';
import { registerUsersCrmTools } from './complete/users-crm.tools.js';
import { registerOperationsTools } from './complete/operations.tools.js';

export function registerAllTools(server, services) {
  registerOrderTools(server, services);
  registerInventoryTools(server, services);
  registerArtisanTools(server, services);
  registerProductionTools(server, services);
  registerProcurementTools(server, services);
  registerSupplierTools(server, services);
  registerAttendanceTools(server, services);
  registerPaymentTools(server, services);
  registerQualityTools(server, services);
  registerAnalyticsTools(server, services);
  registerSelfDashboardAiTools(server, services);
  registerUsersCrmTools(server, services);
  registerOperationsTools(server, services);
}
