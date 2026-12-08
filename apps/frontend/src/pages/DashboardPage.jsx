import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe, PlayCircle, CheckCircle2, XCircle, Plus, ArrowRight, Loader2 } from 'lucide-react';
import api from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [saving, setSaving] = useState(false);

  const loadDashboard = async () => {
    try {
      const res = await api.get('/dashboard');
      setData(res.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.post('/projects', { name, url });
      setName('');
      setUrl('');
      setShowAdd(false);
      await loadDashboard();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not add website.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 40, color: 'var(--text-secondary)' }}>
        <Loader2 size={18} className="spin" /> Loading dashboard...
      </div>
    );
  }

  const stats = data?.stats || { totalWebsites: 0, totalTestRuns: 0, passedChecks: 0, failedChecks: 0 };

  const kpis = [
    {
      label: 'Monitored Websites',
      value: stats.totalWebsites,
      sub: 'Active client domains',
      icon: Globe,
      bg: '#EBF2FE',
      color: '#1D63ED',
      numColor: '#0F172A'
    },
    {
      label: 'Total Test Runs',
      value: stats.totalTestRuns,
      sub: 'Completed browser scans',
      icon: PlayCircle,
      bg: '#EBF2FE',
      color: '#1D63ED',
      numColor: '#0F172A'
    },
    {
      label: 'Passed Checks',
      value: stats.passedChecks,
      sub: 'Verified assertions',
      icon: CheckCircle2,
      bg: '#E6F7F1',
      color: '#0E9F6E',
      numColor: '#067A53'
    },
    {
      label: 'Failed Checks',
      value: stats.failedChecks,
      sub: 'Open issues to review',
      icon: XCircle,
      bg: '#FEF2F2',
      color: '#DC2626',
      numColor: stats.failedChecks > 0 ? '#DC2626' : '#0F172A'
    }
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Quality Monitoring Dashboard</h1>
          <p className="page-subtitle">Real-time health overview across your monitored client websites</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowAdd(!showAdd)}>
          <Plus size={15} />
          Add Website
        </button>
      </div>

      {error && <div className="alert-banner alert-error">{error}</div>}

      {showAdd && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Register Client Website</h2>
          </div>
          <form onSubmit={handleQuickAdd} style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <input
              className="form-input"
              style={{ flex: '1 1 200px' }}
              placeholder="Project Name (e.g., Client Corporate Site)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <input
              className="form-input"
              style={{ flex: '2 1 260px' }}
              placeholder="https://example.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              required
            />
            <button className="btn btn-primary" disabled={saving}>
              {saving ? 'Validating...' : 'Save Website'}
            </button>
          </form>
        </div>
      )}

      <div className="stats-grid">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="stat-card">
              <div className="stat-label">
                <span>{item.label}</span>
                <span
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 7,
                    background: item.bg,
                    color: item.color,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <Icon size={15} />
                </span>
              </div>
              <div className="stat-value" style={{ color: item.numColor }}>
                {item.value}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                {item.sub}
              </div>
            </div>
          );
        })}
      </div>

      <div className="two-col-grid">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Website Health Overview</h2>
            <Link to="/projects" style={{ color: 'var(--blue-primary)', fontSize: 12.5, fontWeight: 600 }}>
              View All
            </Link>
          </div>

          {!data?.projects?.length ? (
            <div className="empty-state">
              <h3>No websites monitored yet</h3>
              <p>Add your first client website above to run automated Playwright inspections.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Website</th>
                    <th>Status</th>
                    <th>Summary</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {data.projects.map((proj) => (
                    <tr key={proj._id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{proj.name}</div>
                        <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{proj.url}</div>
                      </td>
                      <td><StatusBadge status={proj.latestStatus} /></td>
                      <td style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        {proj.lastTestedAt
                          ? `${proj.latestSummary?.passed || 0} pass / ${proj.latestSummary?.failed || 0} fail`
                          : 'Awaiting first scan'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <Link to={`/projects/${proj._id}`} className="btn btn-secondary btn-sm">
                          Open <ArrowRight size={13} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Recent Test Activity</h2>
          </div>

          {!data?.recentRuns?.length ? (
            <div className="empty-state">
              <h3>No test runs recorded</h3>
              <p>Open any website project and click Run Test to capture screenshots and checks.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Result</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentRuns.map((run) => (
                    <tr key={run._id}>
                      <td>
                        <Link to={`/projects/${run.projectId?._id}`} style={{ fontWeight: 600, color: 'var(--blue-primary)' }}>
                          {run.projectId?.name || 'Website'}
                        </Link>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {run.summary?.passed || 0} passed, {run.summary?.failed || 0} failed, {run.summary?.warnings || 0} warn
                        </div>
                      </td>
                      <td><StatusBadge status={run.overallStatus} /></td>
                      <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {new Date(run.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Recent Open Issues</h2>
          <Link to="/issues" style={{ color: 'var(--blue-primary)', fontSize: 12.5, fontWeight: 600 }}>
            Manage Issues
          </Link>
        </div>

        {!data?.recentIssues?.length ? (
          <div className="empty-state">
            <h3>No open issues detected</h3>
            <p>Confirmed failures and warnings from your test runs appear here automatically.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Issue</th>
                  <th>Website</th>
                  <th>Severity</th>
                  <th>Evidence</th>
                </tr>
              </thead>
              <tbody>
                {data.recentIssues.map((iss) => (
                  <tr key={iss._id}>
                    <td style={{ fontWeight: 600 }}>{iss.title}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>{iss.projectId?.name}</td>
                    <td><StatusBadge status={iss.severity} /></td>
                    <td style={{ fontSize: 12.5, color: 'var(--text-secondary)', maxWidth: 420 }}>
                      {iss.evidence}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
