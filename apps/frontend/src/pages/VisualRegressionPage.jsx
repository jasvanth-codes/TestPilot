import { useEffect, useState } from 'react';
import { Eye, CheckCircle2, AlertTriangle, Sliders, Play, ShieldCheck } from 'lucide-react';
import api, { getVisualImageUrl } from '../services/api';

export default function VisualRegressionPage() {
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [visualData, setVisualData] = useState(null);
  const [selectedComp, setSelectedComp] = useState(null);
  const [viewportTab, setViewportTab] = useState('desktop');
  const [thresholdInput, setThresholdInput] = useState(1.0);
  const [maskInput, setMaskInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [runningScan, setRunningScan] = useState(false);
  const [approving, setApproving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function loadProjectVisual(projectId) {
    if (!projectId) return;
    try {
      setError('');
      const { data } = await api.get(`/visual/projects/${projectId}`);
      setVisualData(data);
      setThresholdInput(data.baseline?.thresholdPercent ?? 1.0);
      setMaskInput((data.baseline?.maskSelectors || []).join(', '));
      setSelectedComp(data.comparisons?.[0] || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load visual regression history.');
    }
  }

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get('/projects');
        const list = data.projects || [];
        setProjects(list);
        if (list.length > 0) {
          setSelectedProjectId(list[0]._id);
          await loadProjectVisual(list[0]._id);
        }
      } catch (err) {
        setError('Failed to load websites.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function handleSaveSettings(e) {
    e.preventDefault();
    try {
      setNotice('');
      setError('');
      await api.put(`/visual/projects/${selectedProjectId}/settings`, {
        thresholdPercent: Number(thresholdInput),
        maskSelectors: maskInput
      });
      setNotice('Visual diff threshold and dynamic content mask selectors saved.');
      await loadProjectVisual(selectedProjectId);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save visual settings.');
    }
  }

  async function handleRunVisualCheck() {
    try {
      setRunningScan(true);
      setNotice('');
      setError('');
      await api.post(`/projects/${selectedProjectId}/run`);
      setNotice('Visual inspection completed and compared against approved baseline.');
      await loadProjectVisual(selectedProjectId);
    } catch (err) {
      setError(err.response?.data?.message || 'Visual inspection run failed.');
    } finally {
      setRunningScan(false);
    }
  }

  async function handleApproveBaseline(runId) {
    try {
      setApproving(true);
      setNotice('');
      setError('');
      await api.post(`/visual/projects/${selectedProjectId}/approve-baseline`, { runId });
      setNotice('New visual baseline approved. Future scans will compare against this snapshot.');
      await loadProjectVisual(selectedProjectId);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to approve baseline.');
    } finally {
      setApproving(false);
    }
  }

  if (loading) {
    return <div className="page-container"><p>Loading Visual Regression Testing...</p></div>;
  }

  const activeVp = selectedComp ? selectedComp[viewportTab] : null;
  const baselineImgUrl = activeVp?.baselineFile
    ? getVisualImageUrl(selectedProjectId, 'baseline', activeVp.baselineFile)
    : null;
  const currentImgUrl = activeVp?.currentFile
    ? getVisualImageUrl(selectedProjectId, 'screenshot', activeVp.currentFile)
    : null;
  const diffImgUrl = activeVp?.diffFile
    ? getVisualImageUrl(selectedProjectId, 'screenshot', activeVp.diffFile)
    : null;

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1>Visual Regression Testing</h1>
          <p style={{ color: '#64748b', marginTop: 4 }}>
            Compare live screenshots against approved baselines, highlight changed regions, and prevent unintended UI shifts
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <select
            value={selectedProjectId}
            onChange={(e) => {
              setSelectedProjectId(e.target.value);
              loadProjectVisual(e.target.value);
            }}
            style={{ padding: '7px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 }}
          >
            {projects.map((p) => (
              <option key={p._id} value={p._id}>{p.name}</option>
            ))}
          </select>

          <button className="btn btn-primary" disabled={!selectedProjectId || runningScan} onClick={handleRunVisualCheck}>
            <Play size={14} /> {runningScan ? 'Capturing & Diffing...' : 'Run Visual Check'}
          </button>
        </div>
      </div>

      {error && (
        <div className="alert-banner error" style={{ marginBottom: 16 }}>
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div style={{ marginBottom: 16, background: '#ecfdf5', color: '#065f46', padding: '10px 14px', borderRadius: 8, border: '1px solid #a7f3d0', display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle2 size={16} /> <span>{notice}</span>
        </div>
      )}

      {/* Threshold & Dynamic Masking Configuration */}
      {selectedProjectId && (
        <form onSubmit={handleSaveSettings} className="card" style={{ padding: 18, marginBottom: 22 }}>
          <h2 style={{ fontSize: 15, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sliders size={16} color="#0284c7" /> Comparison Threshold & Dynamic Content Masking
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, alignItems: 'end' }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 5 }}>Mismatch Threshold (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="50"
                value={thresholdInput}
                onChange={(e) => setThresholdInput(e.target.value)}
                style={{ width: '100%', padding: '7px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 5 }}>
                CSS Selectors to Mask (comma-separated)
              </label>
              <input
                type="text"
                placeholder="e.g., .live-clock, .ad-banner, [data-dynamic]"
                value={maskInput}
                onChange={(e) => setMaskInput(e.target.value)}
                style={{ width: '100%', padding: '7px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
              />
            </div>
            <div>
              <button type="submit" className="btn btn-secondary">Save Visual Rules</button>
            </div>
          </div>
        </form>
      )}

      {/* Side-by-Side Before / After / Diff Viewer */}
      {selectedComp && activeVp ? (
        <div className="card" style={{ padding: 20, marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
            <div>
              <h2 style={{ fontSize: 17, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Eye size={18} color="#0284c7" /> Visual Comparison — {selectedComp.overallVisualStatus}
              </h2>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 3 }}>
                Pixel Mismatch: <strong>{activeVp.diffPercent}%</strong> (Threshold: {activeVp.thresholdPercent}%) • Changed Regions: {activeVp.changedRegionsCount || 0}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className={`btn btn-sm ${viewportTab === 'desktop' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setViewportTab('desktop')}
              >
                Desktop (1440px)
              </button>
              <button
                className={`btn btn-sm ${viewportTab === 'mobile' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setViewportTab('mobile')}
              >
                Mobile (390px)
              </button>
              <button
                className="btn btn-secondary btn-sm"
                disabled={approving}
                onClick={() => handleApproveBaseline(selectedComp.testRunId)}
              >
                <ShieldCheck size={14} /> {approving ? 'Approving...' : 'Approve New Baseline'}
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
            <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 10, background: '#f8fafc' }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: '#334155' }}>1. Approved Baseline</div>
              {baselineImgUrl ? (
                <img src={baselineImgUrl} alt="Approved baseline" style={{ width: '100%', borderRadius: 6, border: '1px solid #cbd5e1' }} />
              ) : (
                <p style={{ fontSize: 12, color: '#64748b' }}>No baseline image stored.</p>
              )}
            </div>

            <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 10, background: '#f8fafc' }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: '#334155' }}>2. Current Run Screenshot</div>
              {currentImgUrl ? (
                <img src={currentImgUrl} alt="Current capture" style={{ width: '100%', borderRadius: 6, border: '1px solid #cbd5e1' }} />
              ) : (
                <p style={{ fontSize: 12, color: '#64748b' }}>No current capture.</p>
              )}
            </div>

            <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 10, background: '#f8fafc' }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: '#dc2626' }}>3. Visual Difference Highlight</div>
              {diffImgUrl ? (
                <img src={diffImgUrl} alt="Visual diff overlay" style={{ width: '100%', borderRadius: 6, border: '1px solid #fca5a5' }} />
              ) : (
                <div style={{ padding: 20, fontSize: 12, color: '#64748b', background: '#ffffff', borderRadius: 6 }}>
                  {activeVp.note || 'Baseline initialized on this run — run a follow-up check to generate a pixel diff overlay.'}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: 24, marginBottom: 24, textAlign: 'center', color: '#64748b' }}>
          No visual comparisons recorded for this website yet. Click <strong>Run Visual Check</strong> to capture your first baseline.
        </div>
      )}

      {/* Visual Comparison History */}
      <div className="card" style={{ padding: 20 }}>
        <h2 style={{ fontSize: 16, marginBottom: 12 }}>Visual Comparison History</h2>
        {(!visualData?.comparisons || visualData.comparisons.length === 0) ? (
          <p style={{ fontSize: 13, color: '#64748b' }}>No visual regression runs yet.</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: 12 }}>
                <th style={{ padding: '8px' }}>Timestamp</th>
                <th style={{ padding: '8px' }}>Status</th>
                <th style={{ padding: '8px' }}>Desktop Diff</th>
                <th style={{ padding: '8px' }}>Mobile Diff</th>
                <th style={{ padding: '8px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visualData.comparisons.map((comp) => (
                <tr key={comp._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '8px' }}>{new Date(comp.createdAt).toLocaleString()}</td>
                  <td style={{ padding: '8px', fontWeight: 600, color: comp.overallVisualStatus === 'DIFF_DETECTED' ? '#dc2626' : '#16a34a' }}>
                    {comp.overallVisualStatus}
                  </td>
                  <td style={{ padding: '8px' }}>{comp.desktop?.diffPercent ?? 0}%</td>
                  <td style={{ padding: '8px' }}>{comp.mobile?.diffPercent ?? 0}%</td>
                  <td style={{ padding: '8px', display: 'flex', gap: 8 }}>
                    <button className="btn btn-secondary btn-sm" onClick={() => setSelectedComp(comp)}>
                      Inspect Diff
                    </button>
                    <button className="btn btn-secondary btn-sm" onClick={() => handleApproveBaseline(comp.testRunId)}>
                      Approve Baseline
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
