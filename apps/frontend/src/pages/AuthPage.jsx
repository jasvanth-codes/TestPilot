import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, CheckCircle2, ArrowRight, Loader2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function AuthPage() {
  const { login, register, demoLogin } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password);
      }
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to connect to authentication service.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setError('');
    setLoading(true);
    try {
      await demoLogin();
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not start demo session.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrapper">
      <section className="auth-hero">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginBottom: 42 }}>
            <div className="brand-logo">
              <ShieldCheck size={19} />
            </div>
            <div>
              <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: '-0.02em' }}>TestPilot</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Find Bugs Before Your Users Do.</div>
            </div>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: '#E6F7F1',
              color: '#067A53',
              border: '1px solid #A7E3CE',
              borderRadius: 999,
              padding: '4px 12px',
              fontSize: 12,
              fontWeight: 600,
              marginBottom: 18
            }}
          >
            <span className="status-dot" /> Automated Release Verification
          </div>

          <h1 style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.2, letterSpacing: '-0.03em', marginBottom: 14, maxWidth: 480 }}>
            Know your client&apos;s website still works after every update, and show them the proof.
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14.5, maxWidth: 460, marginBottom: 28 }}>
            Run headless Chromium checks after deployments, compare before-and-after test runs, capture desktop and mobile viewports, and export client-ready PDF reports.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13.5, color: 'var(--text-primary)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <CheckCircle2 size={17} color="#0E9F6E" />
              <span>14 automated checks for links, images, console errors &amp; mobile layout</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <CheckCircle2 size={17} color="#0E9F6E" />
              <span>Update Guard diffs new regressions against previous baselines</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <CheckCircle2 size={17} color="#0E9F6E" />
              <span>Exportable PDF maintenance reports with embedded screenshots</span>
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          Local Development Instance &bull; Node.js + MongoDB + Python Playwright
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <h2 style={{ fontSize: 19, fontWeight: 700, letterSpacing: '-0.02em', marginBottom: 4 }}>
            {mode === 'login' ? 'Sign in to TestPilot' : 'Create your account'}
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 20 }}>
            {mode === 'login'
              ? 'Monitor client websites and manage QA reports.'
              : 'Set up a local workspace for your web projects.'}
          </p>

          {error && <div className="alert-banner alert-error">{error}</div>}

          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: '100%', marginBottom: 16 }}
            onClick={handleDemo}
            disabled={loading}
          >
            Continue with Demo Account
            <ArrowRight size={14} />
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>OR</span>
            <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
          </div>

          <form onSubmit={handleSubmit}>
            {mode === 'register' && (
              <div className="form-group">
                <label className="form-label">Name or Agency</label>
                <input
                  className="form-input"
                  type="text"
                  required
                  placeholder="Acme Web Studio"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input
                className="form-input"
                type="email"
                required
                placeholder="you@agency.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <input
                className="form-input"
                type="password"
                required
                minLength={6}
                placeholder="Minimum 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button className="btn btn-primary" style={{ width: '100%', marginTop: 4 }} disabled={loading}>
              {loading && <Loader2 size={14} className="spin" />}
              {mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <div style={{ marginTop: 16, textAlign: 'center', fontSize: 12.5, color: 'var(--text-secondary)' }}>
            {mode === 'login' ? (
              <>
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => { setMode('register'); setError(''); }}
                  style={{ background: 'none', border: 'none', color: 'var(--blue-primary)', cursor: 'pointer', fontWeight: 600 }}
                >
                  Register
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => { setMode('login'); setError(''); }}
                  style={{ background: 'none', border: 'none', color: 'var(--blue-primary)', cursor: 'pointer', fontWeight: 600 }}
                >
                  Sign In
                </button>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
