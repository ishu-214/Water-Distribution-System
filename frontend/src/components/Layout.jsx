import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bell,
  BrainCircuit,
  Droplets,
  FileBarChart,
  GitBranch,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  MapPin,
  MessageSquareWarning,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Settings,
  Trash2,
  User as UserIcon,
  Users,
  Wrench,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useDataSync } from '../hooks/useDataSync';
import ConfirmModal from './ConfirmModal';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'operator', 'engineer', 'viewer', 'technician', 'citizen'] },
  { to: '/zones', label: 'Distribution Zones', icon: MapPin, roles: ['admin', 'operator', 'engineer', 'viewer'] },
  { to: '/pipelines', label: 'Pipeline Monitoring', icon: GitBranch, roles: ['admin', 'operator', 'engineer', 'viewer'] },
  { to: '/sensor-health', label: 'Sensor Health & CSV', icon: HeartPulse, roles: ['admin', 'operator', 'engineer', 'technician'] },
  { to: '/sensors', label: 'Sensor & Detection', icon: Activity, roles: ['admin', 'operator', 'engineer', 'viewer'] },
  { to: '/predictions', label: 'ML Predictions', icon: BrainCircuit, roles: ['admin', 'operator', 'engineer', 'viewer'] },
  { to: '/alerts', label: 'Leakage Alerts', icon: AlertTriangle, roles: ['admin', 'operator', 'engineer', 'viewer'] },
  { to: '/incidents', label: 'Incidents & Repairs', icon: Wrench, roles: ['admin', 'operator', 'engineer', 'technician'] },
  { to: '/complaints', label: 'Citizen Complaints', icon: MessageSquareWarning, roles: ['admin', 'operator', 'engineer', 'citizen'] },
  { to: '/reports', label: 'Analytics & Reports', icon: FileBarChart, roles: ['admin', 'operator', 'engineer', 'viewer'] },
  { to: '/notifications', label: 'Notifications', icon: Bell, roles: ['admin', 'operator', 'engineer', 'viewer', 'technician', 'citizen'] },
  { to: '/users', label: 'Users & Roles', icon: Users, roles: ['admin'] },
  { to: '/audit-logs', label: 'Audit Logs', icon: ScrollText, roles: ['admin'] },
  { to: '/settings', label: 'Settings', icon: Settings, roles: ['admin', 'operator', 'engineer', 'viewer', 'technician', 'citizen'] },
];

const ROUTE_TITLES = {
  '/': 'LEAKVISION ML – Operations Dashboard',
  '/zones': 'LEAKVISION ML – Distribution Zones',
  '/pipelines': 'LEAKVISION ML – Pipeline Monitoring',
  '/sensor-health': 'LEAKVISION ML – Sensor Health & CSV Import',
  '/sensors': 'LEAKVISION ML – Sensor Readings',
  '/predictions': 'LEAKVISION ML – ML Predictions',
  '/alerts': 'LEAKVISION ML – Leakage Alerts',
  '/incidents': 'LEAKVISION ML – Incidents & Maintenance',
  '/complaints': 'LEAKVISION ML – Citizen Complaints Portal',
  '/reports': 'LEAKVISION ML – Analytics & Reports',
  '/notifications': 'LEAKVISION ML – Notification Center',
  '/users': 'LEAKVISION ML – User & Role Management',
  '/audit-logs': 'LEAKVISION ML – System Audit Logs',
  '/settings': 'LEAKVISION ML – Account Settings',
};

const APP_SUBTITLE =
  'INTELLIGENT WATER DISTRIBUTION AND LEAKAGE DETECTION SYSTEM USING MACHINE LEARNING';

