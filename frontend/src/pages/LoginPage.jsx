import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Droplets,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const [isRegister, setIsRegister] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: '',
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
        await register(form);
        setSuccess('Account created successfully. Redirecting to console...');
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
              {isRegister ? 'Create Operator Account' : 'Welcome Back'}
            </h2>
            <p className="cell-muted">
              {isRegister
                ? 'Register for LEAKVISION ML network monitoring access'
                : 'Sign in to access your water distribution operations console'}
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

            <div className="field">
              <label htmlFor="auth-role">Account Type</label>
              <div className="input-with-icon">
                <UserIcon size={16} className="input-icon-left" />
                <select id="auth-role" name="role" value={form.role} onChange={handleInputChange}>
                  {!isRegister && <option value="">Auto-detect from Account</option>}
                  <option value="operator">Network Operator</option>
                  <option value="citizen">Citizen Portal</option>
                  <option value="technician">Maintenance Technician</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
            </div>

            <button
              className="btn btn-primary btn-full"
              type="submit"
              disabled={loading}
              style={{ padding: '0.72rem', marginTop: '0.25rem' }}
            >
              {loading
                ? 'Authenticating...'
                : isRegister
                  ? 'Create Account'
                  : 'Sign In'}
            </button>
          </form>

          <div className="auth-footer-switch">
            {isRegister ? 'Already have an account? ' : 'Need operator access? '}
            <button
              type="button"
              className="auth-link-btn"
              onClick={() => {
                const nextRegister = !isRegister;
                setIsRegister(nextRegister);
                setError('');
                setSuccess('');
                setForm({
                  name: '',
                  email: '',
                  password: '',
                  role: nextRegister ? 'operator' : '',
                });
              }}
            >
              {isRegister ? 'Sign In' : 'Create Account'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
