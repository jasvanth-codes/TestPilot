import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Play, Download, FileCode, ArrowLeft, Loader2, GitCompare, ExternalLink, Info, Clock
} from 'lucide-react';
import api, { getArtifactUrl } from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function ProjectDetailsPage() {
  const { id } = useParams();
  const [project, setProject] = useState(null);
  const [runs, setRuns] = useState([]);
  const [selectedRun, setSelectedRun] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [error, setError] = useState('');
  const [rawJson, setRawJson] = useState(null);

  const loadDetails = async () => {
    try {
      const { data } = await api.get(`/projects/${id}`);
      setProject(data.project);
      setRuns(data.runs || []);
      if (data.runs && data.runs.length > 0) {
        setSelectedRun(data.runs[0]);
      }
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load website details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetails();
  }, [id]);

  const handleRunTest = async () => {
    setRunning(true);
    setError('');
    try {
      const { data } = await api.post(`/projects/${id}/run`);
      setProject(data.project);
      setRuns((prev) => [data.testRun, ...prev]);
      setSelectedRun(data.testRun);
    } catch (err) {
      setError(err.response?.data?.message || 'Test execution failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleScheduleChange = async (newSchedule) => {
    setSavingSchedule(true);
    try {
      const { data } = await api.patch(`/projects/${id}/schedule`, { schedule: newSchedule });
      setProject(data.project);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update monitoring schedule.');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleViewJson = async (runId) => {
    try {
      const { data } = await api.get(`/runs/${runId}/artifacts/json`);
      setRawJson(JSON.stringify(data, null, 2));
    } catch {
      setError('Could not load raw JSON output.');
    }
  };

  if (loading) {
    return (
      <div style={{ padding: 40, color: 'var(--text-secondary)', display: 'flex', gap: 10, alignItems: 'center' }}>
        <Loader2 size={18} className="spin" /> Loading website workspace...
      </div>
    );
  }

  if (!project) {
    return <div className="alert-banner alert-error">{error || 'Project not found.'}</div>;
  }

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <Link to="/projects" style={{ color: 'var(--text-secondary)', fontSize: 13, fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ArrowLeft size={14} /> Back to Websites
        </Link>
      </div>

      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h1 className="page-title">{project.name}</h1>
            <StatusBadge status={project.latestStatus} />
          </div>
          <a
            href={project.url}
            target="_blank"
            rel="noreferrer"
            className="mono"
            style={{ color: 'var(--blue-primary)', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 4 }}
          >
            {project.url} <ExternalLink size={13} />
          </a>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#FFFFFF', border: '1px solid var(--border-strong)', borderRadius: 7, padding: '4px 10px' }}>
            <Clock size={14} color="#0E9F6E" />
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>Schedule:</span>
            <select
              value={project.schedule || 'off'}
              disabled={savingSchedule}
              onChange={(e) => handleScheduleChange(e.target.value)}
              style={{ border: 'none', background: 'transparent', fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)', outline: 'none', cursor: 'pointer' }}
            >
              <option value="off">Manual Only</option>
              <option value="hourly">Hourly</option>
              <option value="daily">Daily (08:00)</option>
            </select>
          </div>

          <button className="btn btn-primary" onClick={handleRunTest} disabled={running}>
            {running ? <Loader2 size={15} className="spin" /> : <Play size={15} />}
            {running ? 'Running Chromium Checks (10-25s)...' : 'Run Test'}
          </button>
        </div>
      </div>

      {running && (
        <div className="alert-banner alert-info">
          <Loader2 size={16} className="spin" />
          <span>
            Playwright Chromium is inspecting {project.url}, capturing desktop &amp; mobile screenshots, and generating the PDF report...
          </span>
        </div>
      )}

      {error && <div className="alert-banner alert-error">{error}</div>}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Latest Result</div>
          <div style={{ marginTop: 10 }}><StatusBadge status={selectedRun?.overallStatus || project.latestStatus} /></div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Last Tested</div>
          <div style={{ fontSize: 14, fontWeight: 600, marginTop: 10 }}>
            {selectedRun ? new Date(selectedRun.createdAt).toLocaleString() : 'Not run yet'}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Passed Checks</div>
          <div className="stat-value" style={{ color: '#067A53' }}>
            {selectedRun?.summary?.passed ?? 0}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Failed / Warnings</div>
          <div className="stat-value" style={{ color: (selectedRun?.summary?.failed ?? 0) > 0 ? '#DC2626' : '#0F172A' }}>
            {(selectedRun?.summary?.failed ?? 0)} <span style={{ fontSize: 16, color: '#B45309' }}>/ {selectedRun?.summary?.warnings ?? 0} warn</span>
          </div>
        </div>
      </div>

      {!selectedRun ? (
        <div className="card">
          <div className="empty-state">
            <h3>No test runs yet for {project.name}</h3>
            <p>Click &ldquo;Run Test&rdquo; above to launch the Python Playwright inspection engine.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <GitCompare size={17} color="#1D63ED" />
                Update Guard — Before &amp; After Comparison
              </h2>
              <div style={{ display: 'flex', gap: 8 }}>
                <a
                  href={getArtifactUrl(selectedRun._id, 'pdf')}
                  className="btn btn-primary btn-sm"
                  target="_blank"
                  rel="noreferrer"
                >
                  <Download size={13} /> Download PDF Report
                </a>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleViewJson(selectedRun._id)}
                >
                  <FileCode size={13} /> Raw JSON
                </button>
              </div>
            </div>

            {!selectedRun.comparison?.hasPrevious ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                Baseline run recorded. Run another test after a website update to compare newly detected issues, resolved issues, and unchanged findings.
              </p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                <div style={{ background: '#FEF2F2', padding: 14, borderRadius: 8, border: '1px solid #FECACA' }}>
                  <div style={{ color: '#DC2626', fontWeight: 700, fontSize: 12.5, marginBottom: 6 }}>
                    Newly Detected ({selectedRun.comparison.newlyDetected?.length || 0})
                  </div>
                  {selectedRun.comparison.newlyDetected?.length ? (
                    selectedRun.comparison.newlyDetected.map((item) => (
                      <div key={item.key} style={{ fontSize: 12.5, marginBottom: 4 }}>
                        &bull; {item.name} ({item.severity})
                      </div>
                    ))
                  ) : (
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>No newly detected issues.</div>
                  )}
                </div>

                <div style={{ background: '#E6F7F1', padding: 14, borderRadius: 8, border: '1px solid #A7E3CE' }}>
                  <div style={{ color: '#067A53', fontWeight: 700, fontSize: 12.5, marginBottom: 6 }}>
                    Resolved Since Last Run ({selectedRun.comparison.resolved?.length || 0})
                  </div>
                  {selectedRun.comparison.resolved?.length ? (
                    selectedRun.comparison.resolved.map((item) => (
                      <div key={item.key} style={{ fontSize: 12.5, marginBottom: 4 }}>
                        &bull; {item.name}
                      </div>
                    ))
                  ) : (
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>No prior issues resolved in this run.</div>
                  )}
                </div>

                <div style={{ background: '#FFFBEB', padding: 14, borderRadius: 8, border: '1px solid #FDE68A' }}>
                  <div style={{ color: '#B45309', fontWeight: 700, fontSize: 12.5, marginBottom: 6 }}>
                    Unchanged Findings ({selectedRun.comparison.unchanged?.length || 0})
                  </div>
                  {selectedRun.comparison.unchanged?.length ? (
                    selectedRun.comparison.unchanged.map((item) => (
                      <div key={item.key} style={{ fontSize: 12.5, marginBottom: 4 }}>
                        &bull; {item.name}
                      </div>
                    ))
                  ) : (
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>None</div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Captured Visual Proof</h2>
              <span className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Duration: {selectedRun.durationMs} ms
              </span>
            </div>
            <div className="screenshot-grid">
              <div className="screenshot-box">
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  Desktop Viewport (1440 &times; 900)
                </div>
                {selectedRun.desktopScreenshot && (
                  <img src={getArtifactUrl(selectedRun._id, 'desktop')} alt="Desktop viewport capture" />
                )}
              </div>
              <div className="screenshot-box">
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  Mobile Viewport (390 &times; 844)
                </div>
                {selectedRun.mobileScreenshot && (
                  <img src={getArtifactUrl(selectedRun._id, 'mobile')} alt="Mobile viewport capture" />
                )}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Automated Inspection Checks ({selectedRun.checks?.length || 0})</h2>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Check</th>
                    <th>Status</th>
                    <th>Severity</th>
                    <th>Findings &amp; Evidence</th>
                  </tr>
                </thead>
                <tbody>
                  {(selectedRun.checks || []).map((chk) => (
                    <tr key={chk.key}>
                      <td style={{ fontWeight: 600, width: '24%' }}>{chk.name}</td>
                      <td style={{ width: '12%' }}><StatusBadge status={chk.status} /></td>
                      <td style={{ width: '14%' }}><StatusBadge status={chk.severity} /></td>
                      <td>
                        <div style={{ marginBottom: 3 }}>{chk.description}</div>
                        <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                          Evidence: {chk.evidence}
                        </div>
                        {chk.recommendation && (
                          <div style={{ fontSize: 12, color: 'var(--blue-primary)', marginTop: 4, fontWeight: 500 }}>
                            Recommendation: {chk.recommendation}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedRun.limitationsNote && (
              <div style={{ marginTop: 14, fontSize: 12, color: 'var(--text-muted)', display: 'flex', gap: 6, alignItems: 'center' }}>
                <Info size={14} />
                <span>{selectedRun.limitationsNote}</span>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Test Run History ({runs.length})</h2>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date &amp; Time</th>
                    <th>Result</th>
                    <th>Summary</th>
                    <th>Duration</th>
                    <th style={{ textAlign: 'right' }}>Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r) => (
                    <tr
                      key={r._id}
                      style={{ background: r._id === selectedRun._id ? '#EBF2FE' : 'transparent' }}
                    >
                      <td>{new Date(r.createdAt).toLocaleString()}</td>
                      <td><StatusBadge status={r.overallStatus} /></td>
                      <td style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        {r.summary?.passed || 0} pass / {r.summary?.failed || 0} fail / {r.summary?.warnings || 0} warn
                      </td>
                      <td className="mono" style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{r.durationMs} ms</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setSelectedRun(r)}
                        >
                          {r._id === selectedRun._id ? 'Viewing' : 'Load Run'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {rawJson && (
        <div className="modal-backdrop" onClick={() => setRawJson(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <h3 className="card-title">Raw JSON Inspection Output</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setRawJson(null)}>Close</button>
            </div>
            <pre className="json-pre">{rawJson}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
