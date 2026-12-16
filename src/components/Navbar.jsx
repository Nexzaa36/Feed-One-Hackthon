import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  KeyRound,
  Leaf,
  LogOut,
  Menu,
  Package,
  Radar,
  ShieldCheck,
  Sparkles,
  Truck,
  Utensils,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocketEvent } from '../hooks/useSocket';
import { api } from '../services/api';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(() => {
    if (!user) return;
    api
      .getNotifications()
      .then((res) => {
        setNotifications(res.notifications || []);
        setUnreadCount(res.unread_count || 0);
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return undefined;
    }
    loadNotifications();
    const id = setInterval(loadNotifications, 15000);
    return () => clearInterval(id);
  }, [user, loadNotifications]);

  useSocketEvent('notification:new', loadNotifications, Boolean(user));
  useSocketEvent('extension:requested', loadNotifications, user?.role === 'donor');
  useSocketEvent('extension:approved', loadNotifications, user?.role === 'claimer');
  useSocketEvent('extension:rejected', loadNotifications, user?.role === 'claimer');
  useSocketEvent('reservation:expiring', loadNotifications, Boolean(user));
  useSocketEvent('reservation:expired', loadNotifications, Boolean(user));

  const handleMarkRead = async (id) => {
    try {
      await api.markNotificationRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

  const navItems = [
    { to: '/radar', label: 'Rescue Radar', icon: Radar },
    { to: '/rescueiq', label: 'RescueIQ', icon: Activity },
    ...(user?.role === 'donor'
      ? [
          { to: '/donor', label: 'Donor Hub', icon: Utensils },
          { to: '/ai-post', label: 'AI Post', icon: Sparkles },
          { to: '/verify', label: 'Verify', icon: KeyRound },
        ]
      : user?.role === 'delivery_partner'
        ? [{ to: '/delivery', label: 'Courier Hub', icon: Truck }]
        : user?.role === 'admin'
          ? [
              { to: '/delivery', label: 'Courier Hub', icon: Truck },
              { to: '/orders', label: 'My Orders', icon: Package },
            ]
          : user?.role === 'claimer'
            ? [
                { to: '/orders', label: 'My Orders', icon: Package },
                { to: '/ngo-rescue', label: 'NGO Bulk', icon: Truck },
              ]
            : [
                { to: '/ai-post', label: 'AI Post', icon: Sparkles },
                { to: '/ngo-rescue', label: 'NGO Bulk', icon: Truck },
              ]),
    { to: '/impact', label: 'Impact Wall', icon: BarChart3 },
  ];

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-[#F8FAF5]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5 text-[#17251C] group shrink-0">
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[#102A1C] text-[#BDF567] transition-transform group-hover:scale-105">
            <Leaf className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="leading-tight">
            <span className="font-display text-lg font-bold tracking-tight">Feed One</span>
            <span className="hidden sm:block text-[11px] font-medium text-[#475569]">
              Rescue Before Zero
            </span>
          </div>
        </Link>

        <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold transition-colors duration-120 ${
                    isActive
                      ? 'bg-[#DCFCE7] text-[#102A1C]'
                      : 'text-[#475569] hover:bg-[#EFF1EC] hover:text-[#17251C]'
                  }`
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          {user ? (
            <div className="flex items-center gap-2.5 relative">
              <button
                type="button"
                onClick={() => setNotifOpen((p) => !p)}
                aria-label="Notifications"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#17251C] hover:bg-[#EFF1EC] cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-12 z-50 w-80 rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-lg space-y-2">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                    <span className="text-xs font-bold text-[#17251C]">Notifications</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-[11px] font-semibold text-[#475569] cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#475569]">No notifications yet.</p>
                  ) : (
                    <div className="max-h-64 overflow-y-auto space-y-2">
                      {notifications.slice(0, 8).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => !n.is_read && handleMarkRead(n.id)}
                          className={`w-full text-left rounded-lg border p-2.5 text-xs ${
                            n.is_read
                              ? 'border-[#E2E8F0] bg-[#F8FAF5] text-[#475569]'
                              : 'border-[#15803D]/30 bg-[#DCFCE7]/40 text-[#17251C]'
                          }`}
                        >
                          <p className="font-semibold">{n.title}</p>
                          <p className="mt-0.5 text-[11px]">{n.message}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs">
                <ShieldCheck className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                <span className="font-semibold text-[#17251C] max-w-[130px] truncate">{user.name}</span>
                <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#102A1C]">
                  {user.role}
                </span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm font-semibold text-[#17251C] hover:bg-[#EFF1EC] transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <Link
                to="/auth"
                className="rounded-md px-3.5 py-2 text-sm font-semibold text-[#17251C] hover:bg-[#EFF1EC] transition-colors"
              >
                Sign In
              </Link>
              <Link
                to="/auth?tab=register"
                className="rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#102A1C] transition-colors"
              >
                Get Started
              </Link>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#17251C]"
          aria-expanded={mobileOpen}
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-[#E2E8F0] bg-white px-4 py-4 space-y-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-md px-3.5 py-2.5 text-sm font-semibold ${
                    isActive ? 'bg-[#DCFCE7] text-[#102A1C]' : 'text-[#17251C] hover:bg-[#EFF1EC]'
                  }`
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </NavLink>
            );
          })}
          <div className="pt-2 border-t border-[#E2E8F0]">
            {user ? (
              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="text-xs">
                  <p className="font-semibold text-[#17251C]">{user.name}</p>
                  <p className="text-[#475569] uppercase">{user.role}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] px-3 py-2 text-xs font-semibold text-[#17251C]"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign out
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Link
                  to="/auth"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-md border border-[#CBD5E1] px-3 py-2.5 text-center text-sm font-semibold text-[#17251C]"
                >
                  Sign In
                </Link>
                <Link
                  to="/auth?tab=register"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-md bg-[#15803D] px-3 py-2.5 text-center text-sm font-semibold text-white"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
