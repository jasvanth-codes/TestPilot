import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldCheck, CheckCircle2, ArrowRight, Loader2, MailCheck, KeyRound } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import api from '../services/api';

export default function AuthPage() {
  const { login, register, demoLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const tokenFromUrl = searchParams.get('token') || '';
  const initialMode =
    location.pathname === '/reset-password'
      ? 'reset'
      : location.pathname === '/verify-email'
      ? 'verify'
      : 'login';

  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [previewLink, setPreviewLink] = useState('');

  useEffect(() => {
    if (location.pathname === '/verify-email' && tokenFromUrl) {
      setMode('verify');
      setLoading(true);
      setError('');
      api
        .get(`/auth/verify-email?token=${encodeURIComponent(tokenFromUrl)}`)
        .then((res) => {
          setInfo(res.data?.message || 'Email verified successfully! You can now sign in.');
        })
        .catch((err) => {
          setError(err.response?.data?.message || 'Verification link is invalid or expired.');
        })
        .finally(() => setLoading(false));
    } else if (location.pathname === '/reset-password') {
      setMode('reset');
    }
  }, [location.pathname, tokenFromUrl]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setInfo('');
    setPreviewLink('');
    if (location.pathname !== '/login') {
      navigate('/login');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setPreviewLink('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        navigate('/dashboard');
      } else if (mode === 'register') {
        await register(name, email, password);
        navigate('/dashboard');
      } else if (mode === 'forgot') {
        const res = await api.post('/auth/forgot-password', { email });
        setInfo(res.data?.message || 'Check your inbox for a password reset link.');
        if (res.data?.previewResetUrl) {
          setPreviewLink(res.data.previewResetUrl);
        }
      } else if (mode === 'reset') {
        const res = await api.post('/auth/reset-password', { token: tokenFromUrl, password });
        setInfo(res.data?.message || 'Password updated! Please sign in.');
        setPassword('');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to process request.');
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
            Run headless Chromium checks after deployments, monitor uptime continuously, catch visual regressions, and export client-ready PDF reports.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13.5, color: 'var(--text-primary)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <CheckCircle2 size={17} color="#0E9F6E" />
              <span>24 automated checks for links, images, SEO, CWV &amp; security headers</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <CheckCircle2 size={17} color="#0E9F6E" />
              <span>Continuous uptime alerting &amp; pixel-accurate visual regression</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <CheckCircle2 size={17} color="#0E9F6E" />
              <span>Exportable PDF maintenance reports with embedded screenshots</span>
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          TestPilot Cloud SaaS &bull; Node.js + MongoDB + Python Playwright
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <h2 style={{ fontSize: 19, fontWeight: 700, letterSpacing: '-0.02em', marginBottom: 4 }}>
            {mode === 'login' && 'Sign in to TestPilot'}
            {mode === 'register' && 'Create your account'}
            {mode === 'forgot' && 'Reset your password'}
            {mode === 'reset' && 'Choose a new password'}
            {mode === 'verify' && 'Email Verification'}
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginBottom: 20 }}>
            {mode === 'login' && 'Monitor client websites and manage QA reports.'}
            {mode === 'register' && 'Create a workspace to monitor websites and generate QA reports.'}
            {mode === 'forgot' && 'Enter your account email and we will send a password reset link.'}
            {mode === 'reset' && 'Enter a new password (minimum 6 characters) for your account.'}
            {mode === 'verify' && 'Confirming your email address with TestPilot...'}
          </p>

          {error && <div className="alert-banner alert-error">{error}</div>}
          {info && (
            <div
              style={{
                background: '#ECFDF5',
                border: '1px solid #A7F3D0',
                color: '#065F46',
                padding: '10px 12px',
                borderRadius: 8,
                fontSize: 12.5,
                marginBottom: 14
              }}
            >
              <div>{info}</div>
              {previewLink && (
                <div style={{ marginTop: 8 }}>
                  <strong>Local SMTP Preview Link:</strong>{' '}
                  <a href={previewLink} style={{ color: '#0284C7', textDecoration: 'underline' }}>
                    Open Reset Page
                  </a>
                </div>
              )}
            </div>
          )}

          {(mode === 'login' || mode === 'register') && (
            <>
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
            </>
          )}

          {mode !== 'verify' && (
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

              {(mode === 'login' || mode === 'register' || mode === 'forgot') && (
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
              )}

              {(mode === 'login' || mode === 'register' || mode === 'reset') && (
                <div className="form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label className="form-label">{mode === 'reset' ? 'New Password' : 'Password'}</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--blue-primary)',
                          cursor: 'pointer',
                          fontSize: 12,
                          fontWeight: 500,
                          marginBottom: 6
                        }}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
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
              )}

              <button className="btn btn-primary" style={{ width: '100%', marginTop: 4 }} disabled={loading}>
                {loading && <Loader2 size={14} className="spin" />}
                {mode === 'login' && 'Sign In'}
                {mode === 'register' && 'Create Account'}
                {mode === 'forgot' && (
                  <>
                    <MailCheck size={14} /> Send Reset Link
                  </>
                )}
                {mode === 'reset' && (
                  <>
                    <KeyRound size={14} /> Update Password
                  </>
                )}
              </button>
            </form>
          )}

          <div style={{ marginTop: 16, textAlign: 'center', fontSize: 12.5, color: 'var(--text-secondary)' }}>
            {mode === 'login' && (
              <>
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  style={{ background: 'none', border: 'none', color: 'var(--blue-primary)', cursor: 'pointer', fontWeight: 600 }}
                >
                  Register
                </button>
              </>
            )}
            {(mode === 'register' || mode === 'forgot' || mode === 'reset' || mode === 'verify') && (
              <>
                Back to{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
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
