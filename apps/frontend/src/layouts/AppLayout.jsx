import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Activity, Globe, Radio, BarChart3, AlertTriangle, Sparkles, Eye, Users, CreditCard, Settings, LogOut, Menu, X, ShieldCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function AppLayout() {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: Activity },
    { to: '/projects', label: 'Projects', icon: Globe },
    { to: '/uptime', label: 'Uptime Monitoring', icon: Radio },
    { to: '/issues', label: 'Issues', icon: AlertTriangle },
    { to: '/ai-analyzer', label: 'AI Bug Analyzer', icon: Sparkles },
    { to: '/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/visual-regression', label: 'Visual Regression', icon: Eye },
    { to: '/team', label: 'Team', icon: Users },
    { to: '/subscription', label: 'Subscription', icon: CreditCard },
    { to: '/settings', label: 'Settings', icon: Settings }
  ];

  return (
    <div className="app-shell">
      <div className="mobile-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="brand-logo" style={{ width: 30, height: 30 }}>
            <ShieldCheck size={17} />
          </div>
          <strong style={{ fontSize: 15 }}>TestPilot</strong>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X size={16} /> : <Menu size={16} />}
        </button>
      </div>

      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand-box">
          <div className="brand-logo">
            <ShieldCheck size={19} />
          </div>
          <div>
            <div className="brand-title">TestPilot</div>
            <div className="brand-sub">
              <span className="status-dot" /> Engine Online
            </div>
          </div>
        </div>

        <div className="nav-section-label">Monitoring</div>
        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="user-chip">
            <strong>{user?.name || 'Agency Account'}</strong>
            <span>{user?.email}</span>
          </div>
          <button className="btn btn-secondary btn-sm" style={{ width: '100%' }} onClick={logout}>
            <LogOut size={14} />
            Sign Out
          </button>
        </div>
      </aside>

      <main className="main-area">
        <Outlet />
      </main>
    </div>
  );
}
