import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, ExternalLink, ArrowRight, Loader2, ShieldAlert } from 'lucide-react';
import api from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function ProjectsPage() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadProjects = async () => {
    try {
      const { data } = await api.get('/projects');
      setProjects(data.projects || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load websites.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post('/projects', { name, url });
      setName('');
      setUrl('');
      await loadProjects();
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid website URL.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (project) => {
    const confirmed = window.confirm(
      `Delete "${project.name}" and all of its test runs and detected issues?`
    );
    if (!confirmed) return;

    try {
      await api.delete(`/projects/${project._id}`);
      setProjects((prev) => prev.filter((p) => p._id !== project._id));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete project.');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Monitored Websites</h1>
          <p className="page-subtitle">Add public HTTP or HTTPS client websites to verify after updates</p>
        </div>
      </div>

      {error && (
        <div className="alert-banner alert-error">
          <ShieldAlert size={16} />
          <span>{error}</span>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Register New Website</h2>
        </div>
        <form onSubmit={handleCreate} style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <input
            className="form-input"
            style={{ flex: '1 1 220px' }}
            type="text"
            required
            placeholder="Project Name (e.g., Acme Corp Website)"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            className="form-input"
            style={{ flex: '2 1 280px' }}
            type="url"
            required
            placeholder="https://example.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button className="btn btn-primary" disabled={submitting}>
            {submitting ? <Loader2 size={15} className="spin" /> : <Plus size={15} />}
            {submitting ? 'Validating URL...' : 'Add Website'}
          </button>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Registered Client Projects ({projects.length})</h2>
        </div>

        {loading ? (
          <div style={{ padding: 24, display: 'flex', gap: 8, color: 'var(--text-secondary)' }}>
            <Loader2 size={16} className="spin" /> Loading projects...
          </div>
        ) : projects.length === 0 ? (
          <div className="empty-state">
            <h3>No client websites registered yet</h3>
            <p>Enter a project name and public URL above to start monitoring.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Project Name</th>
                  <th>Target URL</th>
                  <th>Latest Status</th>
                  <th>Last Tested</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((p) => (
                  <tr key={p._id}>
                    <td style={{ fontWeight: 600 }}>{p.name}</td>
                    <td>
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noreferrer"
                        className="mono"
                        style={{ color: 'var(--blue-primary)', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      >
                        {p.url} <ExternalLink size={12} />
                      </a>
                    </td>
                    <td><StatusBadge status={p.latestStatus} /></td>
                    <td style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>
                      {p.lastTestedAt ? new Date(p.lastTestedAt).toLocaleString() : 'Never tested'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 8 }}>
                        <Link to={`/projects/${p._id}`} className="btn btn-primary btn-sm">
                          Details &amp; Test <ArrowRight size={13} />
                        </Link>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handleDelete(p)}
                          title="Delete Website"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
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