export default function Layout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 768 : false
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearingDemo, setClearingDemo] = useState(false);
  const [clearError, setClearError] = useState('');
  const [globalSuccess, setGlobalSuccess] = useState('');
  const [globalError, setGlobalError] = useState('');
  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 1024 && window.innerWidth > 768 : false
  );

  const fetchUnread = useCallback(() => {
    api
      .get('/notifications')
      .then((res) => {
        setUnreadCount(res.data?.unreadCount ?? 0);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let meta = document.querySelector('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', 'noindex, nofollow');
  }, []);

  useEffect(() => {
    fetchUnread();
  }, [fetchUnread]);

  useDataSync(fetchUnread);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth <= 768;
      setIsMobile(mobile);
      if (!mobile) setMobileOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  const handleToggleSidebar = () => {
    if (isMobile) setMobileOpen((prev) => !prev);
    else setCollapsed((prev) => !prev);
  };

  const handleDeleteAllDemo = async () => {
    if (clearingDemo) return;
    setClearingDemo(true);
    setClearError('');
    setGlobalError('');
    setGlobalSuccess('');
    try {
      const { data } = await api.delete('/demo');
      const d = data.deleted || {};
      setClearModalOpen(false);
      setGlobalSuccess(
        `Demo data deleted successfully. Removed — Zones: ${d.zones ?? 0}, Pipelines: ${d.pipelines ?? 0}, Sensors: ${d.sensors ?? 0}, Readings: ${d.readings ?? 0}, Predictions: ${d.predictions ?? 0}, Alerts: ${d.alerts ?? 0}, Reports: ${d.reports ?? 0}.`
      );
      fetchUnread();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to delete demo data.';
      setClearError(msg);
      setGlobalError(msg);
    } finally {
      setClearingDemo(false);
    }
  };

  const userRole = user?.role || 'operator';
  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(userRole));
  const canClearDemo = ['admin', 'operator', 'engineer'].includes(userRole);
  const isSidebarOpen = isMobile ? mobileOpen : !collapsed;
  const pageTitle = ROUTE_TITLES[pathname] || 'LEAKVISION ML – Operations Console';

  return (
    <div className={`app-shell${collapsed ? ' sidebar-collapsed' : ''}`}>
      <div
        className={`sidebar-backdrop${mobileOpen ? ' open' : ''}`}
        aria-hidden="true"
        onClick={() => setMobileOpen(false)}
      />

      <aside
        id="app-sidebar"
        className={`sidebar${mobileOpen ? ' open' : ''}${collapsed ? ' collapsed' : ''}`}
        aria-label="Sidebar navigation"
      >
        <div className="sidebar-header">
          <div className="brand">
            <div className="brand-icon">
              <Droplets size={20} />
            </div>
            <div className="brand-text">
              <div>LEAKVISION ML</div>
              <div className="brand-sub">Water Leakage AI</div>
            </div>
          </div>
        </div>

        <nav className="nav-links" aria-label="Main navigation">
          {visibleNav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              title={collapsed && !isMobile ? label : undefined}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              <Icon size={18} className="nav-link-icon" />
              <span className="nav-link-label">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-user">
          <div className="sidebar-user-info">
            <div className="user-meta-name">{user?.name}</div>
            <div className="user-meta-role">{userRole} &middot; {user?.email || 'Water Operations'}</div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm btn-full sidebar-signout-btn"
            aria-label="Sign Out"
            title={collapsed && !isMobile ? 'Sign Out' : undefined}
            onClick={logout}
          >
            <LogOut size={15} />
            <span className="signout-label">Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="main-wrapper">
        <header className="global-header">
          <div className="global-header-left">
            <button
              type="button"
              className="sidebar-toggle-btn"
              aria-label={isSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
              aria-expanded={isSidebarOpen}
              aria-controls="app-sidebar"
              title={isSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
              onClick={handleToggleSidebar}
            >
              {isSidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
            </button>
            <div className="global-header-titles">
              <h1 className="global-header-title">{pageTitle}</h1>
              <p className="global-header-subtitle">{APP_SUBTITLE}</p>
            </div>
          </div>

          <div className="global-header-right">
            <div className="badge badge-info monitoring-badge">
              <span className="live-dot" /> Monitoring Active
            </div>
            {canClearDemo && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={clearingDemo}
                onClick={() => {
                  setClearError('');
                  setClearModalOpen(true);
                }}
              >
                <Trash2 size={14} /> Delete All Demo Data
              </button>
            )}
            <Link to="/notifications" className="icon-pill-btn" aria-label="View notifications" title="Notifications">
              <Bell size={18} />
              {unreadCount > 0 && <span className="alert-count-dot">{unreadCount}</span>}
            </Link>
            <Link to="/settings" className="user-chip user-chip-link" title="Account Settings">
              <UserIcon size={15} color="var(--cyan)" />
              <span className="user-chip-name">{user?.name || 'Operator'}</span>
            </Link>
          </div>
        </header>

        <main className="main-content">
          <div className="main-content-inner">
            {globalError && <div className="error-banner">{globalError}</div>}
            {globalSuccess && <div className="success-banner">{globalSuccess}</div>}
            <Outlet />
          </div>
        </main>
      </div>

      <ConfirmModal
        isOpen={clearModalOpen}
        title="Delete All Demo Data?"
        subjectLabel="Scope"
        subjectName="All system-generated demo Zones, Pipelines, Sensors, Sensor Readings, ML Predictions, Leakage Alerts, and Demo Reports"
        warningText="This action will permanently delete all system-generated demo records from the application. Genuine user-created records and accounts will not be affected."
        confirmLabel="Delete All Demo Data"
        loading={clearingDemo}
        error={clearError}
        onConfirm={handleDeleteAllDemo}
        onCancel={() => {
          if (!clearingDemo) setClearModalOpen(false);
        }}
      />
    </div>
  );
}
