import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  Droplets,
  FileBarChart,
  GitBranch,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PanelLeftClose,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/zones', label: 'Distribution Zones', icon: MapPin },
  { to: '/pipelines', label: 'Pipeline Monitoring', icon: GitBranch },
  { to: '/sensors', label: 'Sensor & Detection', icon: Activity },
  { to: '/predictions', label: 'ML Predictions', icon: BrainCircuit },
  { to: '/alerts', label: 'Leakage Alerts', icon: AlertTriangle },
  { to: '/reports', label: 'Analytics & Reports', icon: FileBarChart },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 1024 && window.innerWidth > 768 : false
  );
  const [health, setHealth] = useState({ db: 'checking', ml: 'checking' });

  useEffect(() => {
    let active = true;
    const fetchHealth = () => {
      api
        .get('/health')
        .then((res) => {
          if (!active) return;
          setHealth({
            db: res.data?.database?.state === 'connected' ? 'online' : 'offline',
            ml: res.data?.mlService === 'ok' ? 'online' : 'offline',
          });
        })
        .catch(() => {
          if (active) setHealth({ db: 'offline', ml: 'offline' });
        });
    };
    fetchHealth();
    const timer = setInterval(fetchHealth, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  const handleDesktopToggle = () => {
    if (window.innerWidth <= 768) {
      setMobileOpen((prev) => !prev);
    } else {
      setCollapsed((prev) => !prev);
    }
  };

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
              <div>AquaGuard ML</div>
              <div className="brand-sub">Industrial IoT</div>
            </div>
          </div>

          <button
            type="button"
            className="sidebar-toggle-btn"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            aria-controls="app-sidebar"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={handleDesktopToggle}
          >
            {collapsed && !mobileOpen ? <Menu size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>

        <nav className="nav-links" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              title={collapsed ? label : undefined}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              <Icon size={18} className="nav-link-icon" />
              <span className="nav-link-label">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="system-health-box" title={collapsed ? `DB: ${health.db} | ML: ${health.ml}` : undefined}>
          <div className="health-row">
            <span className="health-label">MongoDB Local</span>
            <span className="health-status">
              <span className={`live-dot${health.db === 'offline' ? ' offline' : ''}`} />
              <span className="health-text">{health.db}</span>
            </span>
          </div>
          <div className="health-row">
            <span className="health-label">ML Engine (:8000)</span>
            <span className="health-status">
              <span className={`live-dot${health.ml === 'offline' ? ' offline' : ''}`} />
              <span className="health-text">{health.ml}</span>
            </span>
          </div>
        </div>

        <div className="sidebar-user">
          <div className="sidebar-user-info">
            <div className="user-meta-name">{user?.name}</div>
            <div className="user-meta-role">
              {user?.role} &middot; {user?.department || 'Water Operations'}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm btn-full sidebar-signout-btn"
            aria-label="Sign Out"
            title={collapsed ? 'Sign Out' : undefined}
            onClick={logout}
          >
            <LogOut size={15} />
            <span className="signout-label">Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="main-wrapper">
        <header className="mobile-topbar">
          <button
            type="button"
            className="sidebar-toggle-btn"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            aria-controls="app-sidebar"
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            <Menu size={20} />
          </button>
          <div className="brand">
            <div className="brand-icon">
              <Droplets size={18} />
            </div>
            <span>AquaGuard ML</span>
          </div>
        </header>

        <main className="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
