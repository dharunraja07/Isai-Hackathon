import {
  Boxes,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Factory,
  FileBarChart2,
  LayoutDashboard,
  Package,
  ShieldCheck,
  Sparkles,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

const ACTIVE_NAV_ITEMS = [
  {
    label: 'Dashboard',
    to: '/dashboard',
    icon: LayoutDashboard,
    roles: ['Admin', 'Manager', 'Artisan'],
  },
  {
    label: 'Customers',
    to: '/customers',
    icon: UserCheck,
    roles: ['Admin', 'Manager'],
  },
  {
    label: 'Products',
    to: '/products',
    icon: Package,
    roles: ['Admin', 'Manager'],
  },
  {
    label: 'Orders',
    to: '/orders',
    icon: ClipboardList,
    roles: ['Admin', 'Manager'],
  },
  {
    label: 'Inventory',
    to: '/inventory',
    icon: Boxes,
    roles: ['Admin', 'Manager'],
  },
  {
    label: 'Procurement',
    to: '/procurement',
    icon: Truck,
    roles: ['Admin', 'Manager'],
  },
  {
    label: 'Production',
    to: '/production',
    icon: Factory,
    roles: ['Admin', 'Manager', 'Artisan'],
  },
  {
    label: 'Quality Control',
    to: '/quality',
    icon: CheckCircle2,
    roles: ['Admin', 'Manager'],
  },
  {
    label: 'Artisans',
    to: '/artisans',
    icon: Users,
    roles: ['Admin', 'Manager'],
  },
  {
    label: 'Attendance',
    to: '/attendance',
    icon: CalendarCheck,
    roles: ['Admin', 'Manager', 'Artisan'],
  },
  {
    label: 'Payments',
    to: '/payments',
    icon: Wallet,
    roles: ['Admin', 'Manager', 'Artisan'],
  },
  {
    label: 'Reports',
    to: '/reports',
    icon: FileBarChart2,
    roles: ['Admin', 'Manager'],
  },
  {
    label: 'AI Assistant',
    to: '/ai-assistant',
    icon: Sparkles,
    roles: ['Admin', 'Manager', 'Artisan'],
  },
  {
    label: 'Users & Access',
    to: '/users',
    icon: ShieldCheck,
    roles: ['Admin'],
  },
];

const UPCOMING_NAV_ITEMS = [];

export default function Sidebar({ isOpen, onClose }) {
  const { user } = useAuth();

  const visibleItems = ACTIVE_NAV_ITEMS.filter((item) => item.roles.includes(user?.role));

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#2563EB] text-white flex items-center justify-center font-bold text-sm">
              AE
            </div>
            <div>
              <p className="text-sm font-bold text-[#111827] leading-none">ArtisanERP</p>
              <p className="text-[11px] text-[#6B7280] mt-0.5">Cluster Management</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6B7280] hover:bg-slate-100 lg:hidden cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-6">
          <div>
            <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Workspace
            </p>
            <div className="space-y-1">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                        isActive
                          ? 'bg-blue-50 text-[#2563EB]'
                          : 'text-[#6B7280] hover:bg-slate-50 hover:text-[#111827]'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>

          {UPCOMING_NAV_ITEMS.length > 0 && (
            <div>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Roadmap Modules
              </p>
              <div className="space-y-1">
                {UPCOMING_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="flex items-center justify-between px-3 py-2 rounded-lg text-xs text-slate-400 select-none"
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-medium text-slate-500">
                        {item.phase}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-slate-100">
          <div className="flex items-center gap-3 px-2 py-1.5 rounded-lg bg-slate-50">
            <div className="w-8 h-8 rounded-full bg-blue-100 text-[#2563EB] flex items-center justify-center text-xs font-semibold">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#111827] truncate">{user?.name}</p>
              <p className="text-[11px] text-[#6B7280]">{user?.role}</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
