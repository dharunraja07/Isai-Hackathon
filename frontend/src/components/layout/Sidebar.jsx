import {
  Boxes,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Factory,
  FileBarChart2,
  LayoutDashboard,
  Package,
  Settings,
  ShieldCheck,
  Sparkles,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { prefetchRoute } from '../../routes/routeLoaders';
import TranslationTree from '../common/TranslationTree';
import { KOTTRAVAI_LOGO } from '../../utils/productImages';

const MENU_GROUPS = [
  {
    id: 'overview',
    label: 'Commerce & Core',
    items: [
      {
        label: 'Dashboard',
        to: '/dashboard',
        icon: LayoutDashboard,
        roles: ['Admin', 'Manager', 'Artisan'],
      },
      { label: 'Products', to: '/products', icon: Package, roles: ['Admin', 'Manager'] },
      { label: 'Orders', to: '/orders', icon: ClipboardList, roles: ['Admin', 'Manager'] },
      { label: 'Customers', to: '/customers', icon: UserCheck, roles: ['Admin', 'Manager'] },
    ],
  },
  {
    id: 'operations',
    label: 'Craft & Supply Chain',
    items: [
      { label: 'Inventory', to: '/inventory', icon: Boxes, roles: ['Admin', 'Manager'] },
      { label: 'Procurement', to: '/procurement', icon: Truck, roles: ['Admin', 'Manager'] },
      {
        label: 'Production',
        to: '/production',
        icon: Factory,
        roles: ['Admin', 'Manager', 'Artisan'],
      },
      { label: 'Quality Control', to: '/quality', icon: CheckCircle2, roles: ['Admin', 'Manager'] },
    ],
  },
  {
    id: 'workforce',
    label: 'Artisan Workforce',
    items: [
      { label: 'Artisans', to: '/artisans', icon: Users, roles: ['Admin', 'Manager'] },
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
    ],
  },
  {
    id: 'intelligence',
    label: 'Intelligence & Admin',
    items: [
      {
        label: 'AI Insights',
        to: '/ai-assistant',
        icon: Sparkles,
        roles: ['Admin', 'Manager'],
      },
      { label: 'Reports', to: '/reports', icon: FileBarChart2, roles: ['Admin', 'Manager'] },
      { label: 'Users & Access', to: '/users', icon: ShieldCheck, roles: ['Admin', 'Manager'] },
      {
        label: 'Settings',
        to: '/settings',
        icon: Settings,
        roles: ['Admin', 'Manager', 'Artisan'],
      },
    ],
  },
];

export default function Sidebar({ isOpen, onClose, collapsed, onToggleCollapse }) {
  const { user } = useAuth();
  const [expandedGroups, setExpandedGroups] = useState({
    overview: true,
    operations: true,
    workforce: true,
    intelligence: true,
  });

  function toggleGroup(id) {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <TranslationTree>
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#292524]/40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 bg-[#FFFCF5] border-r border-[#E3D8C8] flex flex-col transition-all duration-200 lg:sticky lg:top-0 lg:h-screen lg:self-start lg:shrink-0 lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'lg:w-20' : 'w-64'}`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#E3D8C8] bg-[#F0E9DC]/65 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={KOTTRAVAI_LOGO}
              alt="Kottravai logo"
              className="w-9 h-9 rounded-xl object-contain bg-white p-1 border border-[#E3D8C8] shrink-0"
            />
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#8B4513] leading-none truncate">Kottravai</p>
                <p className="text-[11px] text-[#78716C] mt-0.5 truncate">
                  ArtisanERP • Heritage
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#78716C] hover:bg-[#E3D8C8]/60 lg:hidden cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-[#78716C] hover:bg-[#E3D8C8]/60 hover:text-[#292524] cursor-pointer"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-4">
          {MENU_GROUPS.map((group) => {
            const visible = group.items.filter((item) => item.roles.includes(user?.role));
            if (visible.length === 0) return null;
            const isGroupOpen = expandedGroups[group.id];

            return (
              <div key={group.id}>
                {!collapsed && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className="w-full flex items-center justify-between px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#78716C] hover:text-[#292524] cursor-pointer"
                  >
                    <span>{group.label}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        isGroupOpen ? '' : '-rotate-90'
                      }`}
                    />
                  </button>
                )}

                {(collapsed || isGroupOpen) && (
                  <div className="space-y-1">
                    {visible.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={onClose}
                          onMouseEnter={() => prefetchRoute(item.to)}
                          onFocus={() => prefetchRoute(item.to)}
                          title={collapsed ? item.label : undefined}
                          className={({ isActive }) =>
                            `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                              collapsed ? 'justify-center' : ''
                            } ${
                              isActive
                                ? 'bg-[#8B4513] text-[#FFFCF5] shadow-xs'
                                : 'text-[#78716C] hover:bg-[#F0E9DC] hover:text-[#292524]'
                            }`
                          }
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#E3D8C8] bg-[#F0E9DC]/45 shrink-0">
          <div
            className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-[#FFFCF5] border border-[#E3D8C8] ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <div className="w-8 h-8 rounded-full overflow-hidden bg-[#8B4513]/15 text-[#8B4513] flex items-center justify-center text-xs font-bold shrink-0">
              {user?.profilePicture ? (
                <img
                  src={user.profilePicture}
                  alt={user.name || 'Profile'}
                  className="w-full h-full object-cover"
                />
              ) : (
                user?.name?.charAt(0)?.toUpperCase() || 'A'
              )}
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#292524] truncate">{user?.name}</p>
                <p className="text-[11px] text-[#78716C]">{user?.role}</p>
              </div>
            )}
          </div>
        </div>
      </aside>
    </>
    </TranslationTree>
  );
}
