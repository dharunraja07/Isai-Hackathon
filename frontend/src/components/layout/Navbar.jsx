
import {
  AlertTriangle,
  Bell,
  Calendar,
  ChevronDown,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  UserPen,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../context/SocketContext';
import api from '../../services/api';
import Button from '../common/Button';
import EditProfileModal from '../common/EditProfileModal';
import TranslationTree from '../common/TranslationTree';

export default function Navbar({ onMenuClick, title = 'Dashboard' }) {
  const { i18n } = useTranslation();
  const { user, logout } = useAuth();
  const socket = useSocket();
  const navigate = useNavigate();

  const [globalQuery, setGlobalQuery] = useState('');
  const [lowStockAlerts, setLowStockAlerts] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);

  const isArtisan = user?.role === 'Artisan';
  const [today] = useState(() => new Date());

  const todayLabel = new Intl.DateTimeFormat(
    i18n.resolvedLanguage?.startsWith('ta') ? 'ta-IN' : 'en-IN',
    {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }
  ).format(today);

  const fetchLowStockAlerts = useCallback(() => {
    if (isArtisan) return;

    api
      .get('/materials/low-stock')
      .then((res) => {
        setLowStockAlerts(res.data?.data?.materials || []);
      })
      .catch(() => {});
  }, [isArtisan]);

  useEffect(() => {
    fetchLowStockAlerts();
  }, [fetchLowStockAlerts]);

  useEffect(() => {
    if (!socket || isArtisan) return undefined;

    socket.on('inventory:updated', fetchLowStockAlerts);

    return () => {
      socket.off('inventory:updated', fetchLowStockAlerts);
    };
  }, [socket, isArtisan, fetchLowStockAlerts]);

  function handleGlobalSearch(e) {
    e.preventDefault();
    const q = globalQuery.trim();
    if (!q) return;

    navigate(isArtisan ? '/production' : `/products?search=${encodeURIComponent(q)}`);
    setGlobalQuery('');
  }

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <TranslationTree>
      <header className="h-16 bg-[#FFFCF5] border-b border-[#E3D8C8] px-3.5 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onMenuClick}
            className="p-2 -ml-1 rounded-xl text-[#78716C] hover:bg-[#F0E9DC] lg:hidden cursor-pointer shrink-0"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="min-w-0">
            <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#78716C]">
              <span>Kottravai ERP</span>
              <span>/</span>
              <span className="text-[#8B4513] font-medium">{title}</span>
            </div>
            <h1 className="text-base sm:text-lg font-semibold text-[#292524] truncate leading-tight">
              {title}
            </h1>
          </div>
        </div>

        <form
          onSubmit={handleGlobalSearch}
          className="hidden md:flex items-center relative w-64 lg:w-80"
        >
          <Search className="w-4 h-4 text-[#78716C] absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            placeholder={isArtisan ? 'Jump to tasks...' : 'Search products & catalogue...'}
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-[#E3D8C8] bg-[#F5F0E6]/60 text-xs text-[#292524] placeholder:text-[#78716C] focus:outline-none focus:ring-2 focus:ring-[#D4A373]"
          />
        </form>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F0E9DC] text-xs text-[#78716C]">
            <Calendar className="w-3.5 h-3.5 text-[#8B4513]" />
            {todayLabel}
          </span>

          <button
            type="button"
            onClick={() => navigate(isArtisan ? '/production' : '/orders')}
            className="sm:hidden p-2 rounded-xl bg-[#8B4513] text-white hover:bg-[#73380E] cursor-pointer"
            aria-label={isArtisan ? 'My Work' : 'New Order'}
          >
            <Plus className="w-4 h-4" />
          </button>

          <Button
            size="sm"
            onClick={() => navigate(isArtisan ? '/production' : '/orders')}
            className="hidden sm:inline-flex"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isArtisan ? 'My Work' : 'New Order'}</span>
          </Button>

          {!isArtisan && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-xl border border-[#E3D8C8] bg-[#FFFCF5] text-[#78716C] hover:bg-[#F0E9DC] hover:text-[#292524] cursor-pointer"
                aria-label="Low stock notifications"
              >
                <Bell className="w-4 h-4" />
                {lowStockAlerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center">
                    {lowStockAlerts.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-lg p-3 z-30">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E3D8C8]">
                    <span className="text-xs font-semibold text-[#292524]">
                      Inventory Alerts ({lowStockAlerts.length})
                    </span>
                    <Link
                      to="/inventory"
                      onClick={() => setNotifOpen(false)}
                      className="text-[11px] font-medium text-[#8B4513] hover:underline"
                    >
                      View Inventory
                    </Link>
                  </div>
                  <div className="mt-2 space-y-2 max-h-56 overflow-y-auto">
                    {lowStockAlerts.length === 0 ? (
                      <p className="text-xs text-[#78716C] py-3 text-center">
                        All raw materials are adequately stocked.
                      </p>
                    ) : (
                      lowStockAlerts.map((mat) => (
                        <div
                          key={mat._id}
                          className="flex items-start gap-2 p-2 rounded-xl bg-[#F0E9DC]/60 text-xs"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
                          <div>
                            <p className="font-medium text-[#292524]">{mat.name}</p>
                            <p className="text-[11px] text-[#78716C]">
                              {mat.availableStock} / {mat.minimumStock} {mat.unit}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((prev) => !prev);
                setNotifOpen(false);
              }}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-[#E3D8C8] bg-[#F0E9DC]/70 hover:bg-[#F0E9DC] text-xs cursor-pointer"
            >
              {user?.profilePicture ? (
                <img
                  src={user.profilePicture}
                  alt={user.name || 'Profile'}
                  className="w-6 h-6 rounded-full object-cover border border-[#D4A373] shrink-0"
                />
              ) : (
                <span className="w-6 h-6 rounded-full bg-[#8B4513]/15 text-[#8B4513] flex items-center justify-center text-[11px] font-bold shrink-0">
                  {user?.name?.charAt(0)?.toUpperCase() || 'A'}
                </span>
              )}
              <span className="hidden sm:inline font-medium text-[#292524] max-w-[110px] truncate">
                {user?.name}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#8B4513]/15 text-[#8B4513] font-semibold text-[11px]">
                {user?.role}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#78716C]" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-52 bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-lg p-2 z-30 text-xs">
                <div className="px-2.5 py-2 border-b border-[#E3D8C8]">
                  <p className="font-semibold text-[#292524] truncate">{user?.name}</p>
                  <p className="text-[11px] text-[#78716C] truncate">{user?.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    setEditProfileOpen(true);
                  }}
                  className="mt-1 w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-[#292524] hover:bg-[#F0E9DC] cursor-pointer text-left"
                >
                  <UserPen className="w-3.5 h-3.5 text-[#8B4513]" />
                  Edit Profile
                </button>
                <Link
                  to="/settings"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2 px-2.5 py-2 rounded-xl text-[#292524] hover:bg-[#F0E9DC]"
                >
                  <Settings className="w-3.5 h-3.5 text-[#78716C]" />
                  Settings
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-[#DC2626] hover:bg-red-50 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <EditProfileModal isOpen={editProfileOpen} onClose={() => setEditProfileOpen(false)} />
    </TranslationTree>
  );
}
