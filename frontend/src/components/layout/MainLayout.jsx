import {
  Boxes,
  CalendarCheck,
  ClipboardList,
  Factory,
  LayoutDashboard,
  Menu,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import Navbar from './Navbar';
import Sidebar from './Sidebar';

export default function MainLayout({ title, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user } = useAuth();
  const isArtisan = user?.role === 'Artisan';

  const mobileQuickLinks = isArtisan
    ? [
        { label: 'Home', to: '/dashboard', icon: LayoutDashboard },
        { label: 'My Work', to: '/production', icon: Factory },
        { label: 'Attendance', to: '/attendance', icon: CalendarCheck },
        { label: 'Payments', to: '/payments', icon: Wallet },
      ]
    : [
        { label: 'Home', to: '/dashboard', icon: LayoutDashboard },
        { label: 'Orders', to: '/orders', icon: ClipboardList },
        { label: 'Inventory', to: '/inventory', icon: Boxes },
        { label: 'Production', to: '/production', icon: Factory },
      ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0">
        <Navbar title={title} onMenuClick={() => setSidebarOpen(true)} />
        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      <nav
        aria-label="Mobile quick navigation"
        className="fixed bottom-0 inset-x-0 z-20 bg-white border-t border-slate-200 grid grid-cols-5 lg:hidden shadow-[0_-2px_10px_rgba(15,23,42,0.05)]"
      >
        {mobileQuickLinks.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center py-2 px-1 text-[11px] font-medium transition ${
                  isActive ? 'text-[#2563EB]' : 'text-[#6B7280]'
                }`
              }
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span className="truncate max-w-full">{item.label}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="flex flex-col items-center justify-center py-2 px-1 text-[11px] font-medium text-[#6B7280] cursor-pointer"
        >
          <Menu className="w-5 h-5 mb-0.5" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
