import { useEffect, useState } from 'react';
import { Users, UserPlus, MessageSquare, CheckCircle2, AlertCircle, Trash2, History } from 'lucide-react';
import api from '../services/api';

export default function TeamPage() {
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [teamData, setTeamData] = useState(null);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('Member');
  const [activeIssueId, setActiveIssueId] = useState('');
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function loadTeam(projectId) {
    if (!projectId) return;
    try {
      setError('');
      const { data } = await api.get(`/team/projects/${projectId}`);
      setTeamData(data);
      const firstIssue = data.issues?.[0]?._id || '';
      setActiveIssueId(firstIssue);
      if (firstIssue) {
        const cRes = await api.get(`/team/issues/${firstIssue}/comments`);
        setComments(cRes.data.comments || []);
      } else {
        setComments([]);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load team details.');
    }
  }

  async function loadInitial() {
    try {
      const [projRes, invRes] = await Promise.all([
        api.get('/projects'),
        api.get('/team/invites/pending')
      ]);
      const list = projRes.data.projects || [];
      setProjects(list);
      setPendingInvites(invRes.data.invites || []);
      if (list.length > 0) {
        setSelectedProjectId(list[0]._id);
        await loadTeam(list[0]._id);
      }
    } catch (err) {
      setError('Failed to load workspace projects.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInitial();
  }, []);

  async function handleAcceptInvite(inviteId) {
    try {
      await api.post(`/team/invites/${inviteId}/accept`);
      setNotice('Invitation accepted! Project added to your workspace.');
      await loadInitial();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to accept invitation.');
    }
  }

  async function handleInvite(e) {
    e.preventDefault();
    try {
      setNotice('');
      setError('');
      await api.post(`/team/projects/${selectedProjectId}/members`, {
        email: inviteEmail,
        memberRole: inviteRole
      });
      setInviteEmail('');
      setNotice(`Invited ${inviteEmail} as ${inviteRole}.`);
      await loadTeam(selectedProjectId);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to invite member.');
    }
  }

  async function handleRoleChange(memberId, memberRole) {
    try {
      setError('');
      await api.patch(`/team/projects/${selectedProjectId}/members/${memberId}`, { memberRole });
      setNotice('Member role updated.');
      await loadTeam(selectedProjectId);
    } catch (err) {
      setError(err.response?.data?.message || 'Role update failed.');
    }
  }

  async function handleRemoveMember(memberId) {
    try {
      setError('');
      await api.delete(`/team/projects/${selectedProjectId}/members/${memberId}`);
      setNotice('Member removed from project.');
      await loadTeam(selectedProjectId);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove member.');
    }
  }

  async function handleAssignIssue(issueId, assigneeEmail) {
    try {
      setError('');
      await api.patch(`/team/issues/${issueId}/assign`, { assigneeEmail });
      setNotice('Issue assignment updated.');
      await loadTeam(selectedProjectId);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to assign issue.');
    }
  }

  async function handleSelectIssue(issueId) {
    setActiveIssueId(issueId);
    if (!issueId) {
      setComments([]);
      return;
    }
    try {
      const { data } = await api.get(`/team/issues/${issueId}/comments`);
      setComments(data.comments || []);
    } catch {
      setComments([]);
    }
  }

  async function handlePostComment(e) {
    e.preventDefault();
    if (!activeIssueId || !newComment.trim()) return;
    try {
      await api.post(`/team/issues/${activeIssueId}/comments`, { body: newComment });
      setNewComment('');
      await handleSelectIssue(activeIssueId);
      await loadTeam(selectedProjectId);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to post comment.');
    }
  }

  if (loading) {
    return <div className="page-container"><p>Loading Team Collaboration...</p></div>;
  }

  const canManageTeam = ['Owner', 'Admin'].includes(teamData?.currentUserRole);
  const canEditIssues = ['Owner', 'Admin', 'Member'].includes(teamData?.currentUserRole);

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1>Team Collaboration & Access Control</h1>
          <p style={{ color: '#64748b', marginTop: 4 }}>
            Project-level roles (Owner, Admin, Member, Viewer), issue assignments, discussions, and activity audit logs
          </p>
        </div>

        <select
          value={selectedProjectId}
          onChange={(e) => {
            setSelectedProjectId(e.target.value);
            loadTeam(e.target.value);
          }}
          style={{ padding: '7px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 }}
        >
          {projects.map((p) => (
            <option key={p._id} value={p._id}>{p.name}</option>
          ))}
        </select>
      </div>

      {pendingInvites.length > 0 && (
        <div className="card" style={{ padding: 16, marginBottom: 18, background: '#f0f9ff', border: '1px solid #bae6fd' }}>
          <strong style={{ fontSize: 14, color: '#0369a1' }}>Pending Project Invitations ({pendingInvites.length})</strong>
          {pendingInvites.map((inv) => (
            <div key={inv._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
              <span style={{ fontSize: 13 }}>
                <strong>{inv.projectId?.name}</strong> — Role: <strong>{inv.role}</strong> (Invited by {inv.invitedBy?.name})
              </span>
              <button className="btn btn-primary btn-sm" onClick={() => handleAcceptInvite(inv._id)}>
                Accept Invite
              </button>
            </div>
          ))}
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

      {teamData && (
        <>
          {/* Members & Invite Panel */}
          <div className="card" style={{ padding: 20, marginBottom: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Users size={18} color="#0284c7" /> Project Members (Your Role: {teamData.currentUserRole})
              </h2>
            </div>

            {canManageTeam && (
              <form onSubmit={handleInvite} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
                <input
                  type="email"
                  placeholder="teammate@company.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  required
                  style={{ flex: 1, minWidth: 220, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                />
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                >
                  {teamData.currentUserRole === 'Owner' && <option value="Admin">Admin</option>}
                  <option value="Member">Member</option>
                  <option value="Viewer">Viewer</option>
                </select>
                <button type="submit" className="btn btn-primary">
                  <UserPlus size={15} /> Invite Member
                </button>
              </form>
            )}

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: 12 }}>
                  <th style={{ padding: 8 }}>Member</th>
                  <th style={{ padding: 8 }}>Role</th>
                  <th style={{ padding: 8 }}>Status</th>
                  {canManageTeam && <th style={{ padding: 8 }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {(teamData.members || []).map((m) => (
                  <tr key={m._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: 8 }}>
                      <div style={{ fontWeight: 600 }}>{m.memberName}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>{m.invitedEmail}</div>
                    </td>
                    <td style={{ padding: 8 }}>
                      {m.isPrimaryOwner || !canManageTeam ? (
                        <strong>{m.role}</strong>
                      ) : (
                        <select
                          value={m.role}
                          onChange={(e) => handleRoleChange(m._id, e.target.value)}
                          style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                        >
                          {teamData.currentUserRole === 'Owner' && <option value="Admin">Admin</option>}
                          <option value="Member">Member</option>
                          <option value="Viewer">Viewer</option>
                        </select>
                      )}
                    </td>
                    <td style={{ padding: 8 }}>{m.status}</td>
                    {canManageTeam && (
                      <td style={{ padding: 8 }}>
                        {!m.isPrimaryOwner && (
                          <button className="btn btn-secondary btn-sm" onClick={() => handleRemoveMember(m._id)}>
                            <Trash2 size={13} />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Issue Assignment & Discussion Thread */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 20, marginBottom: 24 }}>
            <div className="card" style={{ padding: 20 }}>
              <h2 style={{ fontSize: 16, marginBottom: 12 }}>Issue Assignments</h2>
              {(teamData.issues || []).length === 0 ? (
                <p style={{ fontSize: 13, color: '#64748b' }}>No detected issues on this project.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {teamData.issues.map((iss) => (
                    <div
                      key={iss._id}
                      onClick={() => handleSelectIssue(iss._id)}
                      style={{
                        padding: 10,
                        borderRadius: 8,
                        border: activeIssueId === iss._id ? '1px solid #0284c7' : '1px solid #e2e8f0',
                        background: activeIssueId === iss._id ? '#f0f9ff' : '#ffffff',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{iss.title} ({iss.status})</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                        <span style={{ fontSize: 12, color: '#64748b' }}>Assignee:</span>
                        <select
                          disabled={!canEditIssues}
                          value={iss.assignedTo?.email || ''}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => handleAssignIssue(iss._id, e.target.value)}
                          style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12 }}
                        >
                          <option value="">Unassigned</option>
                          {(teamData.members || []).map((m) => (
                            <option key={m._id} value={m.invitedEmail}>{m.memberName} ({m.invitedEmail})</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card" style={{ padding: 20 }}>
              <h2 style={{ fontSize: 16, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                <MessageSquare size={17} color="#10b981" /> Issue Discussion Thread
              </h2>
              {!activeIssueId ? (
                <p style={{ fontSize: 13, color: '#64748b' }}>Select an issue on the left to view or post comments.</p>
              ) : (
                <>
                  <div style={{ maxHeight: 200, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                    {comments.length === 0 ? (
                      <p style={{ fontSize: 12, color: '#64748b' }}>No comments yet.</p>
                    ) : (
                      comments.map((c) => (
                        <div key={c._id} style={{ padding: 8, borderRadius: 6, background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: 12 }}>
                          <div style={{ fontWeight: 600 }}>{c.authorName} <span style={{ fontWeight: 400, color: '#64748b' }}>• {new Date(c.createdAt).toLocaleString()}</span></div>
                          <div style={{ marginTop: 4 }}>{c.body}</div>
                        </div>
                      ))
                    )}
                  </div>
                  {canEditIssues && (
                    <form onSubmit={handlePostComment} style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="text"
                        placeholder="Write a debugging note or status update..."
                        value={newComment}
                        onChange={(e) => setNewComment(e.target.value)}
                        style={{ flex: 1, padding: '7px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 }}
                      />
                      <button type="submit" className="btn btn-primary btn-sm">Post</button>
                    </form>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Team Activity Feed */}
          <div className="card" style={{ padding: 20 }}>
            <h2 style={{ fontSize: 16, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
              <History size={17} color="#0284c7" /> Team Activity Log
            </h2>
            {(teamData.activities || []).length === 0 ? (
              <p style={{ fontSize: 13, color: '#64748b' }}>No team activity recorded yet.</p>
            ) : (
              <ul style={{ paddingLeft: 18, fontSize: 13, color: '#334155', lineHeight: 1.7 }}>
                {teamData.activities.map((act) => (
                  <li key={act._id}>
                    {act.summary} <span style={{ fontSize: 11, color: '#64748b' }}>({new Date(act.createdAt).toLocaleString()})</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
