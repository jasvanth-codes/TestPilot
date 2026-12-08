import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Loader2 } from 'lucide-react';
import api, { getArtifactUrl } from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function IssuesPage() {
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [previewImg, setPreviewImg] = useState(null);
  const [error, setError] = useState('');

  const loadIssues = async () => {
    setLoading(true);
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (severityFilter) params.severity = severityFilter;
      const { data } = await api.get('/issues', { params });
      setIssues(data.issues || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load issues.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIssues();
  }, [statusFilter, severityFilter]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Detected Issues</h1>
          <p className="page-subtitle">Grouped findings across all monitored websites with evidence and visual proof</p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <select
            className="form-input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="Open">Open</option>
            <option value="Resolved">Resolved</option>
          </select>

          <select
            className="form-input"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
          >
            <option value="">All Severities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
            <option value="Informational">Informational</option>
          </select>
        </div>
      </div>

      {error && <div className="alert-banner alert-error">{error}</div>}

      <div className="card">
        {loading ? (
          <div style={{ padding: 24, display: 'flex', gap: 10, color: 'var(--text-secondary)' }}>
            <Loader2 size={18} className="spin" /> Loading detected issues...
          </div>
        ) : issues.length === 0 ? (
          <div className="empty-state">
            <h3>No issues match your filter</h3>
            <p>Run website checks to surface broken links, console errors, or responsive warnings.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Issue</th>
                  <th>Website</th>
                  <th>Severity</th>
                  <th>Status</th>
                  <th>Evidence &amp; Details</th>
                  <th>Detected</th>
                  <th>Proof</th>
                </tr>
              </thead>
              <tbody>
                {issues.map((iss) => (
                  <tr key={iss._id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{iss.title}</div>
                      {iss.occurrences > 1 && (
                        <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          Seen in {iss.occurrences} runs
                        </span>
                      )}
                    </td>
                    <td>
                      <Link to={`/projects/${iss.projectId?._id}`} style={{ color: 'var(--blue-primary)', fontWeight: 600 }}>
                        {iss.projectId?.name || 'Website'}
                      </Link>
                    </td>
                    <td><StatusBadge status={iss.severity} /></td>
                    <td><StatusBadge status={iss.status === 'Resolved' ? 'PASS' : 'FAIL'} /></td>
                    <td style={{ maxWidth: 360 }}>
                      <div style={{ fontSize: 13 }}>{iss.description}</div>
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                        {iss.evidence}
                      </div>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {new Date(iss.lastDetectedAt).toLocaleDateString()}
                    </td>
                    <td>
                      {iss.screenshotFile && iss.latestRunId && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setPreviewImg(getArtifactUrl(iss.latestRunId, 'desktop'))}
                        >
                          <Eye size={13} /> View
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {previewImg && (
        <div className="modal-backdrop" onClick={() => setPreviewImg(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <h3 className="card-title">Captured Page Screenshot</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setPreviewImg(null)}>Close</button>
            </div>
            <img src={previewImg} alt="Issue evidence" style={{ width: '100%', borderRadius: 6 }} />
          </div>
        </div>
      )}
    </div>
  );
}
