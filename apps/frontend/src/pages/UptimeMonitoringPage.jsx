import { useEffect, useState } from 'react';
import { Radio, RefreshCw, Clock, AlertCircle, CheckCircle2, Activity } from 'lucide-react';
import api from '../services/api';

function StatusPill({ status }) {
  const map = {
    UP: { bg: '#dcfce7', color: '#166534', label: 'UP' },
    DEGRADED: { bg: '#fef3c7', color: '#92400e', label: 'DEGRADED' },
    DOWN: { bg: '#fee2e2', color: '#991b1b', label: 'DOWN' },
    UNKNOWN: { bg: '#e2e8f0', color: '#475569', label: 'NOT MONITORED' }
  };
  const style = map[status] || map.UNKNOWN;
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '3px 10px',
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 600,
        background: style.bg,
        color: style.color
      }}
    >
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: '50%',
          background: style.color
        }}
      />
      {style.label}
    </span>
  );
}

function ResponseChart({ checks }) {
  if (!checks || checks.length === 0) {
    return (
      <div style={{ padding: 24, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
        No uptime pings recorded yet. Click <strong>Check Now</strong> or enable a 5–60 min interval.
      </div>
    );
  }

  const maxMs = Math.max(...checks.map((c) => c.responseTimeMs || 100), 300);

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          gap: 4,
          height: 110,
          padding: '12px 8px 4px',
          background: '#f8fafc',
          borderRadius: 8,
          border: '1px solid #e2e8f0'
        }}
      >
        {checks.map((chk, idx) => {
          const heightPct = Math.max(10, Math.round(((chk.responseTimeMs || 50) / maxMs) * 100));
          const barColor =
            chk.status === 'DOWN' ? '#ef4444' : chk.status === 'DEGRADED' ? '#f59e0b' : '#10b981';
          return (
            <div
              key={chk._id || idx}
              title={`${new Date(chk.checkedAt).toLocaleString()} — ${chk.status} (${chk.responseTimeMs} ms)`}
              style={{
                flex: 1,
                height: `${heightPct}%`,
                background: barColor,
                borderRadius: '3px 3px 0 0',
                minWidth: 6,
                transition: 'height 0.2s ease'
              }}
            />
          );
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#64748b', marginTop: 6 }}>
        <span>Oldest ({checks.length} samples)</span>
        <span>Peak: {maxMs} ms</span>
        <span>Latest</span>
      </div>
    </div>
  );
}

export default function UptimeMonitoringPage() {
  const [overview, setOverview] = useState(null);
  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [historyData, setHistoryData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pingingId, setPingingId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadOverview(preserveSelection = true) {
    try {
      setError('');
      const { data } = await api.get('/uptime/overview');
      setOverview(data);
      const targetId =
        preserveSelection && selectedProjectId
          ? selectedProjectId
          : data.projects?.[0]?._id || null;
      setSelectedProjectId(targetId);
      if (targetId) {
        await loadProjectHistory(targetId);
      } else {
        setHistoryData(null);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load uptime monitoring data.');
    } finally {
      setLoading(false);
    }
  }

  async function loadProjectHistory(projectId) {
    try {
      const { data } = await api.get(`/uptime/projects/${projectId}?limit=25`);
      setHistoryData(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load website status history.');
    }
  }

  useEffect(() => {
    loadOverview(false);
  }, []);

  async function handleIntervalChange(projectId, intervalMinutes) {
    try {
      setNotice('');
      await api.patch(`/uptime/projects/${projectId}/interval`, { intervalMinutes: Number(intervalMinutes) });
      setNotice(
        Number(intervalMinutes) === 0
          ? 'Automatic uptime monitoring paused for this website.'
          : `Uptime monitor scheduled every ${intervalMinutes} minutes.`
      );
      await loadOverview(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update monitoring interval.');
    }
  }

  async function handlePingNow(projectId) {
    try {
      setPingingId(projectId);
      setNotice('');
      setError('');
      const { data } = await api.post(`/uptime/projects/${projectId}/ping`);
      setNotice(`Ping completed: ${data.check.status} (${data.check.responseTimeMs} ms)`);
      await loadOverview(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Uptime check failed.');
    } finally {
      setPingingId(null);
    }
  }

  if (loading) {
    return <div className="page-container"><p>Loading Uptime Monitoring...</p></div>;
  }

  const summary = overview?.summary || { totalMonitored: 0, upCount: 0, degradedCount: 0, downCount: 0 };
  const projects = overview?.projects || [];

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1>Uptime & Availability Monitoring</h1>
          <p style={{ color: '#64748b', marginTop: 4 }}>
            Continuous 5–60 minute HTTP availability checks, response latency trends, and incident history
          </p>
        </div>
        <button className="btn btn-secondary" onClick={() => loadOverview(true)}>
          <RefreshCw size={15} /> Refresh Status
        </button>
      </div>

      {error && (
        <div className="alert-banner error" style={{ marginBottom: 16 }}>
          <AlertCircle size={16} /> <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="alert-banner success" style={{ marginBottom: 16, background: '#ecfdf5', color: '#065f46', padding: '10px 14px', borderRadius: 8, border: '1px solid #a7f3d0', display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle2 size={16} /> <span>{notice}</span>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="stats-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 16, marginBottom: 24 }}>
        <div className="card" style={{ padding: 18 }}>
          <div style={{ fontSize: 13, color: '#64748b' }}>Active Monitors</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: '#0f172a', marginTop: 4 }}>{summary.totalMonitored}</div>
          <div style={{ fontSize: 12, color: '#0284c7' }}>Scheduled 5–60m checks</div>
        </div>
        <div className="card" style={{ padding: 18 }}>
          <div style={{ fontSize: 13, color: '#64748b' }}>Websites UP</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: '#16a34a', marginTop: 4 }}>{summary.upCount}</div>
          <div style={{ fontSize: 12, color: '#16a34a' }}>Healthy &lt; 2500ms</div>
        </div>
        <div className="card" style={{ padding: 18 }}>
          <div style={{ fontSize: 13, color: '#64748b' }}>Degraded Latency</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: '#d97706', marginTop: 4 }}>{summary.degradedCount}</div>
          <div style={{ fontSize: 12, color: '#d97706' }}>Slow response warning</div>
        </div>
        <div className="card" style={{ padding: 18 }}>
          <div style={{ fontSize: 13, color: '#64748b' }}>Websites DOWN</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: '#dc2626', marginTop: 4 }}>{summary.downCount}</div>
          <div style={{ fontSize: 12, color: '#dc2626' }}>Unreachable / 5xx</div>
        </div>
      </div>

      {/* Monitored Websites Table */}
      <div className="card" style={{ padding: 20, marginBottom: 24 }}>
        <h2 style={{ fontSize: 17, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Radio size={18} color="#0284c7" /> Website Uptime Monitors
        </h2>
        {projects.length === 0 ? (
          <p style={{ color: '#64748b' }}>No websites registered yet. Add a website in the Websites tab first.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0', fontSize: 12, color: '#64748b' }}>
                  <th style={{ padding: '10px 8px' }}>Website</th>
                  <th style={{ padding: '10px 8px' }}>Current Status</th>
                  <th style={{ padding: '10px 8px' }}>24h / 7d / 30d Uptime</th>
                  <th style={{ padding: '10px 8px' }}>Last Latency</th>
                  <th style={{ padding: '10px 8px' }}>Check Interval</th>
                  <th style={{ padding: '10px 8px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((p) => {
                  const d = p.uptimeStats?.daily?.uptimePercent;
                  const w = p.uptimeStats?.weekly?.uptimePercent;
                  const m = p.uptimeStats?.monthly?.uptimePercent;
                  const isSelected = p._id === selectedProjectId;
                  return (
                    <tr
                      key={p._id}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        background: isSelected ? '#f0f9ff' : 'transparent'
                      }}
                    >
                      <td style={{ padding: '12px 8px' }}>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>{p.name}</div>
                        <div style={{ fontSize: 12, color: '#64748b' }}>{p.url}</div>
                      </td>
                      <td style={{ padding: '12px 8px' }}>
                        <StatusPill status={p.uptimeStatus} />
                      </td>
                      <td style={{ padding: '12px 8px', fontSize: 13 }}>
                        <strong>{d !== null && d !== undefined ? `${d}%` : '—'}</strong> /{' '}
                        <span>{w !== null && w !== undefined ? `${w}%` : '—'}</span> /{' '}
                        <span>{m !== null && m !== undefined ? `${m}%` : '—'}</span>
                      </td>
                      <td style={{ padding: '12px 8px', fontSize: 13 }}>
                        {p.lastResponseTimeMs !== null && p.lastResponseTimeMs !== undefined
                          ? `${p.lastResponseTimeMs} ms`
                          : '—'}
                      </td>
                      <td style={{ padding: '12px 8px' }}>
                        <select
                          value={p.uptimeIntervalMinutes || 0}
                          onChange={(e) => handleIntervalChange(p._id, e.target.value)}
                          style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 }}
                        >
                          <option value={0}>Off</option>
                          <option value={5}>Every 5 min</option>
                          <option value={15}>Every 15 min</option>
                          <option value={30}>Every 30 min</option>
                          <option value={60}>Every 60 min</option>
                        </select>
                      </td>
                      <td style={{ padding: '12px 8px', display: 'flex', gap: 8 }}>
                        <button
                          className="btn btn-primary btn-sm"
                          disabled={pingingId === p._id}
                          onClick={() => handlePingNow(p._id)}
                        >
                          {pingingId === p._id ? 'Checking...' : 'Check Now'}
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setSelectedProjectId(p._id);
                            loadProjectHistory(p._id);
                          }}
                        >
                          History
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detailed Status History & Response Chart */}
      {historyData && (
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h2 style={{ fontSize: 17, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Activity size={18} color="#10b981" /> Status History: {historyData.project.name}
              </h2>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                Avg 24h Latency: {historyData.stats?.daily?.avgResponseMs ?? '—'} ms | Total Recorded Checks: {historyData.pagination?.total || 0}
              </div>
            </div>
            <StatusPill status={historyData.project.uptimeStatus} />
          </div>

          <ResponseChart checks={[...(historyData.checks || [])].reverse()} />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20, marginTop: 22 }}>
            <div>
              <h3 style={{ fontSize: 14, marginBottom: 10, color: '#0f172a' }}>Recent Uptime Pings</h3>
              {historyData.checks.length === 0 ? (
                <p style={{ fontSize: 13, color: '#64748b' }}>No checks recorded yet.</p>
              ) : (
                <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0', color: '#64748b' }}>
                      <th style={{ padding: 6 }}>Time</th>
                      <th style={{ padding: 6 }}>Status</th>
                      <th style={{ padding: 6 }}>HTTP</th>
                      <th style={{ padding: 6 }}>Latency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyData.checks.slice(0, 12).map((c) => (
                      <tr key={c._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: 6 }}>{new Date(c.checkedAt).toLocaleTimeString()}</td>
                        <td style={{ padding: 6 }}><StatusPill status={c.status} /></td>
                        <td style={{ padding: 6 }}>{c.statusCode || 'ERR'}</td>
                        <td style={{ padding: 6 }}>{c.responseTimeMs} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div>
              <h3 style={{ fontSize: 14, marginBottom: 10, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Clock size={15} /> Downtime & Degraded Incident Log
              </h3>
              {historyData.incidents.length === 0 ? (
                <div style={{ padding: 14, background: '#f8fafc', borderRadius: 8, fontSize: 13, color: '#475569' }}>
                  Zero downtime or latency incidents recorded for this website.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {historyData.incidents.map((inc) => (
                    <div key={inc._id} style={{ padding: 10, borderRadius: 8, border: '1px solid #e2e8f0', background: inc.status === 'Open' ? '#fef2f2' : '#f8fafc', fontSize: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                        <span>{inc.incidentType} — {inc.status}</span>
                        <span>{inc.durationSeconds ? `${inc.durationSeconds}s` : 'Ongoing'}</span>
                      </div>
                      <div style={{ color: '#475569', marginTop: 3 }}>{inc.reason}</div>
                      <div style={{ color: '#64748b', marginTop: 2 }}>Started: {new Date(inc.startedAt).toLocaleString()}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
