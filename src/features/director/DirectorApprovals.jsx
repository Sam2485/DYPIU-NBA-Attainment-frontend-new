import { useState, useEffect } from 'react';
import { ShieldCheck, CheckCircle2, Clock, XCircle, FileText, Check, AlertCircle } from 'lucide-react';
import { useApproval } from '../../context/approval';
import { useAuth } from '../../context/AuthContext';
import './director.css';

export default function DirectorApprovals() {
  const { user } = useAuth();
  const {
    directorApprovals = [],
    loadDirectorApprovals = () => Promise.resolve([]),
    approveDirectorSubmission = () => Promise.resolve(null),
    rejectDirectorSubmission = () => Promise.resolve(null),
  } = useApproval();

  const [remarksMap, setRemarksMap] = useState({});

  useEffect(() => {
    loadDirectorApprovals(user?.schoolId).catch(() => {});
  }, [loadDirectorApprovals, user?.schoolId]);

  const handleApprove = async (appId) => {
    try {
      await approveDirectorSubmission(appId, user?.name);
      await loadDirectorApprovals(user?.schoolId);
      alert(`✓ Submission approved by Director!`);
    } catch (err) {
      console.error('Failed to approve submission:', err);
      alert(err?.response?.data?.message || err?.message || 'Failed to approve submission.');
    }
  };

  const handleSendBack = async (appId) => {
    const remarks = remarksMap[appId] || 'Please review and resubmit.';
    try {
      await rejectDirectorSubmission(appId, remarks, user?.name);
      await loadDirectorApprovals(user?.schoolId);
      alert(`Submission sent back to HOD with remarks: "${remarks}"`);
    } catch (err) {
      console.error('Failed to send back submission:', err);
      alert(err?.response?.data?.message || err?.message || 'Failed to send back submission.');
    }
  };

  const pendingCount = directorApprovals.filter((a) => a.status === 'PENDING').length;

  return (
    <div className="animated-page director-page-container">
      {/* Banner */}
      <div className="banner-dark-gradient" style={{ marginBottom: '24px' }}>
        <div className="banner-content-row">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <span className="badge director-banner-badge">
                DIRECTOR PORTAL • APPROVALS & VISIBILITY
              </span>
            </div>
            <h2 className="director-banner-title">
              Director Level Approvals & Submission Visibility
            </h2>
            <p className="director-banner-desc">
              Review HOD submissions for PO/PSO outcome frameworks and annual Programme Action Taken Reports (ATR).
            </p>
          </div>
        </div>
      </div>

      {/* ── APPROVALS LIST ────────────────────────────────────────────────────────── */}
      <div className="director-approvals-grid">
        {directorApprovals.map((item) => {
          const isPending = item.status === 'PENDING';
          const isApproved = item.status === 'APPROVED';
          const isNeedsRevision = item.status === 'NEEDS_REVISION';

          const cardStatusClass = isPending
            ? 'director-approval-card--pending'
            : isApproved
            ? 'director-approval-card--approved'
            : 'director-approval-card--revision';

          return (
            <div
              key={item.id}
              className={`director-approval-card ${cardStatusClass}`}
            >
              <div className="director-approval-header">
                <div className="director-approval-header-left">
                  <span className="badge badge-active director-badge-programme">
                    {item.programme}
                  </span>
                  <h4 className="director-approval-title">
                    {item.title}
                  </h4>
                </div>

                {isApproved ? (
                  <span className="badge badge-active director-badge-status-approved">
                    ✓ Approved by Director
                  </span>
                ) : isNeedsRevision ? (
                  <span className="badge director-badge-status-revision">
                    ✗ Sent Back for Revision
                  </span>
                ) : (
                  <span className="badge badge-pending director-badge-status-pending">
                    ⏳ Pending Director Approval
                  </span>
                )}
              </div>

              <p className="director-approval-text">
                {item.details}
              </p>

              <div className="director-approval-meta">
                <span>Submitted by: <strong style={{ color: 'var(--text-primary)' }}>{item.submittedBy}</strong></span>
                <span>Date: <strong>{item.submittedAt}</strong></span>
                {isApproved && <span>Approved by: <strong style={{ color: '#15803d' }}>{item.approvedBy}</strong> ({item.approvedAt})</span>}
              </div>

              {/* Actions Footer */}
              {isPending && (
                <div className="director-approval-actions">
                  <div className="director-approval-actions-row">
                    <input
                      type="text"
                      placeholder="Optional remarks or notes for HOD..."
                      value={remarksMap[item.id] || ''}
                      onChange={(e) => setRemarksMap({ ...remarksMap, [item.id]: e.target.value })}
                      className="form-input director-approval-input"
                    />
                    <button
                      className="btn btn-primary director-btn-approve"
                      onClick={() => handleApprove(item.id)}
                    >
                      <Check size={15} /> Approve Framework
                    </button>
                    <button
                      className="btn btn-danger director-btn-sendback"
                      onClick={() => handleSendBack(item.id)}
                    >
                      <XCircle size={15} /> Send Back
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
