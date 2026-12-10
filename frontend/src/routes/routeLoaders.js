export const routeImporters = {
  '/customers': () => import('../pages/customers/Customers'),
  '/products': () => import('../pages/orders/Products'),
  '/orders': () => import('../pages/orders/Orders'),
  '/inventory': () => import('../pages/inventory/Inventory'),
  '/procurement': () => import('../pages/procurement/Procurement'),
  '/production': () => import('../pages/production/Production'),
  '/quality': () => import('../pages/quality/Quality'),
  '/artisans': () => import('../pages/artisans/Artisans'),
  '/attendance': () => import('../pages/attendance/Attendance'),
  '/payments': () => import('../pages/payments/Payments'),
  '/reports': () => import('../pages/reports/Reports'),
  '/ai-assistant': () => import('../pages/ai-assistant/AiAssistant'),
  '/users': () => import('../pages/auth/Users'),
  '/settings': () => import('../pages/settings/Settings'),
};

const prefetchedRoutes = new Set();

export function prefetchRoute(path) {
  if (!path || prefetchedRoutes.has(path)) return;
  const loader = routeImporters[path];
  if (!loader) return;
  prefetchedRoutes.add(path);
  loader().catch(() => {
    prefetchedRoutes.delete(path);
  });
}
