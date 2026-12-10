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
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import TranslationTree from '../common/TranslationTree';
import Navbar from './Navbar';
import Sidebar from './Sidebar';

export default function MainLayout({ title, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const { t } = useTranslation();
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
    <div className="min-h-screen bg-[#F5F0E6] text-[#292524] flex">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Navbar title={title} onMenuClick={() => setSidebarOpen(true)} />
        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <TranslationTree>{children}</TranslationTree>
        </main>
        <footer className="border-t border-[#E3D8C8] bg-[#FFFCF5]/80 px-3.5 sm:px-6 lg:px-8 pt-4 pb-20 lg:pb-4">
          <TranslationTree>
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#78716C]">
              <span>ArtisanERP · Kottravai (Revival of Heritage)</span>
              <span>
                Developed by{' '}
                <span className="font-semibold text-[#8B4513]"> Team Tech Wizards</span>
              </span>
            </div>
          </TranslationTree>
        </footer>
      </div>

      <nav
        aria-label={t('Mobile quick navigation')}
        className="fixed bottom-0 inset-x-0 z-20 bg-[#FFFCF5] border-t border-[#E3D8C8] grid grid-cols-5 lg:hidden shadow-[0_-2px_10px_rgba(41,37,36,0.06)]"
      >
        <TranslationTree>
          <>
            {mobileQuickLinks.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center py-2 px-1 text-[11px] font-medium transition ${
                      isActive ? 'text-[#8B4513]' : 'text-[#78716C]'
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
              className="flex flex-col items-center justify-center py-2 px-1 text-[11px] font-medium text-[#78716C] cursor-pointer"
            >
              <Menu className="w-5 h-5 mb-0.5" />
              <span>More</span>
            </button>
          </>
        </TranslationTree>
      </nav>
    </div>
  );
}
