import { useEffect, useState } from 'react';
import { Bell, Mail, Send, CheckCircle2, AlertCircle, ShieldAlert } from 'lucide-react';
import api from '../services/api';

function DeliveryBadge({ status }) {
  const styles = {
    SENT: { bg: '#dcfce7', color: '#166534', text: 'SENT (SMTP)' },
    PREVIEW_LOGGED: { bg: '#e0f2fe', color: '#075985', text: 'LOGGED (LOCAL PREVIEW)' },
    SUPPRESSED_COOLDOWN: { bg: '#fef3c7', color: '#92400e', text: 'COOLDOWN SKIPPED' },
    FAILED: { bg: '#fee2e2', color: '#991b1b', text: 'FAILED' }
  };
  const s = styles[status] || styles.PREVIEW_LOGGED;
  return (
    <span style={{ padding: '2px 9px', borderRadius: 999, fontSize: 11, fontWeight: 600, background: s.bg, color: s.color }}>
      {s.text}
    </span>
  );
}

export default function SettingsPage() {
  const [prefs, setPrefs] = useState(null);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function loadAll() {
    try {
      setError('');
      const [settingsRes, historyRes] = await Promise.all([
        api.get('/notifications/settings'),
        api.get('/notifications/history?limit=20')
      ]);
      setPrefs(settingsRes.data.preferences);
      setSmtpConfigured(settingsRes.data.smtpConfigured);
      setLogs(historyRes.data.logs || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load notification settings.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    try {
      setSaving(true);
      setNotice('');
      setError('');
      const { data } = await api.put('/notifications/settings', prefs);
      setPrefs(data.preferences);
      setNotice('Notification preferences saved.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSendTest() {
    try {
      setTesting(true);
      setNotice('');
      setError('');
      const { data } = await api.post('/notifications/test');
      setNotice(`Test notification processed (${data.log?.deliveryStatus}).`);
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to dispatch test email.');
    } finally {
      setTesting(false);
    }
  }

  if (loading || !prefs) {
    return <div className="page-container"><p>Loading Notification Settings...</p></div>;
  }

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1>Settings & Email Alerts</h1>
          <p style={{ color: '#64748b', marginTop: 4 }}>
            Configure smart HTML email alerts, anti-spam cooldowns, and view alert delivery logs
          </p>
        </div>
        <button className="btn btn-secondary" disabled={testing} onClick={handleSendTest}>
          <Send size={15} /> {testing ? 'Sending...' : 'Send Test Alert'}
        </button>
      </div>

      {!smtpConfigured && (
        <div style={{ marginBottom: 16, padding: '12px 16px', borderRadius: 8, background: '#f0f9ff', border: '1px solid #bae6fd', color: '#0369a1', fontSize: 13, display: 'flex', alignItems: 'center', gap: 10 }}>
          <ShieldAlert size={18} />
          <span>
            <strong>Local Preview Mode:</strong> <code>SMTP_HOST</code>, <code>SMTP_USER</code>, and <code>SMTP_PASS</code> are not set in <code>apps/backend/.env</code> yet. All HTML alerts are generated and recorded in your Notification History below without requiring external mail credentials.
          </span>
        </div>
      )}

      {error && (
        <div className="alert-banner error" style={{ marginBottom: 16 }}>
          <AlertCircle size={16} /> <span>{error}</span>
        </div>
      )}
      {notice && (
        <div style={{ marginBottom: 16, background: '#ecfdf5', color: '#065f46', padding: '10px 14px', borderRadius: 8, border: '1px solid #a7f3d0', display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle2 size={16} /> <span>{notice}</span>
        </div>
      )}

      {/* Preferences Form */}
      <form onSubmit={handleSave} className="card" style={{ padding: 20, marginBottom: 24 }}>
        <h2 style={{ fontSize: 17, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Bell size={18} color="#0284c7" /> Alert Preferences & Spam Protection
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, marginBottom: 18 }}>
          <div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Alert Recipient Email</label>
            <input
              type="email"
              value={prefs.alertEmail || ''}
              onChange={(e) => setPrefs({ ...prefs, alertEmail: e.target.value })}
              required
              style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Duplicate Alert Cooldown (Minutes)</label>
            <input
              type="number"
              min={5}
              max={1440}
              value={prefs.cooldownMinutes}
              onChange={(e) => setPrefs({ ...prefs, cooldownMinutes: Number(e.target.value) })}
              style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 18 }}>
          {[
            { key: 'enabled', label: 'Master Email Alerts Enabled' },
            { key: 'onWebsiteDown', label: 'Website Down Alerts' },
            { key: 'onWebsiteRecovery', label: 'Website Recovery Alerts' },
            { key: 'onCriticalIssue', label: 'New Critical Issue Alerts' },
            { key: 'onRepeatedIssue', label: 'Repeated Issue Alerts (3+ runs)' },
            { key: 'onScheduledFailure', label: 'Scheduled Monitoring Failure Alerts' }
          ].map((rule) => (
            <label key={rule.key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 10, border: '1px solid #e2e8f0', borderRadius: 8, cursor: 'pointer', fontSize: 13 }}>
              <input
                type="checkbox"
                checked={Boolean(prefs[rule.key])}
                onChange={(e) => setPrefs({ ...prefs, [rule.key]: e.target.checked })}
              />
              <span>{rule.label}</span>
            </label>
          ))}
        </div>

        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving...' : 'Save Notification Settings'}
        </button>
      </form>

      {/* Email Notification History */}
      <div className="card" style={{ padding: 20 }}>
        <h2 style={{ fontSize: 17, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Mail size={18} color="#10b981" /> Email Notification History
        </h2>
        {logs.length === 0 ? (
          <p style={{ color: '#64748b', fontSize: 13 }}>No email notifications dispatched yet. Click <strong>Send Test Alert</strong> to preview one.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: 12 }}>
                  <th style={{ padding: '10px 8px' }}>Time</th>
                  <th style={{ padding: '10px 8px' }}>Event</th>
                  <th style={{ padding: '10px 8px' }}>Subject</th>
                  <th style={{ padding: '10px 8px' }}>Recipient</th>
                  <th style={{ padding: '10px 8px' }}>Delivery Status</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>{new Date(log.sentAt).toLocaleString()}</td>
                    <td style={{ padding: '10px 8px', fontWeight: 600 }}>{log.eventType}</td>
                    <td style={{ padding: '10px 8px' }}>
                      <div>{log.subject}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>{log.summaryText}</div>
                    </td>
                    <td style={{ padding: '10px 8px' }}>{log.recipient}</td>
                    <td style={{ padding: '10px 8px' }}><DeliveryBadge status={log.deliveryStatus} /></td>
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

