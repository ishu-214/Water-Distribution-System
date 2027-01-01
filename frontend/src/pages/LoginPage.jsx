import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Droplets,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  Shield,
  User as UserIcon,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const [isRegister, setIsRegister] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    let meta = document.querySelector('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', 'index, follow');
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      if (isRegister) {
        await register({
          name: form.name,
          email: form.email,
          phone: form.phone,
          password: form.password,
        });
        setSuccess('Citizen account created successfully. Redirecting...');
      } else {
        await login(form.email, form.password);
      }
      navigate('/');
    } catch (err) {
      setError(
        err.response?.data?.error ||
          err.response?.data?.details?.[0] ||
          'Authentication failed'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const quickLoginConfig = import.meta.env.DEV ? __DEV_QUICK_LOGIN__ : null;

  const handleQuickLoginSelect = (roleKey) => {
    setError('');
    setSuccess('');
    if (roleKey === 'citizen') {
      setForm((prev) => ({ ...prev, email: '', password: '' }));
      return;
    }
    const emailByRole = {
      admin: 'admin@leakvision.com',
      operator: 'operator@leakvision.com',
      technician: 'technician@leakvision.com',
    };
    setForm((prev) => ({
      ...prev,
      email: emailByRole[roleKey] || '',
      password: quickLoginConfig?.[roleKey] || '',
    }));
  };

  return (
    <div className="auth-split">
      {/* Left Brand & Infrastructure Showcase */}
      <section className="auth-showcase" aria-label="LEAKVISION ML Overview">
        <div className="brand">
          <div className="brand-icon">
            <Droplets size={22} />
          </div>
          <div>
            <div>LEAKVISION ML</div>
            <div className="brand-sub">Network Operations Platform</div>
          </div>
        </div>

        <div className="auth-showcase-content">
          <h1 className="auth-tagline">
            INTELLIGENT WATER DISTRIBUTION AND LEAKAGE DETECTION SYSTEM USING MACHINE LEARNING
          </h1>
          <p className="auth-description">
            Detect pipeline pressure anomalies, acoustic signatures, and hidden
            distribution leaks in real time using Scikit-learn machine learning
            and continuous hydraulic telemetry.
          </p>

          <svg
            className="auth-network-svg"
            viewBox="0 0 460 190"
            fill="none"
            aria-label="Animated water distribution network diagram"
          >
            {/* Grid lines */}
            <line x1="20" y1="45" x2="440" y2="45" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
            <line x1="20" y1="95" x2="440" y2="95" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
            <line x1="20" y1="145" x2="440" y2="145" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />

            {/* Static pipe conduits */}
            <path d="M40 95 L160 95 L230 45 L390 45" stroke="rgba(59,130,246,0.28)" strokeWidth="6" strokeLinecap="round" />
            <path d="M160 95 L230 145 L390 145" stroke="rgba(6,182,212,0.25)" strokeWidth="6" strokeLinecap="round" />

            {/* Animated water flow */}
            <path
              className="animated-flow-line"
              d="M40 95 L160 95 L230 45 L390 45"
              stroke="#06B6D4"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              className="animated-flow-line"
              d="M160 95 L230 145 L390 145"
              stroke="#3B82F6"
              strokeWidth="2.5"
              strokeLinecap="round"
            />

            {/* Nodes */}
            <circle cx="40" cy="95" r="8" fill="#0D1728" stroke="#06B6D4" strokeWidth="2.5" />
            <circle cx="160" cy="95" r="8" fill="#0D1728" stroke="#3B82F6" strokeWidth="2.5" />
            <circle cx="230" cy="45" r="7" fill="#0D1728" stroke="#10B981" strokeWidth="2.5" />
            <circle cx="390" cy="45" r="7" fill="#0D1728" stroke="#10B981" strokeWidth="2.5" />
            <circle cx="230" cy="145" r="7" fill="#0D1728" stroke="#F59E0B" strokeWidth="2.5" />
            <circle cx="390" cy="145" r="7" fill="#0D1728" stroke="#06B6D4" strokeWidth="2.5" />

            {/* Node labels */}
            <text x="24" y="122" fill="#94A3B8" fontSize="10" fontFamily="Inter, sans-serif">INTAKE</text>
            <text x="138" y="122" fill="#94A3B8" fontSize="10" fontFamily="Inter, sans-serif">JUNCTION A</text>
            <text x="215" y="28" fill="#94A3B8" fontSize="10" fontFamily="Inter, sans-serif">ZONE NORTH</text>
            <text x="360" y="28" fill="#10B981" fontSize="10" fontFamily="Inter, sans-serif">NORMAL</text>
            <text x="215" y="170" fill="#F59E0B" fontSize="10" fontFamily="Inter, sans-serif">SENSOR S-02</text>
            <text x="360" y="170" fill="#94A3B8" fontSize="10" fontFamily="Inter, sans-serif">ZONE SOUTH</text>
          </svg>
        </div>

        <div className="cell-muted">
          Enterprise Telemetry &middot; MongoDB Local &middot; Scikit-learn ML Engine
        </div>
      </section>

      {/* Right Authentication Form */}
      <main className="auth-form-panel">
        <div className="card auth-card">
          <div style={{ marginBottom: '1.35rem' }}>
            <h2 style={{ fontSize: '1.45rem', fontWeight: 700, marginBottom: '0.3rem' }}>
              {isRegister ? 'Create Citizen Account' : 'Welcome Back'}
            </h2>
            <p className="cell-muted">
              {isRegister
                ? 'Register as a Citizen to report water leaks and track complaints'
                : 'Sign in to access your LEAKVISION ML portal'}
            </p>
          </div>

          {error && <div className="error-banner">{error}</div>}
          {success && <div className="success-banner">{success}</div>}

          <form
            onSubmit={handleSubmit}
            autoComplete="off"
            style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
          >
            {isRegister && (
              <div className="field">
                <label htmlFor="auth-name">Full Name</label>
                <div className="input-with-icon">
                  <UserIcon size={16} className="input-icon-left" />
                  <input
                    id="auth-name"
                    type="text"
                    name="name"
                    required
                    minLength={2}
                    autoComplete="off"
                    value={form.name}
                    onChange={handleInputChange}
                    placeholder="Enter your full name"
                  />
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="auth-email">Email Address</label>
              <div className="input-with-icon">
                <Mail size={16} className="input-icon-left" />
                <input
                  id="auth-email"
                  type="email"
                  name="email"
                  required
                  autoComplete="off"
                  value={form.email}
                  onChange={handleInputChange}
                  placeholder="operator@waternet.local"
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="auth-password">Password</label>
              <div className="input-with-icon input-with-toggle">
                <Lock size={16} className="input-icon-left" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={handleInputChange}
                  placeholder="Minimum 8 characters"
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {isRegister && (
              <div className="field">
                <label htmlFor="auth-phone">Phone Number (optional)</label>
                <div className="input-with-icon">
                  <Phone size={16} className="input-icon-left" />
                  <input
                    id="auth-phone"
                    type="tel"
                    name="phone"
                    autoComplete="off"
                    value={form.phone}
                    onChange={handleInputChange}
                    placeholder="+1 555 0100"
                  />
                </div>
              </div>
            )}

            <button
              className="btn btn-primary btn-full"
              type="submit"
              disabled={loading}
              style={{ padding: '0.72rem', marginTop: '0.25rem' }}
            >
              {loading
                ? 'Authenticating...'
                : isRegister
                  ? 'Register as Citizen'
                  : 'Sign In'}
            </button>
          </form>

          {!isRegister && import.meta.env.DEV && quickLoginConfig && (
            <div style={{ marginTop: '1.15rem', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
              <div className="cell-muted" style={{ fontSize: '0.75rem', fontWeight: 600, marginBottom: '0.55rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Development Quick Login
              </div>
              <div className="grid-2-compact" style={{ gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleQuickLoginSelect('admin')}>
                  <Shield size={13} /> Administrator
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleQuickLoginSelect('operator')}>
                  <Droplets size={13} /> Network Operator
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleQuickLoginSelect('technician')}>
                  <Wrench size={13} /> Maintenance Technician
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleQuickLoginSelect('citizen')}>
                  <UserIcon size={13} /> Citizen
                </button>
              </div>
            </div>
          )}

          <div className="auth-footer-switch">
            {isRegister ? 'Already have an account? ' : 'Citizen reporting a water issue? '}
            <button
              type="button"
              className="auth-link-btn"
              onClick={() => {
                setIsRegister(!isRegister);
                setError('');
                setSuccess('');
                setForm({
                  name: '',
                  email: '',
                  phone: '',
                  password: '',
                });
              }}
            >
              {isRegister ? 'Sign In' : 'Register as Citizen'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
