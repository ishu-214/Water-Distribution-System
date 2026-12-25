import { Suspense, lazy } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ZonesPage = lazy(() => import('./pages/ZonesPage'));
const PipelinesPage = lazy(() => import('./pages/PipelinesPage'));
const SensorHealthPage = lazy(() => import('./pages/SensorHealthPage'));
const SensorReadingsPage = lazy(() => import('./pages/SensorReadingsPage'));
const PredictionsPage = lazy(() => import('./pages/PredictionsPage'));
const AlertsPage = lazy(() => import('./pages/AlertsPage'));
const IncidentsPage = lazy(() => import('./pages/IncidentsPage'));
const ComplaintsPage = lazy(() => import('./pages/ComplaintsPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const AdminUsersPage = lazy(() => import('./pages/AdminUsersPage'));
const AuditLogsPage = lazy(() => import('./pages/AuditLogsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

function PageLoader() {
  return (
    <div className="card empty-state" role="status" aria-live="polite" style={{ margin: '2rem auto', maxWidth: 420 }}>
      <div>Loading module...</div>
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}

function AccessDenied({ role }) {
  return (
    <div className="card empty-state" role="alert" style={{ maxWidth: 520, margin: '2rem auto' }}>
      <ShieldAlert size={36} color="var(--danger)" />
      <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text)' }}>Access Denied (403)</h2>
      <p className="cell-muted" style={{ textAlign: 'center' }}>
        Your current account role (<strong style={{ color: 'var(--cyan)', textTransform: 'capitalize' }}>{role}</strong>) does not have permission to access this module.
      </p>
      <Link to="/" className="btn btn-primary btn-sm">
        Return to Dashboard
      </Link>
    </div>
  );
}

function RoleRoute({ roles, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <AccessDenied role={user.role} />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="zones" element={<RoleRoute roles={['admin', 'operator', 'engineer', 'viewer']}><ZonesPage /></RoleRoute>} />
              <Route path="pipelines" element={<RoleRoute roles={['admin', 'operator', 'engineer', 'viewer']}><PipelinesPage /></RoleRoute>} />
              <Route path="sensor-health" element={<RoleRoute roles={['admin', 'operator', 'engineer', 'technician']}><SensorHealthPage /></RoleRoute>} />
              <Route path="sensors" element={<RoleRoute roles={['admin', 'operator', 'engineer', 'viewer']}><SensorReadingsPage /></RoleRoute>} />
              <Route path="predictions" element={<RoleRoute roles={['admin', 'operator', 'engineer', 'viewer']}><PredictionsPage /></RoleRoute>} />
              <Route path="alerts" element={<RoleRoute roles={['admin', 'operator', 'engineer', 'viewer']}><AlertsPage /></RoleRoute>} />
              <Route path="incidents" element={<RoleRoute roles={['admin', 'operator', 'engineer', 'technician']}><IncidentsPage /></RoleRoute>} />
              <Route path="complaints" element={<RoleRoute roles={['admin', 'operator', 'engineer', 'citizen']}><ComplaintsPage /></RoleRoute>} />
              <Route path="reports" element={<RoleRoute roles={['admin', 'operator', 'engineer', 'viewer']}><ReportsPage /></RoleRoute>} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="users" element={<RoleRoute roles={['admin']}><AdminUsersPage /></RoleRoute>} />
              <Route path="audit-logs" element={<RoleRoute roles={['admin']}><AuditLogsPage /></RoleRoute>} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
