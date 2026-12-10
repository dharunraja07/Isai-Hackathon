const ADMIN_MANAGER = ['Admin', 'Manager'];
const ALL_ROLES = ['Admin', 'Manager', 'Artisan'];
const ADMIN = ['Admin'];
const ARTISAN = ['Artisan'];


function writePair(name, roles, scopes) {
  return {
    [`prepare_${name}`]: { roles, scopes },
    [`execute_${name}`]: { roles, scopes },
  };
}

export const TOOL_PERMISSIONS = {
  // Orders
  get_orders: { roles: ADMIN_MANAGER, scopes: ['orders:read'] },
  get_order_details: { roles: ADMIN_MANAGER, scopes: ['orders:read'] },
  get_pending_orders: { roles: ADMIN_MANAGER, scopes: ['orders:read'] },
  get_completed_orders: { roles: ADMIN_MANAGER, scopes: ['orders:read'] },
  get_cancelled_orders: { roles: ADMIN_MANAGER, scopes: ['orders:read'] },
  get_order_summary: { roles: ADMIN_MANAGER, scopes: ['orders:read'] },
  prepare_order: { roles: ADMIN_MANAGER, scopes: ['orders:write'] },
  execute_order: { roles: ADMIN_MANAGER, scopes: ['orders:write'] },
  prepare_order_update: { roles: ADMIN_MANAGER, scopes: ['orders:write'] },
  execute_order_update: { roles: ADMIN_MANAGER, scopes: ['orders:write'] },
  prepare_order_status_update: { roles: ADMIN_MANAGER, scopes: ['orders:write'] },
  execute_order_status_update: { roles: ADMIN_MANAGER, scopes: ['orders:write'] },

  // Inventory
  get_inventory: { roles: ADMIN_MANAGER, scopes: ['inventory:read'] },
  get_inventory_details: { roles: ADMIN_MANAGER, scopes: ['inventory:read'] },
  get_low_stock_items: { roles: ADMIN_MANAGER, scopes: ['inventory:read'] },
  get_out_of_stock_items: { roles: ADMIN_MANAGER, scopes: ['inventory:read'] },
  get_stock_movements: { roles: ADMIN_MANAGER, scopes: ['inventory:read'] },
  get_inventory_summary: { roles: ADMIN_MANAGER, scopes: ['inventory:read'] },
  prepare_stock_adjustment: { roles: ADMIN_MANAGER, scopes: ['inventory:write'] },
  execute_stock_adjustment: { roles: ADMIN_MANAGER, scopes: ['inventory:write'] },

  // Artisans
  get_artisans: { roles: ADMIN_MANAGER, scopes: ['artisans:read'] },
  get_artisan_details: { roles: ALL_ROLES, scopes: ['artisans:read'], selfOnlyForArtisan: true },
  get_artisan_attendance: { roles: ALL_ROLES, scopes: ['attendance:read'], selfOnlyForArtisan: true },
  get_artisan_productivity: { roles: ADMIN_MANAGER, scopes: ['artisans:read'] },
  get_artisan_payments: { roles: ALL_ROLES, scopes: ['payments:read'], selfOnlyForArtisan: true },
  get_work_assignments: { roles: ALL_ROLES, scopes: ['production:read'], selfOnlyForArtisan: true },
  get_artisan_work_history: { roles: ALL_ROLES, scopes: ['production:read'], selfOnlyForArtisan: true },

  // Production
  get_production_status: { roles: ADMIN_MANAGER, scopes: ['production:read'] },
  get_production_details: { roles: ADMIN_MANAGER, scopes: ['production:read'] },
  get_production_summary: { roles: ADMIN_MANAGER, scopes: ['production:read'] },
  get_pending_production: { roles: ADMIN_MANAGER, scopes: ['production:read'] },
  get_delayed_production: { roles: ADMIN_MANAGER, scopes: ['production:read'] },
  prepare_work_assignment: { roles: ADMIN_MANAGER, scopes: ['production:write'] },
  execute_work_assignment: { roles: ADMIN_MANAGER, scopes: ['production:write'] },
  prepare_production_status_update: { roles: ADMIN_MANAGER, scopes: ['production:write'] },
  execute_production_status_update: { roles: ADMIN_MANAGER, scopes: ['production:write'] },

  // Procurement & Suppliers
  get_suppliers: { roles: ADMIN_MANAGER, scopes: ['procurement:read'] },
  get_supplier_details: { roles: ADMIN_MANAGER, scopes: ['procurement:read'] },
  get_purchase_orders: { roles: ADMIN_MANAGER, scopes: ['procurement:read'] },
  get_purchase_order_details: { roles: ADMIN_MANAGER, scopes: ['procurement:read'] },
  get_pending_purchase_orders: { roles: ADMIN_MANAGER, scopes: ['procurement:read'] },
  prepare_purchase_order: { roles: ADMIN_MANAGER, scopes: ['procurement:write'] },
  execute_purchase_order: { roles: ADMIN_MANAGER, scopes: ['procurement:write'] },
  prepare_purchase_order_status_update: { roles: ADMIN_MANAGER, scopes: ['procurement:write'] },
  execute_purchase_order_status_update: { roles: ADMIN_MANAGER, scopes: ['procurement:write'] },

  // Attendance
  get_attendance: { roles: ADMIN_MANAGER, scopes: ['attendance:read'] },
  get_attendance_summary: { roles: ADMIN_MANAGER, scopes: ['attendance:read'] },
  get_absent_artisans: { roles: ADMIN_MANAGER, scopes: ['attendance:read'] },

  // Payments
  get_payment_summary: { roles: ALL_ROLES, scopes: ['payments:read'], selfOnlyForArtisan: true },
  get_artisan_payment_history: { roles: ALL_ROLES, scopes: ['payments:read'], selfOnlyForArtisan: true },
  get_pending_payments: { roles: ALL_ROLES, scopes: ['payments:read'], selfOnlyForArtisan: true },
  get_payment_details: { roles: ALL_ROLES, scopes: ['payments:read'], selfOnlyForArtisan: true },

  // Quality
  get_quality_checks: { roles: ADMIN_MANAGER, scopes: ['quality:read'] },
  get_quality_summary: { roles: ADMIN_MANAGER, scopes: ['quality:read'] },
  get_failed_quality_checks: { roles: ADMIN_MANAGER, scopes: ['quality:read'] },
  get_quality_history: { roles: ADMIN_MANAGER, scopes: ['quality:read'] },

  // Analytics
  get_business_overview: { roles: ADMIN_MANAGER, scopes: ['analytics:read'] },
  get_monthly_revenue: { roles: ADMIN_MANAGER, scopes: ['analytics:read'] },
  get_order_trends: { roles: ADMIN_MANAGER, scopes: ['analytics:read'] },
  get_inventory_valuation: { roles: ADMIN_MANAGER, scopes: ['analytics:read'] },
  get_production_efficiency: { roles: ADMIN_MANAGER, scopes: ['analytics:read'] },
  get_business_alerts: { roles: ADMIN_MANAGER, scopes: ['analytics:read'] },

  // ---- Complete-coverage additions ----
  // Profile & session (every role, self only)
  get_my_profile: { roles: ALL_ROLES, scopes: ['profile'] },
  update_my_profile: { roles: ALL_ROLES, scopes: ['profile'] },

  // Dashboards
  get_dashboard_overview: { roles: ALL_ROLES, scopes: ['erp:read'] },
  get_sales_analytics: { roles: ADMIN_MANAGER, scopes: ['analytics:read'] },
  get_production_analytics: { roles: ADMIN_MANAGER, scopes: ['analytics:read'] },

  // AI
  get_inventory_forecast: { roles: ADMIN_MANAGER, scopes: ['ai:use'] },
  get_demand_forecast: { roles: ADMIN_MANAGER, scopes: ['ai:use'] },
  get_artisan_recommendations: { roles: ADMIN_MANAGER, scopes: ['ai:use'] },
  ask_erp_assistant: { roles: ALL_ROLES, scopes: ['ai:use'] },
  get_daily_briefing: { roles: ALL_ROLES, scopes: ['ai:use'] },

  // User administration (Admin only)
  get_users: { roles: ADMIN_MANAGER, scopes: ['users:read'] }, // Manager sees Artisan accounts only (backend-enforced)
  ...writePair('approve_user', ADMIN_MANAGER, ['users:write']), // Manager: Artisan accounts only (backend-enforced)
  ...writePair('update_user_profile', ADMIN, ['users:write']),
  ...writePair('reject_user', ADMIN_MANAGER, ['users:write']),

  // Customers
  get_customers: { roles: ADMIN_MANAGER, scopes: ['customers:read'] },
  get_customer_details: { roles: ADMIN_MANAGER, scopes: ['customers:read'] },
  ...writePair('create_customer', ADMIN_MANAGER, ['customers:write']),
  ...writePair('update_customer', ADMIN_MANAGER, ['customers:write']),
  ...writePair('delete_customer', ADMIN_MANAGER, ['customers:write']),

  // Products
  get_products: { roles: ADMIN_MANAGER, scopes: ['products:read'] },
  get_product_details: { roles: ADMIN_MANAGER, scopes: ['products:read'] },
  ...writePair('create_product', ADMIN_MANAGER, ['products:write']),
  ...writePair('update_product', ADMIN_MANAGER, ['products:write']),
  ...writePair('delete_product', ADMIN_MANAGER, ['products:write']),

  // Raw materials, suppliers, purchase receiving
  ...writePair('create_material', ADMIN_MANAGER, ['inventory:write']),
  ...writePair('update_material', ADMIN_MANAGER, ['inventory:write']),
  ...writePair('create_supplier', ADMIN_MANAGER, ['procurement:write']),
  ...writePair('update_supplier', ADMIN_MANAGER, ['procurement:write']),
  ...writePair('receive_purchase_order', ADMIN_MANAGER, ['procurement:write']),

  // Workforce
  ...writePair('create_artisan', ADMIN_MANAGER, ['artisans:write']),
  ...writePair('update_artisan', ADMIN_MANAGER, ['artisans:write']),
  ...writePair('mark_attendance', ADMIN_MANAGER, ['attendance:write']),

  // Production & assignments
  ...writePair('create_production', ADMIN_MANAGER, ['production:write']),
  ...writePair('assignment_progress_update', ADMIN_MANAGER, ['production:write']),
  update_my_assignment_progress: { roles: ARTISAN, scopes: ['progress:write'], selfOnlyForArtisan: true },

  // Payments (backend restricts creation/status change to Admin)
  calculate_wages: { roles: ADMIN_MANAGER, scopes: ['payments:read'] },
  ...writePair('create_payment', ADMIN, ['payments:write']),
  ...writePair('payment_status_update', ADMIN, ['payments:write']),

  // Quality
  ...writePair('create_quality_check', ADMIN_MANAGER, ['quality:write']),
  ...writePair('rework_status_update', ADMIN_MANAGER, ['quality:write']),
};

