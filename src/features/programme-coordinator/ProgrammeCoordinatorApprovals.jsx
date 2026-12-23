import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Clock, FileText, History, RefreshCw, Send, X, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademic } from '../../context/AcademicContext';
import apiClient from '../../api/client';
import OutcomesManagement from '../outcomes/OutcomesManagement';
import AttainmentConfig from '../configuration/AttainmentConfig';
import CourseATR from '../atr/CourseATR';
import './programme-coordinator.css';

const surface = {
  background: 'var(--surface-card)',
  border: '1px solid var(--border-glass)',
  borderRadius: 'var(--radius-xl)',
  backdropFilter: 'var(--glass-blur)',
  WebkitBackdropFilter: 'var(--glass-webkit-blur)',
  boxShadow: 'var(--shadow-card)',
};
const unwrap = (response) => response?.data?.data ?? response?.data ?? response;
const list = (response) => Array.isArray(unwrap(response)) ? unwrap(response) : [];
const statusColor = (status) => {
  if (status === 'APPROVED') return ['#f0fdf4', '#15803d'];
  if (status === 'REVISION_REQUESTED' || status === 'REJECTED') return ['#fef2f2', '#b91c1c'];
  return ['#fffbeb', '#a16207'];
};

export default function ProgrammeCoordinatorApprovals() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, role } = useAuth();
  const { programmeId = null, loadCoordinatorProgrammeBatches = () => Promise.resolve([]) } = useAcademic();
  const profileScopeKey = [
    user?.email ?? 'current-user',
    role ?? user?.activeRole ?? '',
    user?.schoolId ?? '',
    user?.departmentId ?? '',
    programmeId ?? user?.masterProgrammeId ?? '',
  ].join(':');
  const [programmeBatchCourses, setProgrammeBatchCourses] = useState([]);
  const [programmeBatches, setProgrammeBatches] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState(() => sessionStorage.getItem(`nba_pc_approvals_batch:${profileScopeKey}`) ?? '');
  const [queueTab, setQueueTab] = useState(() => searchParams.get('queue') === 'REVIEWED' ? 'REVIEWED' : 'PENDING');
  const [approvals, setApprovals] = useState([]);
  const [selectedId, setSelectedId] = useState(() => searchParams.get('approvalId'));
  const [selectedCourseId, setSelectedCourseId] = useState(null);
  const [details, setDetails] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [remarks, setRemarks] = useState('');
  const requestedScope = useRef(null);
  const queueRequestRef = useRef(0);
  const workspaceRequestRef = useRef(0);
  // `useSearchParams` updates on the following render. Keep a short-lived
  // guard so the URL-sync effect cannot restore the just-closed workspace
  // from the previous render's approvalId.
  const isClosingApprovalRef = useRef(false);

  useEffect(() => {
    if (selectedBatchId) sessionStorage.setItem(`nba_pc_approvals_batch:${profileScopeKey}`, selectedBatchId);
  }, [profileScopeKey, selectedBatchId]);

  const openApproval = (approvalId, courseId = null) => {
    workspaceRequestRef.current += 1;
    isClosingApprovalRef.current = false;
    setError('');
    // Clearing the current workspace here makes the page fall back to the
    // inbox until the next tab's details request returns. Keep it only for a
    // genuinely different course; in-course tab changes already have the
    // complete workspace payload.
    if (courseId && String(courseId) !== String(selectedCourseId)) setDetails(null);
    if (courseId) setSelectedCourseId(courseId);
    setSelectedId(approvalId);
    setSearchParams({ approvalId, queue: queueTab });
  };

  const selectWorkspaceTab = (item) => {
    const approvalId = item.approvalRequestId ?? item.id;
    if (!approvalId) return;
    workspaceRequestRef.current += 1;
    isClosingApprovalRef.current = false;
    setError('');
    setSelectedId(approvalId);
    // Preserve the loaded course workspace while the API refreshes the
    // selected item's metadata. This prevents the tab bar from unmounting
    // and avoids the brief return to the Pending inbox on the first click.
    setDetails((current) => current ? {
      ...current,
      ...item,
      id: approvalId,
      programmeBatchCourseId: current.programmeBatchCourseId,
      programmeBatchCourse: current.programmeBatchCourse,
      workspaceApprovalItems: current.workspaceApprovalItems,
    } : current);
    setSearchParams({ approvalId, queue: queueTab }, { replace: true });
  };

  const closeApproval = () => {
    workspaceRequestRef.current += 1;
    isClosingApprovalRef.current = true;
    setSelectedId(null);
    setSelectedCourseId(null);
    setDetails(null);
    setHistory([]);
    setError('');
    setSearchParams({ queue: queueTab });
  };

  const loadQueue = useCallback(async ({ reloadCourses = false, programmeBatchId: requestedBatchId = null, queue = queueTab } = {}) => {
    if (!user?.email) return;
    const requestId = ++queueRequestRef.current;
    setLoading(true);
    setError('');
    try {
      let courses = programmeBatchCourses;
      let coordinatorBatches = programmeBatches;
      if (reloadCourses || courses.length === 0) {
        const batches = await loadCoordinatorProgrammeBatches(user.email, programmeId);
        coordinatorBatches = batches || [];
        setProgrammeBatches(batches || []);
        setSelectedBatchId((current) => (batches || []).some((batch) => String(batch.id) === String(current)) ? current : String(batches?.[0]?.id ?? ''));
        const courseGroups = await Promise.all((batches || []).map(async (batch) => {
          const programmeBatchId = batch.programmeBatchId ?? batch.id;
          if (!programmeBatchId) return [];
          const response = await apiClient.get('/academic/programme-batch-courses', {
            params: { programmeBatchId },
          });
          return list(response).map((course) => ({ ...course, programmeBatchId: course.programmeBatchId ?? programmeBatchId, batchName: batch.name }));
        }));
        courses = courseGroups.flat();
        setProgrammeBatchCourses(courses);
      }

      const activeBatchId = requestedBatchId || selectedBatchId || String((coordinatorBatches || [])[0]?.id ?? '');
      if (!activeBatchId) {
        if (queueRequestRef.current === requestId) setApprovals([]);
        return;
      }

      // Each tab uses its dedicated programme-batch approval API. The
      // reviewed endpoint returns the course cards and reviewed item metadata.
      const approvalResponse = queue === 'REVIEWED'
        ? await apiClient.get('/approvals/reviewed', { params: { programmeBatchId: activeBatchId } })
        : await apiClient.get('/approvals/pending', { params: { programmeBatchId: activeBatchId } });
      const flattenInbox = (response) => {
        const inbox = unwrap(response) ?? {};
        return (inbox.courses ?? []).flatMap((course) => (course.approvalItems ?? []).map((item) => ({
          ...item,
          id: item.approvalRequestId,
          programmeBatchCourseId: course.programmeBatchCourseId,
          programmeBatchId: inbox.programmeBatchId,
          batchName: inbox.programmeBatchName,
          courseCode: course.courseCode,
          courseName: course.courseName,
          semester: course.semester,
          submittedBy: course.submittedBy?.name ?? course.submittedBy?.email,
          submittedAt: course.latestSubmittedAt,
        })));
      };
      const requests = flattenInbox(approvalResponse);
      if (queueRequestRef.current === requestId) {
        setProgrammeBatchCourses((current) => {
          const fromInbox = requests.map((item) => ({ ...item, id: item.programmeBatchCourseId }));
          return [...new Map([...current, ...fromInbox].map((item) => [item.programmeBatchCourseId ?? item.id, item])).values()];
        });
        setApprovals(requests);
      }
    } catch (err) {
      if (queueRequestRef.current === requestId) {
        setError(err?.response?.data?.message || err?.message || 'Unable to load approval requests.');
      }
    } finally {
      if (queueRequestRef.current === requestId) setLoading(false);
    }
  }, [loadCoordinatorProgrammeBatches, programmeBatchCourses, programmeBatches, programmeId, queueTab, selectedBatchId, user?.email]);

  useEffect(() => {
    if (!user?.email || !programmeId || requestedScope.current === profileScopeKey) return;
    requestedScope.current = profileScopeKey;
    const savedBatch = sessionStorage.getItem(`nba_pc_approvals_batch:${profileScopeKey}`) ?? '';
    setSelectedBatchId(savedBatch);
    setProgrammeBatchCourses([]);
    setSelectedId(null);
    setDetails(null);
    setHistory([]);
    loadQueue({ reloadCourses: true, programmeBatchId: savedBatch || undefined });
  }, [loadQueue, profileScopeKey, user?.email]);

  useEffect(() => {
    const approvalId = searchParams.get('approvalId');
    const requestedQueue = searchParams.get('queue');
    if (isClosingApprovalRef.current) {
      // Wait until React Router has applied the URL without approvalId. On
      // the intermediate render the old query string is still visible.
      if (!approvalId) isClosingApprovalRef.current = false;
      return;
    }
    if (requestedQueue === 'PENDING' || requestedQueue === 'REVIEWED') {
      if (requestedQueue !== queueTab) {
        setError('');
        setQueueTab(requestedQueue);
      }
    }
    if (approvalId && approvalId !== selectedId) {
      setSelectedId(approvalId);
    } else if (!approvalId && selectedId) {
      setSelectedId(null);
      setSelectedCourseId(null);
      setDetails(null);
      setError('');
    }
  }, [queueTab, searchParams, selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    const requestVersion = workspaceRequestRef.current;
    let active = true;
    const selectedRequest = approvals.find((item) => item.id === selectedId);
    const courseId = selectedRequest?.programmeBatchCourseId ?? selectedCourseId;
    if (!courseId) return undefined;
    apiClient.get(`/approvals/programme-batch-courses/${courseId}`).then((response) => {
      if (!active || workspaceRequestRef.current !== requestVersion) return;
      const workspace = unwrap(response) ?? {};
      const approval = (workspace.approvalItems ?? []).find((item) => item.approvalRequestId === selectedId) ?? {};
      setDetails({ ...selectedRequest, ...approval, id: approval.approvalRequestId ?? selectedId, programmeBatchCourseId: courseId, programmeBatchCourse: workspace.programmeBatchCourse, workspaceApprovalItems: workspace.approvalItems ?? [] });
      setRemarks('');
    }).catch((err) => {
      console.warn('Unable to load approval details for workspace:', err);
    });
    return () => { active = false; };
  }, [approvals, selectedCourseId, selectedId]);

  // The approval inbox supplies the request ID. Use the resource-specific
  // APIs for the authoritative status and read-only submitted content.
  useEffect(() => {
    const selectedApproval = details?.id === selectedId ? details : approvals.find((item) => item.id === selectedId);
    const courseId = selectedApproval?.programmeBatchCourseId;
    if (!courseId || !selectedApproval?.type) return undefined;
    const detailByType = {
      COURSE_OUTCOMES_TARGETS: { content: `/academic/programme-batch-courses/${courseId}/outcomes`, key: `co-${courseId}` },
      CO_DEFINITION: { content: `/academic/programme-batch-courses/${courseId}/outcomes`, key: `co-${courseId}` },
      ATTAINMENT_SETTINGS: { content: `/attainment/config/${courseId}`, key: courseId },
      ATTAINMENT_CONFIGURATION: { content: `/attainment/config/${courseId}`, key: courseId },
      COURSE_ATR: { content: `/atr/course/${courseId}`, key: `atr-course-${courseId}` },
    }[selectedApproval.type];
    if (!detailByType) return undefined;
    let active = true;
    const requestVersion = workspaceRequestRef.current;
    Promise.all([
      apiClient.get(detailByType.content).catch(() => null),
      apiClient.get('/approvals/verification-status', { params: { key: detailByType.key } }).catch(() => null),
    ]).then(([contentResponse, statusResponse]) => {
      if (!active || workspaceRequestRef.current !== requestVersion) return;
      const status = unwrap(statusResponse) ?? {};
      setDetails((current) => current?.id === selectedApproval.id ? {
        ...current,
        submissionContent: contentResponse ? unwrap(contentResponse) : current.submissionContent,
        remarks: status.remarks ?? current.remarks,
      } : current);
    }).catch((err) => {
      console.warn('Unable to load optional approval preview content:', err);
    });
    return () => { active = false; };
  }, [approvals, details?.id, details?.programmeBatchCourseId, details?.type, selectedId]);

  const applyAction = async (action) => {
    const targetId = details?.id || selected?.id || selectedId;
    if (!targetId) return;
    if (action === 'REQUEST_REVISION' && !remarks.trim()) {
      setError('Enter a reason before requesting a revision.');
      return;
    }
    setActionLoading(true);
    setError('');
    try {
      const reviewer = {
        actorName: user?.name ?? user?.username ?? user?.email ?? 'Programme Coordinator',
        actorRole: role ?? 'PROGRAMME_COORDINATOR',
      };
      if (action === 'APPROVE') {
        await apiClient.post(`/approvals/${targetId}/approve`, reviewer);
      } else {
        await apiClient.post(`/approvals/${targetId}/request-revision`, { reason: remarks, ...reviewer });
      }
      const nextStatus = action === 'APPROVE' ? 'APPROVED' : 'REVISION_REQUESTED';
      // Keep the coordinator in this course workspace so its other approval
      // tabs remain available after reviewing the current submission.
      setDetails((current) => {
        const base = current || selected || {};
        return {
          ...base,
          id: targetId,
          status: nextStatus,
          workspaceApprovalItems: (base.workspaceApprovalItems ?? []).map((item) => (
            (item.approvalRequestId ?? item.id) === targetId ? { ...item, status: nextStatus } : item
          )),
        };
      });
      setApprovals((prev) => prev.map((item) => (
        item.id === targetId ? { ...item, status: nextStatus } : item
      )));
      setRemarks('');
      await loadQueue();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to update this approval.');
    } finally {
      setActionLoading(false);
    }
  };

  const selected = details?.id === selectedId ? details : approvals.find((item) => item.id === selectedId);
  const normalizedStatus = (item) => String(item?.status || '').trim().toUpperCase();
  const isPending = (item) => {
    const s = normalizedStatus(item);
    return !s || s === 'PENDING' || s === 'SUBMITTED' || s === 'PENDING_APPROVAL';
  };
  const isApproved = (item) => {
    const s = normalizedStatus(item);
    return s === 'APPROVED' || s === 'VERIFIED';
  };
  const isRevisionRequested = (item) => {
    const s = normalizedStatus(item);
    return s === 'REVISION_REQUESTED' || s === 'NEEDS_REVISION' || s === 'REJECTED';
  };
  const scopedApprovals = approvals.filter((item) => {
    if (!selectedBatchId) return false;
    const course = programmeBatchCourses.find((candidate) => String(candidate.programmeBatchCourseId ?? candidate.id) === String(item.programmeBatchCourseId));
    return String(course?.programmeBatchId) === String(selectedBatchId);
  });
  const visibleApprovals = scopedApprovals.filter((item) => queueTab === 'PENDING' ? isPending(item) : !isPending(item));
  const courseGroups = Object.values(visibleApprovals.reduce((groups, item) => {
    const courseId = item.programmeBatchCourseId ?? item.courseOfferingId ?? item.id;
    if (!groups[courseId]) {
      const course = programmeBatchCourses.find((candidate) => String(candidate.programmeBatchCourseId ?? candidate.id) === String(courseId)) || {};
      groups[courseId] = { id: courseId, course, requests: [] };
    }
    groups[courseId].requests.push(item);
    return groups;
  }, {}));
  const selectedGroup = selected ? courseGroups.find((group) => group.requests.some((item) => item.id === selected.id))
    || { id: selected.programmeBatchCourseId, course: programmeBatchCourses.find((course) => String(course.programmeBatchCourseId ?? course.id) === String(selected.programmeBatchCourseId)) || {}, requests: [selected] }
    : null;
  const approvalLabels = {
    ATTAINMENT_SETTINGS: 'Attainment Settings',
    ATTAINMENT_CONFIGURATION: 'Attainment Settings',
    COURSE_OUTCOMES_TARGETS: 'Course Outcomes & Targets',
    CO_DEFINITION: 'Course Outcomes & Targets',
    COURSE_ATR: 'Course ATR',
  };
  const pendingCount = scopedApprovals.filter(isPending).length;
  const workspaceSource = (details?.workspaceApprovalItems ?? [selected].filter(Boolean)).filter((item) => {
    const s = normalizedStatus(item);
    return (item.approvalRequestId ?? item.id) === selectedId || (s !== 'DRAFT' && s !== 'NONE');
  });
  // Queue tabs only control the inbox; the course workspace exposes every
  // submitted/reviewed approval type for the selected course.
  const workspaceTabs = workspaceSource;
  const visibleWorkspaceTabs = workspaceTabs.length > 0 ? workspaceTabs : [selected].filter(Boolean);

  // A URL can retain an approvalId while its pending/reviewed list is being
  // refreshed. Stay on the selected tab until the item is available instead
  // of replacing the list with a blocking workspace-loading screen.
  useEffect(() => {
    if (!selectedId || loading || selected || selectedCourseId) return;
    setSelectedId(null);
    setDetails(null);
    setSearchParams({ queue: queueTab }, { replace: true });
  }, [loading, queueTab, selected, selectedCourseId, selectedId, setSearchParams]);

  if (selectedId && selected) {
    return (
      <div className="animated-page pc-approvals-page-layout">
        <button type="button" onClick={closeApproval} className="pc-back-btn">
          <ArrowLeft size={15} /> Back to approvals
        </button>
        <>
          <div className="pc-surface-card pc-workspace-header">
            <div>
              <div className="pc-workspace-eyebrow">
                Programme Coordinator · Read-only Review
              </div>
              <h2 className="pc-workspace-title">
                {approvalLabels[selected.type] ?? selected.title ?? 'Course Submission'}
              </h2>
              <p className="pc-workspace-subtitle">
                {selected.courseCode ?? selectedGroup?.course?.courseCode ?? '—'} · {selected.courseName ?? selectedGroup?.course?.courseName ?? 'Programme-Batch Course'} · Semester {selected.semester ?? selectedGroup?.course?.semester ?? '—'}
              </p>
            </div>
            {!isPending(selected) && (() => {
              const [bg, color] = statusColor(selected.status);
              return <span style={{ color, background: bg, padding: '6px 10px', borderRadius: 6, fontWeight: 800, fontSize: 12 }}>{selected.status}</span>;
            })()}
          </div>
          <div className="pc-surface-card pc-workspace-tabs">
            {visibleWorkspaceTabs.map((item) => {
              const itemId = item.approvalRequestId ?? item.id;
              const isActive = itemId === selectedId;
              return (
                <button
                  key={itemId}
                  type="button"
                  onClick={() => selectWorkspaceTab(item)}
                  className={`pc-workspace-tab-btn ${isActive ? 'active' : ''}`}
                >
                  {approvalLabels[item.type] ?? item.type}
                </button>
              );
            })}
          </div>
          {['COURSE_ATR'].includes(selected.type) && ['APPROVED', 'VERIFIED'].includes(selected.status) && (
            <div className="pc-alert-box-approved">
              <strong style={{ fontSize: 13.5 }}>✓ Course ATR Approved by {selected.reviewedBy?.name ?? selected.reviewedBy ?? 'Programme Coordinator'}</strong>
              <div style={{ marginTop: 4, fontSize: 12.5 }}>The Programme-Batch-Course ATR has been reviewed and approved.</div>
            </div>
          )}
          {['COURSE_ATR'].includes(selected.type) && ['REVISION_REQUESTED', 'REJECTED'].includes(selected.status) && (
            <div className="pc-alert-box-revision">
              <strong style={{ fontSize: 13.5 }}>⚠ Revision Requested by {selected.reviewedBy?.name ?? selected.reviewedBy ?? 'Programme Coordinator'}</strong>
              <div style={{ marginTop: 4, fontSize: 12.5 }}>{selected.revisionReason || 'Please revise the submitted content as per the coordinator feedback.'}</div>
            </div>
          )}
          <div style={{ marginBottom: 16 }}>
            {['ATTAINMENT_SETTINGS', 'ATTAINMENT_CONFIGURATION'].includes(selected.type) ? (
              <AttainmentConfig
                hideHeader
                readOnly
                suppressPendingMessage
                reviewCourseId={selected.programmeBatchCourseId}
                initialConfig={selected.submissionContent}
              />
            ) : ['COURSE_OUTCOMES_TARGETS', 'CO_DEFINITION'].includes(selected.type) ? (
              <OutcomesManagement
                hideHeader
                hideFooter
                readOnly
                suppressPendingMessage
                reviewCourseId={selected.programmeBatchCourseId}
              />
            ) : (
              <CourseATR
                hideHeader
                hideFooter
                readOnly
                suppressPendingMessage
                courseId={selected.programmeBatchCourseId}
              />
            )}
          </div>
          <div className="pc-surface-card pc-remarks-card">
            <div className="pc-remarks-meta">
              Submitted by: <strong>{selected.submittedBy || 'Course Coordinator'}</strong><br />
              Submitted on: {selected.submittedAt || selected.createdAt || '—'}
            </div>
            {(isPending(selected) || isApproved(selected) || isRevisionRequested(selected)) && (
              <>
                {(isPending(selected) || isApproved(selected)) && (
                  <textarea
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Reason required when requesting a revision"
                    className="pc-remarks-textarea"
                  />
                )}
                <div className="pc-decision-actions-row">
                  {(isPending(selected) || isRevisionRequested(selected)) && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => applyAction('APPROVE')}
                      className="pc-action-btn-approve"
                    >
                      <Check size={14} /> {isRevisionRequested(selected) ? 'Approve Revision' : 'Approve'}
                    </button>
                  )}
                  {(isPending(selected) || isApproved(selected)) && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => applyAction('REQUEST_REVISION')}
                      className="pc-action-btn-revision"
                    >
                      <Send size={14} /> Request Revision
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </>
      </div>
    );
  }

  return (
    <div className="animated-page pc-approvals-page-layout">
      <div className="pc-surface-card pc-inbox-header">
        <div>
          <div className="pc-inbox-header-eyebrow">Programme Coordinator · Approvals</div>
          <h2 className="pc-inbox-header-title">Course Submission Approvals</h2>
          <p className="pc-inbox-header-subtitle">{programmeBatchCourses.length} programme-batch course(s) in your assigned batch scope</p>
        </div>
        <button
          type="button"
          onClick={() => loadQueue({ reloadCourses: true })}
          disabled={loading}
          className="pc-refresh-btn"
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>
      {error && (
        <div style={{ marginBottom: '14px', padding: '10px 14px', color: '#b91c1c', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', fontSize: '13px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#b91c1c', fontSize: '14px', fontWeight: 'bold', padding: '0 4px', lineHeight: 1 }} title="Dismiss">✕</button>
        </div>
      )}
      <div className="pc-surface-card pc-filter-bar">
        <label className="pc-filter-label">Programme Batch</label>
        <select
          value={selectedBatchId}
          onChange={(event) => {
            const nextBatchId = event.target.value;
            workspaceRequestRef.current += 1;
            setError('');
            setSelectedBatchId(nextBatchId);
            setSelectedId(null);
            setSelectedCourseId(null);
            setDetails(null);
            loadQueue({ programmeBatchId: nextBatchId, queue: queueTab });
          }}
          className="pc-filter-select"
        >
          {programmeBatches.map((batch) => (
            <option key={batch.id} value={batch.id}>{batch.name}</option>
          ))}
        </select>
        <div className="pc-filter-tabs">
          {['PENDING', 'REVIEWED'].map((tab) => {
            const isActive = queueTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  workspaceRequestRef.current += 1;
                  setError('');
                  setQueueTab(tab);
                  setSelectedId(null);
                  setSelectedCourseId(null);
                  setDetails(null);
                  setSearchParams({ queue: tab });
                  loadQueue({ programmeBatchId: selectedBatchId, queue: tab });
                }}
                className={`pc-filter-tab-btn ${isActive ? 'active' : ''}`}
              >
                {tab === 'PENDING' ? `Pending (${pendingCount})` : 'Reviewed'}
              </button>
            );
          })}
        </div>
      </div>
      <div className="pc-surface-card pc-inbox-list">
        <div className="pc-inbox-list-header">
          <Clock size={15} style={{ verticalAlign: '-2px', marginRight: 6 }} />
          {queueTab === 'PENDING' ? `${pendingCount} pending request(s)` : 'Reviewed submissions'}
        </div>
        {loading ? (
          <div style={{ padding: 28, color: 'var(--text-muted)' }}>Loading programme-batch courses and approval requests…</div>
        ) : courseGroups.length === 0 ? (
          <div style={{ padding: 28, color: 'var(--text-muted)' }}>No {queueTab.toLowerCase()} approval requests for this programme batch.</div>
        ) : (
          courseGroups.map((group) => (
            <button
              key={group.id}
              type="button"
              onClick={() => openApproval(group.requests[0].id, group.id)}
              className="pc-inbox-group-btn"
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <strong className="pc-inbox-group-title">
                    {group.course.courseName ?? group.course.name ?? 'Programme-Batch Course'}
                  </strong>
                  <div className="pc-inbox-group-meta">
                    {group.course.courseCode ?? '—'} · Semester {group.course.semester ?? '—'}
                  </div>
                </div>
                <ChevronRight size={17} color="var(--brand-primary)" />
              </div>
              <div className="pc-inbox-badge-list">
                {group.requests.map((item) => (
                  <span key={item.id} className="pc-inbox-badge">
                    {approvalLabels[item.type] ?? item.title ?? item.type}
                  </span>
                ))}
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
