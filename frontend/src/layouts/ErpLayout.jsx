 import { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  ScanBarcode,
  Package,
  Boxes,
  Tags,
  ClockAlert,
  ClipboardList,
  Truck,
  Users,
  Award,
  BookOpenCheck,
  ShoppingBag,
  ReceiptText,
  FileSpreadsheet,
  Mic,
  BarChart3,
  UserCog,
  Settings,
  Search,
  Bell,
  Plus,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  KeyRound,
  Store,
  RefreshCw,
  Keyboard,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { LanguageToggle } from '../components/ui/LanguageToggle';
import { api, getErrorMessage, NOTIFICATIONS_UPDATED_EVENT } from '../services/api';
import { formatDateIN, formatTime12, formatINR, formatDateTimeIN } from '../utils/formatters';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import { getStaffHomeRoute } from '../config/constants';

const NAV_GROUPS = [
  {
    id: 'core',
    titleKey: 'nav.groups.operations',
    items: [
      { to: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard, perm: 'dashboard.view', highlight: true },
      { to: '/inventory', labelKey: 'nav.stockInventory', icon: Boxes, perm: 'inventory.view', highlight: true },
      { to: '/suppliers', labelKey: 'nav.supplierMgmt', icon: Truck, perm: 'suppliers.view', highlight: true },
      { to: '/billing', labelKey: 'nav.billing', icon: ReceiptText, perm: 'pos.access', highlight: true },
      { to: '/retail-sales', labelKey: 'nav.retailSales', icon: FileSpreadsheet, perm: 'pos.access' },
      { to: '/quotations', labelKey: 'nav.quotations', icon: ClipboardList, perm: 'pos.access' },
      { to: '/picking', labelKey: 'nav.pickingAssistant', icon: Mic, perm: 'pos.access' },
      { to: '/employees', labelKey: 'nav.employees', icon: UserCog, perm: 'employees.view' },
      { to: '/notifications', labelKey: 'nav.notifications', icon: Bell, perm: 'dashboard.view', showUnreadBadge: true, highlight: true },
    ],
  },
];

const SHORTCUTS = [
  { keys: 'Ctrl + K', desc: 'Focus global search' },
  { keys: 'F2', desc: 'Focus POS barcode / product search' },
  { keys: 'F9', desc: 'Complete current POS sale' },
  { keys: 'Esc', desc: 'Close active modal or dropdown' },
];

export function ErpLayout() {
  const { user, logout, hasPermission } = useAuth();
  const toast = useToast();
  const { t } = useLanguage();
  const { theme, toggle: toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [sidebarHover, setSidebarHover] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [clock, setClock] = useState(new Date());

  // Global search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchWrapRef = useRef(null);
  const searchInputRef = useRef(null);

  // Notifications
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [scanningAlerts, setScanningAlerts] = useState(false);

  // Quick actions, shortcuts & Profile
  const [quickOpen, setQuickOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === '?' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        setShortcutsOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setQuickOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const fetchNotifications = async () => {
    try {
      const res = await api.get('/notifications');
      setNotifications(res.data.data.items || []);
      setUnreadCount(res.data.data.unreadCount || 0);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    fetchNotifications();
    const onRefresh = () => {
      fetchNotifications();
    };
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, onRefresh);
    window.addEventListener('focus', onRefresh);
    window.addEventListener('storage', onRefresh);
    const pollId = setInterval(fetchNotifications, 15000);
    return () => {
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, onRefresh);
      window.removeEventListener('focus', onRefresh);
      window.removeEventListener('storage', onRefresh);
      clearInterval(pollId);
    };
  }, []);

  useEffect(() => {
    const onDocClick = (e) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api.get(`/settings/search?q=${encodeURIComponent(searchQuery.trim())}`);
        setSearchResults(res.data.data);
        setSearchOpen(true);
      } catch {
        setSearchResults(null);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const unreadNotifications = notifications.filter((n) => !n.isRead && !n.isCompleted);

  const handleOpenNotification = async (n) => {
    setNotifOpen(false);
    if (!n.isRead) {
      await handleMarkRead(n.id);
    }
    navigate(`/notifications?id=${n.id}`);
  };

  const handleMarkRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      fetchNotifications();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.post('/notifications/mark-all-read');
      fetchNotifications();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleScanAlerts = async () => {
    setScanningAlerts(true);
    try {
      await api.post('/notifications/scan');
      await fetchNotifications();
      toast.success('Live stock, expiry, and credit alerts refreshed');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setScanningAlerts(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwSaving(true);
    try {
      await api.post('/auth/change-password', pwForm);
      toast.success('Password updated successfully');
      setPwModalOpen(false);
      setPwForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPwSaving(false);
    }
  };

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => hasPermission(item.perm)),
  })).filter((group) => group.items.length > 0);

  const isExpanded = (isMobile) => isMobile || !collapsed || sidebarHover;

  const renderSidebarContent = (isMobile = false) => {
    const expanded = isExpanded(isMobile);
    return (
      <div className="flex h-full flex-col">
        <div
          className="flex h-14 items-center justify-between border-b px-3.5 shrink-0"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <Link to={getStaffHomeRoute(user)} className="flex items-center gap-2.5 min-w-0" onClick={() => setMobileOpen(false)}>
            <img src="/SMS.png" alt="Sri Murugan Stores" className="h-8 w-8 shrink-0 rounded-lg object-contain bg-[#FFFAEC] p-0.5 border" style={{ borderColor: 'var(--color-border)' }} />
            {expanded && (
              <div className="min-w-0">
                <div className="font-display text-sm font-bold truncate" style={{ color: 'var(--color-ink)' }}>
                  {t('common.brandShort')}
                </div>
                <div className="text-[11px] truncate" style={{ color: 'var(--color-ink-muted)' }}>
                  {t('common.brandSub')}
                </div>
              </div>
            )}
          </Link>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1 rounded-md hover:bg-[var(--color-surface-hover)] cursor-pointer"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:inline-flex p-1.5 rounded-md hover:bg-[var(--color-surface-hover)] cursor-pointer"
              style={{ color: 'var(--color-ink-muted)' }}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
          {visibleGroups.map((group) => (
            <div key={group.id}>
              {expanded && (
                <div
                  className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--color-ink-muted)' }}
                >
                  {t(group.titleKey)}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const label = t(item.labelKey);
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setMobileOpen(false)}
                      title={!expanded ? label : undefined}
                      className={({ isActive }) =>
                        `relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] whitespace-nowrap transition-colors ${
                          isActive ? 'font-semibold' : 'font-medium hover:bg-[var(--color-surface-hover)]'
                        }`
                      }
                      style={({ isActive }) => ({
                        backgroundColor: isActive ? 'var(--color-accent-soft)' : 'transparent',
                        color: isActive ? 'var(--color-ink)' : 'var(--color-ink-muted)',
                      })}
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span
                              className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r"
                              style={{ backgroundColor: 'var(--color-active-bg)' }}
                            />
                          )}
                          <Icon
                            className="h-4 w-4 shrink-0"
                            style={{ color: isActive ? 'var(--color-accent-text)' : 'currentColor' }}
                          />
                          {expanded && <span className="truncate flex-1">{label}</span>}
                          {expanded && item.showUnreadBadge && unreadCount > 0 && (
                            <span
                              className="ml-auto px-1.5 py-0.5 rounded-full text-[10px] font-mono-num font-bold text-white"
                              style={{ backgroundColor: 'var(--color-danger-solid)' }}
                            >
                              {unreadCount > 99 ? '99+' : unreadCount}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t p-2.5 shrink-0 space-y-1" style={{ borderColor: 'var(--color-border)' }}>
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-semibold whitespace-nowrap transition-colors hover:brightness-95"
            style={{ backgroundColor: 'var(--color-active-bg)', color: 'var(--color-active-fg)' }}
          >
            <Store className="h-4 w-4 shrink-0" />
            {expanded && <span>{t('nav.storefront')}</span>}
          </Link>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex pb-16 lg:pb-0" style={{ backgroundColor: 'var(--color-bg)' }}>
      {/* Desktop Sidebar */}
      <aside
        onMouseEnter={() => collapsed && setSidebarHover(true)}
        onMouseLeave={() => setSidebarHover(false)}
        className={`no-print hidden lg:flex flex-col border-r sticky top-0 h-screen shrink-0 transition-all duration-150 z-40 ${
          !collapsed || sidebarHover ? 'w-64' : 'w-16'
        }`}
        style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            className="relative z-10 w-68 max-w-[85vw] h-full border-r"
            style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
          >
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header
          className="no-print sticky top-0 z-30 h-14 border-b flex items-center justify-between gap-3 px-4"
          style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
        >
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--color-border)', color: 'var(--color-ink)' }}
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Global Search */}
            <div ref={searchWrapRef} className="relative flex-1 max-w-md min-w-0">
              <div className="relative">
                <Search
                  className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--color-ink-muted)' }}
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onFocus={() => searchResults && setSearchOpen(true)}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('nav.searchPlaceholder')}
                  className="w-full rounded-lg border pl-8 pr-3 py-1.5 text-sm"
                  style={{
                    backgroundColor: 'var(--color-surface-subtle)',
                    borderColor: 'var(--color-border)',
                    color: 'var(--color-ink)',
                  }}
                />
              </div>

              {searchOpen && searchResults && (
                <div
                  className="absolute left-0 right-0 mt-1.5 rounded-xl border p-2 max-h-96 overflow-y-auto z-50"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                    boxShadow: 'var(--shadow-3)',
                  }}
                >
                  {Object.values(searchResults).every((arr) => arr.length === 0) ? (
                    <p className="p-3 text-xs text-center" style={{ color: 'var(--color-ink-muted)' }}>
                      No matches for &ldquo;{searchQuery}&rdquo;
                    </p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {searchResults.products?.length > 0 && (
                        <div>
                          <div className="px-2 py-1 font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
                            Products
                          </div>
                          {searchResults.products.map((p) => (
                            <button
                              key={`p-${p.id}`}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                navigate(`/products/${p.id}`);
                              }}
                              className="w-full flex items-center justify-between px-2 py-1.5 rounded-md hover:bg-[var(--color-surface-hover)] text-left cursor-pointer"
                            >
                              <span className="truncate font-medium">{p.name}</span>
                              <span className="font-mono-num shrink-0 ml-2">{formatINR(p.sellingPrice)}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.customers?.length > 0 && (
                        <div>
                          <div className="px-2 py-1 font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
                            Customers
                          </div>
                          {searchResults.customers.map((c) => (
                            <button
                              key={`c-${c.id}`}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                navigate(`/customers?id=${c.id}`);
                              }}
                              className="w-full flex items-center justify-between px-2 py-1.5 rounded-md hover:bg-[var(--color-surface-hover)] text-left cursor-pointer"
                            >
                              <span>{c.fullName}</span>
                              <span className="font-mono-num">{c.phone}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.sales?.length > 0 && (
                        <div>
                          <div className="px-2 py-1 font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
                            Invoices
                          </div>
                          {searchResults.sales.map((s) => (
                            <button
                              key={`s-${s.id}`}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                navigate(`/sales?search=${s.invoiceNumber}`);
                              }}
                              className="w-full flex items-center justify-between px-2 py-1.5 rounded-md hover:bg-[var(--color-surface-hover)] text-left cursor-pointer"
                            >
                              <span className="font-mono-num font-medium">{s.invoiceNumber}</span>
                              <span className="font-mono-num">{formatINR(s.totalAmount)}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className="hidden xl:flex items-center gap-1.5 text-xs font-mono-num px-2.5 py-1 rounded-lg border"
              style={{
                backgroundColor: 'var(--color-surface-subtle)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-ink-muted)',
              }}
            >
              <span>{formatDateIN(clock)}</span>
              <span>·</span>
              <span>{formatTime12(clock)}</span>
            </div>

            <LanguageToggle />

            <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              <span className="h-2 w-2 rounded-full bg-green-500" />
              Online
            </span>

            <Button size="sm" variant="secondary" onClick={toggleTheme} aria-label="Toggle Light/Dark theme">
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </Button>

            {/* Quick Actions */}
            <div className="relative">
              <Button variant="secondary" size="sm" onClick={() => setQuickOpen((o) => !o)}>
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{t('nav.newAction')}</span>
              </Button>
              {quickOpen && (
                <div
                  className="absolute right-0 mt-1.5 w-48 rounded-xl border py-1 z-50 text-sm"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                    boxShadow: 'var(--shadow-2)',
                  }}
                >
                  {hasPermission('pos.access') && (
                    <button
                      type="button"
                      onClick={() => { setQuickOpen(false); navigate('/billing'); }}
                      className="w-full px-3 py-2 text-left hover:bg-[var(--color-surface-hover)] cursor-pointer whitespace-nowrap"
                    >
                      New Offline Bill
                    </button>
                  )}
                  {hasPermission('orders.view') && (
                    <button
                      type="button"
                      onClick={() => { setQuickOpen(false); navigate('/billing?tab=online'); }}
                      className="w-full px-3 py-2 text-left hover:bg-[var(--color-surface-hover)] cursor-pointer whitespace-nowrap"
                    >
                      Online Orders
                    </button>
                  )}
                  {hasPermission('products.write') && (
                    <button
                      type="button"
                      onClick={() => { setQuickOpen(false); navigate('/inventory?new=1'); }}
                      className="w-full px-3 py-2 text-left hover:bg-[var(--color-surface-hover)] cursor-pointer whitespace-nowrap"
                    >
                      Add Product
                    </button>
                  )}
                  {hasPermission('purchases.write') && (
                    <button
                      type="button"
                      onClick={() => { setQuickOpen(false); navigate('/suppliers?newOrder=1'); }}
                      className="w-full px-3 py-2 text-left hover:bg-[var(--color-surface-hover)] cursor-pointer whitespace-nowrap"
                    >
                      Place Supplier Order
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="hidden sm:inline-flex p-2 rounded-lg border hover:bg-[var(--color-surface-hover)] cursor-pointer"
              style={{ borderColor: 'var(--color-border)', color: 'var(--color-ink-muted)' }}
              title="Keyboard shortcuts (?)"
              aria-label="Keyboard shortcuts"
            >
              <Keyboard className="h-4 w-4" />
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => { setNotifOpen((o) => !o); fetchNotifications(); }}
                className="relative p-2 rounded-lg border hover:bg-[var(--color-surface-hover)] cursor-pointer"
                style={{ borderColor: 'var(--color-border)', color: 'var(--color-ink)' }}
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full text-[10px] font-bold flex items-center justify-center text-white"
                    style={{ backgroundColor: 'var(--color-danger-solid)' }}
                  >
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  className="absolute right-0 mt-1.5 w-80 sm:w-96 rounded-xl border z-50 overflow-hidden"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                    boxShadow: 'var(--shadow-3)',
                  }}
                >
                  <div
                    className="flex items-center justify-between border-b px-3.5 py-2.5"
                    style={{ borderColor: 'var(--color-border)' }}
                  >
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Unread ({unreadCount})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleScanAlerts}
                        disabled={scanningAlerts}
                        className="text-xs inline-flex items-center gap-1 hover:underline cursor-pointer font-semibold"
                        style={{ color: 'var(--color-accent-text)' }}
                      >
                        <RefreshCw className={`h-3 w-3 ${scanningAlerts ? 'animate-spin' : ''}`} /> Scan
                      </button>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="text-xs hover:underline cursor-pointer"
                          style={{ color: 'var(--color-ink-muted)' }}
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y" style={{ borderColor: 'var(--color-border)' }}>
                    {unreadNotifications.length === 0 ? (
                      <p className="p-6 text-center text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                        All caught up. No unread messages.
                      </p>
                    ) : (
                      unreadNotifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => handleOpenNotification(n)}
                          className="px-3.5 py-2.5 text-xs flex items-start justify-between gap-2 cursor-pointer hover:opacity-90 transition-opacity"
                          style={{
                            backgroundColor: 'var(--color-accent-soft)',
                          }}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--color-ink)' }}>
                              <span
                                className="h-1.5 w-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: n.severity === 'CRITICAL' ? 'var(--color-danger)' : 'var(--color-accent)' }}
                              />
                              <span className="truncate">{n.title}</span>
                            </div>
                            <p className="mt-0.5 leading-snug" style={{ color: 'var(--color-ink-muted)' }}>
                              {n.message}
                            </p>
                            <span className="text-[10px] mt-1 block opacity-75">
                              {n.category} · {formatDateTimeIN(n.createdAt)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMarkRead(n.id);
                            }}
                            className="text-[11px] shrink-0 font-semibold hover:underline cursor-pointer"
                            style={{ color: 'var(--color-accent-text)' }}
                          >
                            Read
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="border-t px-3.5 py-2 text-center" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface-subtle)' }}>
                    <Link
                      to="/notifications"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs font-semibold hover:underline"
                      style={{ color: 'var(--color-accent-text)' }}
                    >
                      Open Notifications Inbox →
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* User Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer hover:bg-[var(--color-surface-hover)]"
                style={{ borderColor: 'var(--color-border)' }}
              >
                <span
                  className="h-5 w-5 rounded-full flex items-center justify-center text-[11px] font-bold"
                  style={{ backgroundColor: 'var(--color-active-bg)', color: 'var(--color-active-fg)' }}
                >
                  {user?.fullName?.[0] || 'U'}
                </span>
                <span className="hidden sm:inline font-medium max-w-[110px] truncate">{user?.fullName}</span>
              </button>

              {profileOpen && (
                <div
                  className="absolute right-0 mt-1.5 w-56 rounded-xl border py-1.5 z-50 text-sm"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                    boxShadow: 'var(--shadow-2)',
                  }}
                >
                  <div className="px-3 py-2 border-b" style={{ borderColor: 'var(--color-border)' }}>
                    <div className="font-semibold text-xs truncate">{user?.fullName}</div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--color-ink-muted)' }}>
                      {user?.roleDisplayName}
                    </div>
                  </div>
                  {hasPermission('customers.view') && (
                    <button
                      type="button"
                      onClick={() => { setProfileOpen(false); navigate('/customers'); }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-[var(--color-surface-hover)] cursor-pointer"
                    >
                      <Users className="h-3.5 w-3.5" /> {t('nav.customers')}
                    </button>
                  )}
                  {hasPermission('customers.view') && (
                    <button
                      type="button"
                      onClick={() => { setProfileOpen(false); navigate('/credit'); }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-[var(--color-surface-hover)] cursor-pointer"
                    >
                      <BookOpenCheck className="h-3.5 w-3.5" /> {t('nav.credit')}
                    </button>
                  )}
                  {hasPermission('reports.view') && (
                    <button
                      type="button"
                      onClick={() => { setProfileOpen(false); navigate('/analytics'); }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-[var(--color-surface-hover)] cursor-pointer"
                    >
                      <BarChart3 className="h-3.5 w-3.5" /> {t('nav.analytics')}
                    </button>
                  )}
                  {hasPermission('employees.view') && (
                    <button
                      type="button"
                      onClick={() => { setProfileOpen(false); navigate('/employees'); }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-[var(--color-surface-hover)] cursor-pointer"
                    >
                      <UserCog className="h-3.5 w-3.5" /> {t('nav.employees')}
                    </button>
                  )}
                  {hasPermission('settings.manage') && (
                    <button
                      type="button"
                      onClick={() => { setProfileOpen(false); navigate('/settings'); }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-[var(--color-surface-hover)] cursor-pointer"
                    >
                      <Settings className="h-3.5 w-3.5" /> {t('nav.settings')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { setProfileOpen(false); setPwModalOpen(true); }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-[var(--color-surface-hover)] cursor-pointer"
                  >
                    <KeyRound className="h-3.5 w-3.5" /> {t('nav.changePassword')}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setProfileOpen(false);
                      await logout();
                      navigate('/login');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-[var(--color-surface-hover)] cursor-pointer"
                    style={{ color: 'var(--color-danger)' }}
                  >
                    <LogOut className="h-3.5 w-3.5" /> {t('nav.signOut')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 w-full min-w-0">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation — 5 Core Modules */}
      <nav
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 border-t grid grid-cols-5 items-center px-1"
        style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
      >
        {hasPermission('dashboard.view') && (
          <NavLink
            to="/dashboard"
            end
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
            style={({ isActive }) => ({ color: isActive ? 'var(--color-ink)' : 'var(--color-ink-muted)' })}
          >
            <LayoutDashboard className="h-4 w-4" />
            <span className="truncate max-w-[72px]">{t('nav.dashboard')}</span>
          </NavLink>
        )}
        {hasPermission('inventory.view') && (
          <NavLink
            to="/inventory"
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
            style={({ isActive }) => ({ color: isActive ? 'var(--color-ink)' : 'var(--color-ink-muted)' })}
          >
            <Boxes className="h-4 w-4" />
            <span className="truncate max-w-[72px]">{t('nav.stockInventory')}</span>
          </NavLink>
        )}
        {hasPermission('suppliers.view') && (
          <NavLink
            to="/suppliers"
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
            style={({ isActive }) => ({ color: isActive ? 'var(--color-ink)' : 'var(--color-ink-muted)' })}
          >
            <Truck className="h-4 w-4" />
            <span className="truncate max-w-[72px]">{t('nav.supplierMgmt')}</span>
          </NavLink>
        )}
        {hasPermission('pos.access') && (
          <NavLink
            to="/billing"
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
            style={({ isActive }) => ({ color: isActive ? 'var(--color-accent-text)' : 'var(--color-ink-muted)' })}
          >
            <ReceiptText className="h-4 w-4" />
            <span className="truncate max-w-[72px]">{t('nav.billing')}</span>
          </NavLink>
        )}
        {hasPermission('dashboard.view') && (
          <NavLink
            to="/notifications"
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold relative"
            style={({ isActive }) => ({ color: isActive ? 'var(--color-ink)' : 'var(--color-ink-muted)' })}
          >
            <div className="relative">
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span
                  className="absolute -top-1.5 -right-2.5 min-w-[14px] h-[14px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums"
                  style={{ backgroundColor: 'var(--color-danger-solid)', color: '#fff' }}
                >
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </div>
            <span className="truncate max-w-[72px]">{t('nav.notifications')}</span>
          </NavLink>
        )}
      </nav>

      {/* Change Password Modal */}
      <Modal open={pwModalOpen} onClose={() => setPwModalOpen(false)} title="Change Password" size="sm">
        <form onSubmit={handlePasswordChange} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">Current Password</label>
            <input
              type="password"
              required
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))}
              className="w-full rounded-lg border px-3 py-2 text-sm"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">New Password (min 6 chars)</label>
            <input
              type="password"
              required
              minLength={6}
              value={pwForm.newPassword}
              onChange={(e) => setPwForm((f) => ({ ...f, newPassword: e.target.value }))}
              className="w-full rounded-lg border px-3 py-2 text-sm"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setPwModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={pwSaving}>Update Password</Button>
          </div>
        </form>
      </Modal>

      {/* Keyboard Shortcuts Modal */}
      <Modal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} title="Keyboard Shortcuts" size="sm">
        <div className="divide-y text-xs" style={{ borderColor: 'var(--color-border)' }}>
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="py-2.5 flex items-center justify-between gap-3">
              <span style={{ color: 'var(--color-ink-muted)' }}>{s.desc}</span>
              <kbd
                className="font-mono-num font-semibold px-2 py-1 rounded border"
                style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
              >
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
