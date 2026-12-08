import { useEffect, useState } from 'react';
import { BarChart3, Download, ShieldCheck, TrendingUp, AlertTriangle, CheckCircle2 } from 'lucide-react';
import api from '../services/api';

function TrendBars({ data, valueKey, color, suffix = '', maxOverride = null }) {
  const valid = (data || []).slice(-14);
  if (valid.length === 0) {
    return <div style={{ color: '#64748b', fontSize: 13, padding: 16 }}>No trend data in this period.</div>;
  }

  const numericVals = valid.map((d) => (typeof d[valueKey] === 'number' ? d[valueKey] : 0));
  const maxVal = maxOverride || Math.max(...numericVals, 10);

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          gap: 6,
          height: 115,
          padding: '12px 10px 4px',
          background: '#f8fafc',
          borderRadius: 8,
          border: '1px solid #e2e8f0'
        }}
      >
        {valid.map((item) => {
          const val = item[valueKey];
          const hasData = typeof val === 'number';
          const pct = hasData ? Math.max(10, Math.min(100, Math.round((val / maxVal) * 100))) : 6;
          return (
            <div
              key={item.date}
              title={`${item.date}: ${hasData ? `${val}${suffix}` : 'No data'}`}
              style={{
                flex: 1,
                height: `${pct}%`,
                background: hasData ? color : '#cbd5e1',
                borderRadius: '4px 4px 0 0',
                minWidth: 8,
                transition: 'height 0.2s ease'
              }}
            />
          );
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#64748b', marginTop: 6 }}>
        <span>{valid[0]?.date}</span>
        <span>Last {valid.length} days shown</span>
        <span>{valid[valid.length - 1]?.date}</span>
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [range, setRange] = useState('30d');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadAnalytics(nextRange = range, nextProjectId = selectedProjectId) {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({ range: nextRange });
      if (nextProjectId) params.set('projectId', nextProjectId);

      const [projRes, analyticsRes] = await Promise.all([
        api.get('/projects'),
        api.get(`/analytics/overview?${params.toString()}`)
      ]);
      setProjects(projRes.data.projects || []);
      setReport(analyticsRes.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load health analytics.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAnalytics(range, selectedProjectId);
  }, [range, selectedProjectId]);

  async function handleExport(format) {
    try {
      const params = new URLSearchParams({ format, range });
      if (selectedProjectId) params.set('projectId', selectedProjectId);
      const response = await api.get(`/analytics/export?${params.toString()}`, {
        responseType: 'blob'
      });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', `TestPilot-Analytics-${range}.${format}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      setError('Failed to download analytics report.');
    }
  }

  if (loading && !report) {
    return <div className="page-container"><p>Loading Website Health Analytics...</p></div>;
  }

  const kpis = report?.kpis || {};
  const hs = report?.healthScore || { overallScore: 0, components: [], formulaDescription: '' };
  const scoreColor = hs.overallScore >= 85 ? '#16a34a' : hs.overallScore >= 65 ? '#d97706' : '#dc2626';

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1>Website Health Analytics</h1>
          <p style={{ color: '#64748b', marginTop: 4 }}>
            Historical quality trends, uptime reliability, response latency, and transparent health scoring
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            style={{ padding: '7px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 }}
          >
            <option value="">All Websites ({projects.length})</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>{p.name}</option>
            ))}
          </select>

          {['7d', '30d', '90d'].map((r) => (
            <button
              key={r}
              className={`btn btn-sm ${range === r ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setRange(r)}
            >
              {r === '7d' ? '7 Days' : r === '30d' ? '30 Days' : '90 Days'}
            </button>
          ))}

          <button className="btn btn-secondary btn-sm" onClick={() => handleExport('csv')}>
            <Download size={14} /> CSV
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => handleExport('json')}>
            <Download size={14} /> JSON
          </button>
        </div>
      </div>

      {error && (
        <div className="alert-banner error" style={{ marginBottom: 16 }}>
          <span>{error}</span>
        </div>
      )}

      {/* Top Health Score + KPI Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, marginBottom: 24 }}>
        <div className="card" style={{ padding: 20, borderTop: `4px solid ${scoreColor}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#475569' }}>Website Health Score</span>
            <ShieldCheck size={18} color={scoreColor} />
          </div>
          <div style={{ fontSize: 38, fontWeight: 800, color: scoreColor, margin: '6px 0' }}>
            {hs.overallScore} <span style={{ fontSize: 16, fontWeight: 500, color: '#64748b' }}>/ 100</span>
          </div>
          <div style={{ fontSize: 11, color: '#64748b', lineHeight: 1.4 }}>{hs.formulaDescription}</div>
        </div>

        <div className="card" style={{ padding: 20 }}>
          <div style={{ fontSize: 13, color: '#64748b' }}>Check Pass Rate ({range})</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: '#0284c7', marginTop: 6 }}>
            {kpis.checkPassRate !== null && kpis.checkPassRate !== undefined ? `${kpis.checkPassRate}%` : '—'}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>{kpis.totalRuns || 0} inspection run(s) executed</div>
        </div>

        <div className="card" style={{ padding: 20 }}>
          <div style={{ fontSize: 13, color: '#64748b' }}>Average Uptime & Latency</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: '#16a34a', marginTop: 6 }}>
            {kpis.uptimePercent !== null && kpis.uptimePercent !== undefined ? `${kpis.uptimePercent}%` : '—'}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
            Avg Latency: {kpis.avgLatencyMs !== null && kpis.avgLatencyMs !== undefined ? `${kpis.avgLatencyMs} ms` : '—'}
          </div>
        </div>

        <div className="card" style={{ padding: 20 }}>
          <div style={{ fontSize: 13, color: '#64748b' }}>Issues: Open vs. Resolved</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: '#0f172a', marginTop: 6 }}>
            <span style={{ color: '#dc2626' }}>{kpis.openIssues || 0}</span> /{' '}
            <span style={{ color: '#16a34a' }}>{kpis.resolvedIssues || 0}</span>
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
            Resolution Rate: {kpis.issueResolutionRate !== null && kpis.issueResolutionRate !== undefined ? `${kpis.issueResolutionRate}%` : '100%'}
          </div>
        </div>
      </div>

      {/* Transparent Score Breakdown */}
      <div className="card" style={{ padding: 20, marginBottom: 24 }}>
        <h2 style={{ fontSize: 16, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <BarChart3 size={18} color="#0284c7" /> Transparent Health Score Breakdown
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
          {(hs.components || []).map((comp) => (
            <div key={comp.label} style={{ padding: 12, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, color: '#334155' }}>
                <span>{comp.label}</span>
                <span>{comp.weightPercent}% wt</span>
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#0f172a', margin: '4px 0' }}>{comp.score}/100</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>{comp.rawMetric}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Trend Charts */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20, marginBottom: 24 }}>
        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ fontSize: 15, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            <TrendingUp size={16} color="#0284c7" /> Daily Inspection Check Pass Rate (%)
          </h3>
          <TrendBars data={report?.dailyTrends} valueKey="passRate" color="#0284c7" suffix="%" maxOverride={100} />
        </div>

        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ fontSize: 15, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={16} color="#10b981" /> Daily Uptime Availability (%)
          </h3>
          <TrendBars data={report?.dailyTrends} valueKey="uptimePercent" color="#10b981" suffix="%" maxOverride={100} />
        </div>

        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ fontSize: 15, marginBottom: 12 }}>Daily Average Response Latency (ms)</h3>
          <TrendBars data={report?.dailyTrends} valueKey="avgLatencyMs" color="#f59e0b" suffix=" ms" />
        </div>

        <div className="card" style={{ padding: 20 }}>
          <h3 style={{ fontSize: 15, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            <AlertTriangle size={16} color="#dc2626" /> Most Frequently Failing Checks
          </h3>
          {(!report?.topFailingChecks || report.topFailingChecks.length === 0) ? (
            <p style={{ fontSize: 13, color: '#64748b', padding: 12 }}>No failing or warning checks recorded in this period.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {report.topFailingChecks.map((item) => (
                <div key={item.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 6, background: '#fef2f2', fontSize: 13 }}>
                  <div>
                    <div style={{ fontWeight: 600, color: '#0f172a' }}>{item.name}</div>
                    <div style={{ fontSize: 11, color: '#64748b' }}>Severity: {item.severity}</div>
                  </div>
                  <span style={{ fontWeight: 700, color: '#dc2626' }}>{item.failCount}x</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Project-Wise Health Table */}
      <div className="card" style={{ padding: 20 }}>
        <h2 style={{ fontSize: 16, marginBottom: 12 }}>Project-Wise Health Summary</h2>
        {(!report?.projectBreakdown || report.projectBreakdown.length === 0) ? (
          <p style={{ color: '#64748b', fontSize: 13 }}>No projects available.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: 12 }}>
                  <th style={{ padding: '10px 8px' }}>Website</th>
                  <th style={{ padding: '10px 8px' }}>Health Score</th>
                  <th style={{ padding: '10px 8px' }}>Runs ({range})</th>
                  <th style={{ padding: '10px 8px' }}>Uptime %</th>
                  <th style={{ padding: '10px 8px' }}>Avg Latency</th>
                  <th style={{ padding: '10px 8px' }}>Open / Resolved Issues</th>
                </tr>
              </thead>
              <tbody>
                {report.projectBreakdown.map((p) => (
                  <tr key={p.projectId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 8px' }}>
                      <div style={{ fontWeight: 600 }}>{p.name}</div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>{p.url}</div>
                    </td>
                    <td style={{ padding: '10px 8px', fontWeight: 700, color: p.healthScore >= 85 ? '#16a34a' : p.healthScore >= 65 ? '#d97706' : '#dc2626' }}>
                      {p.healthScore}/100
                    </td>
                    <td style={{ padding: '10px 8px' }}>{p.totalRuns}</td>
                    <td style={{ padding: '10px 8px' }}>{p.uptimePercent !== null ? `${p.uptimePercent}%` : '—'}</td>
                    <td style={{ padding: '10px 8px' }}>{p.avgLatencyMs !== null ? `${p.avgLatencyMs} ms` : '—'}</td>
                    <td style={{ padding: '10px 8px' }}>{p.openIssues} open / {p.resolvedIssues} resolved</td>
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