export const RESOURCE_PERMISSIONS = {
  'business_overview': { roles: ADMIN_MANAGER, scopes: ['analytics:read'] },
  'orders_summary': { roles: ADMIN_MANAGER, scopes: ['orders:read'] },
  'inventory_summary': { roles: ADMIN_MANAGER, scopes: ['inventory:read'] },
  'production_status': { roles: ADMIN_MANAGER, scopes: ['production:read'] },
  'artisans_summary': { roles: ADMIN_MANAGER, scopes: ['artisans:read'] },
  'me_profile': { roles: ALL_ROLES, scopes: ['profile'] },
  'users_pending': { roles: ADMIN_MANAGER, scopes: ['users:read'] },
};

export const PROMPT_PERMISSIONS = {
  monthly_business_report: { roles: ADMIN_MANAGER, scopes: ['analytics:read'] },
  daily_business_summary: { roles: ADMIN_MANAGER, scopes: ['analytics:read'] },
  inventory_risk_analysis: { roles: ADMIN_MANAGER, scopes: ['inventory:read'] },
  production_delay_analysis: { roles: ADMIN_MANAGER, scopes: ['production:read'] },
  artisan_productivity_report: { roles: ADMIN_MANAGER, scopes: ['artisans:read'] },
  pending_order_analysis: { roles: ADMIN_MANAGER, scopes: ['orders:read'] },
  procurement_recommendation: { roles: ADMIN_MANAGER, scopes: ['procurement:read'] },
  my_work_summary: { roles: ARTISAN, scopes: ['production:read'] },
  pending_user_review: { roles: ADMIN_MANAGER, scopes: ['users:read'] },
};
