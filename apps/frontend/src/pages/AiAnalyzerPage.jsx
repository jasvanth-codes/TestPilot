import { useEffect, useState } from 'react';
import { Sparkles, AlertCircle, Wrench, ListChecks, History, ShieldAlert } from 'lucide-react';
import api from '../services/api';

function SeverityPill({ severity }) {
  const map = {
    Critical: { bg: '#fee2e2', color: '#991b1b' },
    High: { bg: '#ffedd5', color: '#9a3412' },
    Medium: { bg: '#fef3c7', color: '#92400e' },
    Low: { bg: '#e0f2fe', color: '#075985' }
  };
  const s = map[severity] || map.Medium;
  return (
    <span style={{ padding: '2px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: s.bg, color: s.color }}>
      {severity}
    </span>
  );
}

export default function AiAnalyzerPage() {
  const [issues, setIssues] = useState([]);
  const [history, setHistory] = useState([]);
  const [selectedIssueId, setSelectedIssueId] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customEvidence, setCustomEvidence] = useState('');
  const [activeResult, setActiveResult] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadInitial() {
    try {
      setError('');
      const [issRes, histRes] = await Promise.all([
        api.get('/issues'),
        api.get('/ai/history?limit=20')
      ]);
      const issList = issRes.data.issues || [];
      setIssues(issList);
      if (issList.length > 0 && !selectedIssueId) {
        setSelectedIssueId(issList[0]._id);
      }
      const histList = histRes.data.history || [];
      setHistory(histList);
      if (histList.length > 0 && !activeResult) {
        setActiveResult(histList[0]);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load AI Bug Analyzer.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInitial();
  }, []);

  async function handleAnalyze(e) {
    e.preventDefault();
    try {
      setAnalyzing(true);
      setError('');
      const payload = selectedIssueId
        ? { issueId: selectedIssueId }
        : { title: customTitle, evidence: customEvidence };

      const { data } = await api.post('/ai/analyze', payload);
      setActiveResult(data.analysis);
      await loadInitial();
    } catch (err) {
      setError(err.response?.data?.message || 'Analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  }

  if (loading) {
    return <div className="page-container"><p>Loading AI Bug Analyzer...</p></div>;
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <h1>AI-Powered Bug Analyzer</h1>
        <p style={{ color: '#64748b', marginTop: 4 }}>
          Plain-English root cause diagnostics, practical fixes, and debugging steps with automatic PII/secret redaction
        </p>
      </div>

      {error && (
        <div className="alert-banner error" style={{ marginBottom: 16 }}>
          <AlertCircle size={16} /> <span>{error}</span>
        </div>
      )}

      {/* Analysis Input Form */}
      <form onSubmit={handleAnalyze} className="card" style={{ padding: 20, marginBottom: 24 }}>
        <h2 style={{ fontSize: 16, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={18} color="#0284c7" /> Analyze Detected Issue or Custom Error
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, marginBottom: 16 }}>
          <div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
              Select Detected Issue ({issues.length} available)
            </label>
            <select
              value={selectedIssueId}
              onChange={(e) => setSelectedIssueId(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 }}
            >
              <option value="">-- Or enter a custom error below --</option>
              {issues.map((iss) => (
                <option key={iss._id} value={iss._id}>
                  [{iss.severity}] {iss.title} — {iss.projectId?.name || 'Website'} ({iss.status})
                </option>
              ))}
            </select>
          </div>

          {!selectedIssueId && (
            <>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Custom Issue Title</label>
                <input
                  type="text"
                  placeholder="e.g., Uncaught TypeError: Cannot read properties of undefined"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  required={!selectedIssueId}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Sanitized Error / URL Evidence</label>
                <input
                  type="text"
                  placeholder="Paste console error or failing endpoint (tokens auto-redacted)"
                  value={customEvidence}
                  onChange={(e) => setCustomEvidence(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                />
              </div>
            </>
          )}
        </div>

        <button type="submit" className="btn btn-primary" disabled={analyzing}>
          <Sparkles size={15} /> {analyzing ? 'Analyzing Issue...' : 'Run AI Root-Cause Analysis'}
        </button>
      </form>

      {/* Active Diagnostic Output */}
      {activeResult && (
        <div className="card" style={{ padding: 22, marginBottom: 24, borderTop: '4px solid #0284c7' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <h2 style={{ fontSize: 18 }}>{activeResult.issueTitle}</h2>
                <SeverityPill severity={activeResult.suggestedSeverity} />
              </div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                Provider: <code>{activeResult.providerUsed}</code> • Analyzed {new Date(activeResult.createdAt).toLocaleString()}
              </div>
            </div>
          </div>

          <div style={{ padding: 12, borderRadius: 8, background: '#f0f9ff', border: '1px solid #bae6fd', marginBottom: 16 }}>
            <strong style={{ fontSize: 13, color: '#0369a1' }}>Summary: </strong>
            <span style={{ fontSize: 13, color: '#0f172a' }}>{activeResult.shortSummary}</span>
            <p style={{ fontSize: 13, color: '#334155', marginTop: 8, lineHeight: 1.55 }}>
              {activeResult.plainEnglishExplanation}
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
            <div style={{ padding: 14, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
              <h3 style={{ fontSize: 14, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <AlertCircle size={15} color="#d97706" /> Possible Root Causes
              </h3>
              <ul style={{ paddingLeft: 18, fontSize: 13, color: '#334155', lineHeight: 1.6 }}>
                {(activeResult.possibleRootCauses || []).map((c, i) => <li key={i}>{c}</li>)}
              </ul>
            </div>

            <div style={{ padding: 14, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
              <h3 style={{ fontSize: 14, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Wrench size={15} color="#16a34a" /> Practical Solutions
              </h3>
              <ul style={{ paddingLeft: 18, fontSize: 13, color: '#334155', lineHeight: 1.6 }}>
                {(activeResult.practicalSolutions || []).map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>

            <div style={{ padding: 14, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
              <h3 style={{ fontSize: 14, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <ListChecks size={15} color="#0284c7" /> Recommended Debugging Steps
              </h3>
              <ol style={{ paddingLeft: 18, fontSize: 13, color: '#334155', lineHeight: 1.6 }}>
                {(activeResult.debuggingSteps || []).map((d, i) => <li key={i}>{d}</li>)}
              </ol>
            </div>
          </div>

          <div style={{ marginTop: 14, fontSize: 12, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldAlert size={14} />
            <span>{activeResult.disclaimer}</span>
          </div>
        </div>
      )}

      {/* Analysis History */}
      <div className="card" style={{ padding: 20 }}>
        <h2 style={{ fontSize: 16, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <History size={18} color="#0284c7" /> AI Analysis History
        </h2>
        {history.length === 0 ? (
          <p style={{ color: '#64748b', fontSize: 13 }}>No AI analyses recorded yet.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: 12 }}>
                  <th style={{ padding: '10px 8px' }}>Date</th>
                  <th style={{ padding: '10px 8px' }}>Issue</th>
                  <th style={{ padding: '10px 8px' }}>Severity</th>
                  <th style={{ padding: '10px 8px' }}>Provider</th>
                  <th style={{ padding: '10px 8px' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>{new Date(item.createdAt).toLocaleString()}</td>
                    <td style={{ padding: '10px 8px' }}>
                      <div style={{ fontWeight: 600 }}>{item.issueTitle}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>{item.shortSummary}</div>
                    </td>
                    <td style={{ padding: '10px 8px' }}><SeverityPill severity={item.suggestedSeverity} /></td>
                    <td style={{ padding: '10px 8px', fontSize: 12 }}><code>{item.providerUsed}</code></td>
                    <td style={{ padding: '10px 8px' }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => setActiveResult(item)}>
                        View Report
                      </button>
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
