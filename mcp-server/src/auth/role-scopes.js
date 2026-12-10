// Single source of truth: which OAuth scopes each ERP role may ever receive.
// Used by the built-in authorization server when minting tokens. Tools are
// additionally gated by role in permissions.js, and the ERP backend enforces
// its own role checks on every call (defence in depth).

export const ALL_SCOPES = [
  'mcp',
  'erp:read',
  'orders:read',
  'orders:write',
  'inventory:read',
  'inventory:write',
  'production:read',
  'production:write',
  'artisans:read',
  'artisans:write',
  'procurement:read',
  'procurement:write',
  'attendance:read',
  'attendance:write',
  'payments:read',
  'payments:write',
  'quality:read',
  'quality:write',
  'analytics:read',
  'customers:read',
  'customers:write',
  'products:read',
  'products:write',
  'users:read',
  'users:write',
  'ai:use',
  'profile',
  'progress:write',
];

// Backend: only Admin may create/change payments. Managers may list users and approve/reject
// Artisan accounts (the backend refuses Manager actions on non-Artisan accounts).
const ADMIN_ONLY = new Set(['payments:write']);
const ARTISAN_SCOPES = [
  'mcp',
  'erp:read',
  'production:read',
  'attendance:read',
  'payments:read',
  'artisans:read',
  'ai:use',
  'profile',
  'progress:write',
];

export const ROLE_SCOPES = {
  Admin: ALL_SCOPES.filter((s) => s !== 'progress:write'),
  Manager: ALL_SCOPES.filter((s) => !ADMIN_ONLY.has(s) && s !== 'progress:write'),
  Artisan: ARTISAN_SCOPES,
};

/** Scopes a role may receive for a client request (empty request => full role set). */
export function grantScopes(role, requested = []) {
  const allowed = ROLE_SCOPES[role] || [];
  const wanted = requested.filter((s) => allowed.includes(s));
  if (wanted.length === 0) return [...allowed];
  return Array.from(new Set(['mcp', ...wanted]));
}
