import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Save, CheckCircle2, Clock, ShieldCheck, History, Printer, ChevronDown, AlertCircle, Lock, Send } from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import { useAuth } from '../../context/AuthContext';
import { useAttainment } from '../../context/attainment';
import RequestRevisionCard from '../../components/common/RequestRevisionCard';
import { reportsApi } from '../../api/reports';
import { openReportPdf } from '../../utils/reportDownload';
import { sortOutcomes } from '../../utils/outcomeOrder';
import { getErrorMessage } from '../../utils/errorMessage';
import './atr.css';

// ── Style tokens ─────────────────────────────────────────────────────────────
const accent     = 'var(--brand-primary)';
const EMPTY_OBJECT = {};
const EMPTY_ARRAY = [];
const atrSignature = (outcomes = []) => JSON.stringify(outcomes.map((item) => ({
  code: item.code,
  statement: item.statement ?? '',
  target: item.target ?? null,
  actual: item.actual ?? null,
  pct: item.pct ?? null,
  remark: item.remark ?? '',
  actions: (item.actions ?? []).filter(Boolean),
})));

export default function CourseATR({ hideHeader = false, showHistoryProp, readOnly = false, courseId, batchId = null, showAssignedCourseSelector = false, showCourseSelector = true, showHeaderActions = true, assignedOfferings = [], onSelectOffering = () => {}, selectorDisabled = false, suppressPendingMessage = false, saveRef = null }) {
  const navigate = useNavigate();
  const { role, user } = useAuth();
  const {
    courses = [],
    availableCourses = [],
    selectedCourse,
    selectedCourseOffering,
    courseOfferingId,
    selectCourseOffering = () => {},
    loadAssignedCourseOfferings = () => Promise.resolve([]),
    activeCOs = [],
    setCourseId = () => {},
    academicYear    = '2025-26',
    batchId: contextBatchId = null,
    selectedBatch,
    semestersStatusOverview = {},
    loadSemestersStatusOverview = () => Promise.resolve([]),
    courseAtrStore  = {},
    updateCourseAtrData          = () => {},
    courseVerificationStore      = {},
    updateCourseVerificationStatus = () => {},
    loadProgrammeBatchCourseApprovalStatus = () => Promise.resolve(null),
  } = useAcademic();
  const {
    courseATR: apiCourseAtr = null,
    loadCourseATR = () => Promise.resolve(null),
    loadPreviousYearCourseATR = () => Promise.resolve(null),
    saveCourseATR = () => Promise.resolve(null),
    submitCourseATR = () => Promise.resolve(null),
  } = useAttainment();

  const isCourseCoordinator = role === 'FACULTY' || role === 'COURSE_COORDINATOR';
  const isCoordinator  = role === 'PROGRAMME_COORDINATOR' || role === 'DIRECTOR' || role === 'IQAC';

  const [savedSignature, setSavedSignature] = useState(null);
  const [showHistory, setShowHistory] = useState(showHistoryProp ?? false);
  const [reportDownloadError, setReportDownloadError] = useState('');
  const [previousYearAtr, setPreviousYearAtr] = useState(null);
  const [previousYearLoadState, setPreviousYearLoadState] = useState('idle');
  const [isSubmittingForReview, setIsSubmittingForReview] = useState(false);
  const [submittedForReview, setSubmittedForReview] = useState(false);


  useEffect(() => {
    const targetBatchId = batchId ?? contextBatchId ?? selectedBatch?.id;
    if (!isCourseCoordinator || !user?.email || !targetBatchId) return;
    let isCurrent = true;
    loadAssignedCourseOfferings(user, targetBatchId).then((offerings) => {
      if (!isCurrent) return;
      const selectedStillAssigned = (offerings ?? []).some(
        (offering) => String(offering.id) === String(courseOfferingId)
      );
      if (!selectedStillAssigned && offerings?.[0]) selectCourseOffering(offerings[0]);
    }).catch(() => {});
    return () => { isCurrent = false; };
  }, [batchId, courseOfferingId, isCourseCoordinator, loadAssignedCourseOfferings, selectCourseOffering, selectedBatch?.id, user]);

  useEffect(() => {
    // Saving applies to one programme-batch course only.
    setSavedSignature(null);
    setSubmittedForReview(false);
  }, [courseOfferingId]);

  const allCourses = availableCourses.length > 0 ? availableCourses : courses;
  const currentCourse = courseId
    ? allCourses.find((c) => c.id === courseId) || selectedCourse
    : selectedCourseOffering || selectedCourse;

  // All Course ATR API operations are scoped to the selected programme-batch
  // programme-batch course ID.
  const activeCourseId = courseId
    ?? selectedCourseOffering?.programmeBatchCourseId
    ?? courseOfferingId
    ?? currentCourse?.id
    ?? selectedCourse?.id
    ?? null;

  const targetBatchId = batchId ?? contextBatchId ?? selectedCourseOffering?.programmeBatchId ?? selectedBatch?.id ?? null;
  const activeSemester = Number(selectedCourseOffering?.semester ?? currentCourse?.semester);
  const activeSemesterState = (semestersStatusOverview[targetBatchId] ?? []).find(
    (item) => Number(item.semester) === activeSemester
  );
  const isSemesterCompleted = String(activeSemesterState?.status ?? '').toUpperCase() === 'COMPLETED'
    || activeSemesterState?.isCompleted === true;
  const atrWaitingForSemesterCompletion = isCourseCoordinator && Boolean(activeCourseId) && !isSemesterCompleted;

  useEffect(() => {
    if (!isCourseCoordinator || !targetBatchId) return;
    loadSemestersStatusOverview(targetBatchId).catch(() => {});
  }, [isCourseCoordinator, loadSemestersStatusOverview, targetBatchId]);

  useEffect(() => {
    if (showHistoryProp !== undefined) setShowHistory(showHistoryProp);
  }, [showHistoryProp]);

  useEffect(() => {
    if (!showHistory || !activeCourseId) return;
    let isCurrent = true;
    setPreviousYearLoadState('loading');
    setPreviousYearAtr(null);

    loadPreviousYearCourseATR(activeCourseId)
      .then((atr) => {
        if (!isCurrent) return;
        setPreviousYearAtr(atr);
        setPreviousYearLoadState(atr ? 'loaded' : 'empty');
      })
      .catch(() => {
        if (isCurrent) setPreviousYearLoadState('error');
      });

    return () => { isCurrent = false; };
  }, [activeCourseId, loadPreviousYearCourseATR, showHistory]);
  const apiOutcomes = useMemo(
    () => sortOutcomes(Array.isArray(apiCourseAtr?.outcomes) ? apiCourseAtr.outcomes : EMPTY_ARRAY),
    [apiCourseAtr?.outcomes]
  );
  const activeCOsSignature = JSON.stringify(activeCOs);
  const currentCourseCOsSignature = JSON.stringify(currentCourse?.courseOutcomes);
  const courseOutcomes = useMemo(() => {
    if (apiOutcomes.length > 0) return apiOutcomes;
    return sortOutcomes(activeCOs.length > 0 ? activeCOs : (currentCourse?.courseOutcomes || EMPTY_ARRAY));
  }, [activeCOs, activeCOsSignature, apiOutcomes, currentCourseCOsSignature, currentCourse?.courseOutcomes]);

  // Context stores can legitimately be null before their first load. Normalize
  // them before looking up the selected programme-batch-course ID.
  const verificationStore = courseVerificationStore ?? EMPTY_OBJECT;
  const atrDraftStore = courseAtrStore ?? EMPTY_OBJECT;
  const verificationData = (activeCourseId && verificationStore[activeCourseId]) || {};
  const approvalAtrStatus = verificationData.atrStatus;
  const atrStatus = approvalAtrStatus && approvalAtrStatus !== 'DRAFT'
    ? approvalAtrStatus
    : (apiCourseAtr?.status || 'DRAFT');
  const atrRemarks = verificationData.atrRemarks || apiCourseAtr?.verificationComments || '';
  const verifiedBy = verificationData.atrReviewer || apiCourseAtr?.verifiedBy || verificationData.verifiedBy || 'Programme Coordinator';

  const isApproved = atrStatus === 'VERIFIED' || atrStatus === 'APPROVED';
  const isRevision = atrStatus === 'REJECTED' || atrStatus === 'REVISION_REQUESTED' || atrStatus === 'NEEDS_REVISION';
  const isSubmitted = submittedForReview || ['PENDING', 'SUBMITTED', 'PENDING_APPROVAL', 'SUBMITTED_FOR_VERIFICATION'].includes(atrStatus);

  // Build ATR list from COs
  const buildList = useCallback(() => {
    const savedValue = (activeCourseId && atrDraftStore[activeCourseId]) || EMPTY_ARRAY;
    const saved = Array.isArray(savedValue) ? savedValue : EMPTY_ARRAY;
    const savedMap = new Map(saved.map((i) => [i.code, i]));
    if (courseOutcomes.length === 0) return saved;
    return courseOutcomes.map((co) => {
      const code = co.outcomeCode ?? co.code;
      const ex     = savedMap.get(code);
      const target = Number(ex?.target ?? co.targetLevel ?? 2.50);
      const rawActual = ex?.actual ?? co.attainmentLevel ?? co.attainment ?? null;
      const actual = rawActual == null || rawActual === '' ? null : Number(rawActual);
      const pct    = Number(ex?.pct ?? co.achievementPercentage ?? (actual !== null ? ((actual / target) * 100) : 0));
      const met    = actual !== null && actual >= target;
      return {
        code, statement: co.outcomeStatement ?? co.statement ?? '', target, actual, pct, met,
        remark: met ? '' : (ex?.remark ?? co.observation ?? ''),
        // Actions are official ATR data. Never fabricate suggestions or turn
        // an observation into an action when the API has not supplied one.
        actions: ex?.actions?.length ? ex.actions : (co.actions?.length ? co.actions : []),
      };
    });
  }, [activeCourseId, atrDraftStore, courseOutcomes]);

  const [coList, setCoList] = useState(buildList);
  useEffect(() => {
    setCoList(buildList());
  }, [buildList]);

  useEffect(() => {
    if (activeCourseId) {
      loadCourseATR(activeCourseId).catch(() => {});
      loadProgrammeBatchCourseApprovalStatus(activeCourseId).catch(() => {});
    }
  }, [activeCourseId, loadCourseATR, loadProgrammeBatchCourseApprovalStatus]);

  useEffect(() => {
    if (!apiCourseAtr?.outcomes) return;
    setCoList(sortOutcomes(apiCourseAtr.outcomes).map((outcome) => {
      const target = Number(outcome.targetLevel) || 0;
      const actual = Number(outcome.attainmentLevel) || 0;
      return {
        code: outcome.outcomeCode,
        statement: outcome.outcomeStatement ?? '',
        target,
        actual,
        pct: Number(outcome.achievementPercentage) || (target ? Number(((actual / target) * 100).toFixed(2)) : 0),
        met: actual >= target,
        remark: actual >= target ? '' : (outcome.observation ?? ''),
        actions: outcome.actions?.length ? outcome.actions : [],
      };
    }));
  }, [apiCourseAtr]);

  const reportStatus = atrStatus;
  const locked       = readOnly || isApproved || isSubmitted || atrWaitingForSemesterCompletion || role === 'PROGRAMME_COORDINATOR' || role === 'DIRECTOR' || role === 'IQAC';
  const currentSignature = atrSignature(coList);
  const isSaved = savedSignature !== null && savedSignature === currentSignature;

  // ── Handlers ──────────────────────────────────────────────────────────────
  const createAtrPayload = () => ({
    reportType: 'COURSE_ATR',
    courseOffering: { id: activeCourseId },
    status: 'DRAFT',
    outcomes: coList.map((item) => ({
      outcomeCode: item.code,
      outcomeStatement: item.statement,
      targetLevel: Number(item.target),
      attainmentLevel: item.actual == null ? null : Number(item.actual),
      achievementPercentage: Number(item.pct),
      observation: item.met ? '' : item.remark,
      actions: item.actions.filter(Boolean),
    })),
  });

  const handleSaveATR = async ({ silent = false } = {}) => {
    if (locked) return true;
    if (!activeCourseId) {
      if (!silent) alert('Select an assigned programme-batch course before saving the Course ATR.');
      return false;
    }
    if (!coList.length) {
      if (!silent) alert('No Course Outcome data is available yet. Enter the required course data before saving the Course ATR.');
      return false;
    }
    try {
      await saveCourseATR(activeCourseId, createAtrPayload());
      setSavedSignature(currentSignature);
      if (!silent) alert('Course ATR saved successfully.');
      return true;
    } catch (error) {
      console.error('Failed to save Course ATR:', error);
      if (!silent) alert(getErrorMessage(error, 'Unable to save the Course ATR. Please try again.'));
      return false;
    }
  };

  useEffect(() => {
    if (saveRef) {
      saveRef.current = async () => {
        if (!isSaved && coList.length > 0 && activeCourseId && !locked) {
          return await handleSaveATR({ silent: true });
        }
        return true;
      };
    }
    return () => {
      if (saveRef) saveRef.current = null;
    };
  }, [activeCourseId, coList.length, handleSaveATR, isSaved, locked, saveRef]);

  const handleSaveSubmit = async () => {
    if (!activeCourseId) {
      alert('Select an assigned programme-batch course before submitting the Course ATR.');
      return;
    }
    if (!coList.length) {
      alert('No Course Outcome data is available yet. Enter the required course data before submitting the Course ATR.');
      return;
    }
    try {
      setIsSubmittingForReview(true);
      // Submit the freshly persisted report even if it was saved earlier.
      const saved = await handleSaveATR({ silent: true });
      if (!saved) return;
      await submitCourseATR(activeCourseId);
      // Reload the Course ATR and approval workspace from backend to load the correct status
      await Promise.allSettled([
        loadCourseATR(activeCourseId),
        loadProgrammeBatchCourseApprovalStatus(activeCourseId),
      ]);
      setSubmittedForReview(true);
      alert(`Course ATR for ${currentCourse?.courseCode || currentCourse?.code || 'this course'} has been submitted for review.`);
    } catch (error) {
      console.error('Failed to save Course ATR:', error);
      alert(getErrorMessage(error, 'Unable to save and submit the Course ATR. Please try again.'));
    } finally {
      setIsSubmittingForReview(false);
    }
  };
  const handleVerify = () => updateCourseVerificationStatus(activeCourseId, 'atrStatus', 'VERIFIED');

  const handleOfficialPrint = async () => {
    if (!activeCourseId) { setReportDownloadError('Select a course offering before printing the Course ATR.'); return; }
    setReportDownloadError('');
    try { openReportPdf(await reportsApi.downloadCourseAtrPdf(activeCourseId)); }
    catch (error) { setReportDownloadError(error?.response?.data?.message || 'Unable to open the official Course ATR PDF.'); }
  };

  const handleAddAction    = (i)        => setCoList((p) => p.map((c, idx) => idx === i ? { ...c, actions: [...c.actions, 'New corrective action...'] } : c));
  const handleUpdateAction = (i, j, v)  => setCoList((p) => p.map((c, idx) => { if (idx !== i) return c; const a = [...c.actions]; a[j] = v; return { ...c, actions: a }; }));
  const handleDeleteAction = (i, j)     => setCoList((p) => p.map((c, idx) => idx === i ? { ...c, actions: c.actions.filter((_, k) => k !== j) } : c));

  const metCount  = coList.filter((c) => c.met).length;
  const gapCount  = coList.length - metCount;
  const formatLevel = (value) => value == null || !Number.isFinite(Number(value))
    ? '—'
    : Number(value).toFixed(2);

  return (
    <div className="animated-page atr-page-container">

      {/* ── PAGE HEADER ───────────────────────────────────────────────────── */}
      {!hideHeader && (
        <div className="atr-header-card">
          <div className="atr-header-row-nowrap">
            <div>
              <h2 className="atr-header-title">
                Course ATR
              </h2>
            </div>

            <div className="atr-header-controls">
              {showAssignedCourseSelector && (
                <select
                  value={selectedCourseOffering?.id ?? ''}
                  onChange={(event) => onSelectOffering(event.target.value)}
                  disabled={selectorDisabled || assignedOfferings.length === 0}
                  className="atr-assigned-select"
                  style={{ cursor: selectorDisabled || assignedOfferings.length === 0 ? 'not-allowed' : 'pointer' }}
                >
                  {assignedOfferings.length === 0 ? <option value="">No courses assigned yet</option> : assignedOfferings.map((offering) => <option key={offering.id} value={offering.id}>{offering.courseCode ?? offering.code ?? 'Course'} — {offering.courseName ?? offering.name ?? 'Programme-Batch Course'} · Sem {offering.semester ?? '—'}</option>)}
                </select>
              )}
              {/* Course selector */}
              {showCourseSelector && !courseId && (
                <div className="atr-course-select-wrapper">
                  <select
                    value={activeCourseId}
                    onChange={(e) => setCourseId(e.target.value)}
                    className="atr-course-select"
                  >
                    {allCourses.map((c) => (
                      <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                    ))}
                  </select>
                  <ChevronDown size={12} className="atr-course-select-icon" />
                </div>
              )}

              {!locked ? (
                <>
                  <button onClick={handleSaveATR} className="atr-btn-save-outline">
                    <Save size={14} /> {isSaved ? 'Saved' : 'Save ATR'}
                  </button>
                  <button className="btn btn-primary atr-btn-submit" onClick={handleSaveSubmit} disabled={isSubmittingForReview}
                    style={{ cursor: isSubmittingForReview ? 'not-allowed' : 'pointer', opacity: isSubmittingForReview ? 0.65 : 1 }}>
                    <Send size={14} /> {isSubmittingForReview ? 'Submitting…' : 'Submit ATR for Review'}
                  </button>
                </>
              ) : (
                <span className="atr-locked-badge">
                  <Lock size={13} /> {atrWaitingForSemesterCompletion ? `Locked until Semester ${activeSemester || '—'} is completed` : isApproved ? 'Report Locked' : 'Submitted — Pending Review'}
                </span>
              )}
            </div>
          </div>

          {/* Action buttons below the title */}
          {showHeaderActions && (
            <div className="atr-sub-header-actions">
              <button onClick={() => setShowHistory((value) => !value)} className="atr-btn-secondary">
                <History size={13} /> {showHistory ? 'Hide Carry-Forward ATR' : 'View Carry-Forward ATR'}
              </button>
              <button onClick={handleOfficialPrint} className="atr-btn-secondary">
                <Printer size={13} /> Print
              </button>
              {reportDownloadError && <span className="atr-sub-header-error">{reportDownloadError}</span>}
            </div>
          )}
        </div>
      )}

      {atrWaitingForSemesterCompletion && (
        <div className="atr-alert-semester-wait">
          <strong>Course ATR is available after Semester {activeSemester || '—'} is marked completed.</strong> You can view the course data now, but save and submit actions remain disabled until then.
        </div>
      )}

      {hideHeader && !locked && (
        <div className="atr-header-actions-bar">
          <button onClick={handleSaveATR} className="atr-btn-save-outline-sm">
            <Save size={14} /> {isSaved ? 'Saved' : 'Save ATR'}
          </button>
          <button className="btn btn-primary atr-btn-submit-sm" onClick={handleSaveSubmit} disabled={isSubmittingForReview}
            style={{ cursor: isSubmittingForReview ? 'not-allowed' : 'pointer', opacity: isSubmittingForReview ? 0.65 : 1 }}>
            <Send size={14} /> {isSubmittingForReview ? 'Submitting…' : 'Submit ATR for Review'}
          </button>
        </div>
      )}

      {/* ── APPROVAL / REVISION / SUBMISSION STATUS BANNERS ──────────────── */}
      {!hideHeader && !showHistory && isRevision && (
        <RequestRevisionCard
          title={`Course ATR Revision Requested (${currentCourse?.code || 'Course'})`}
          requestedBy={verifiedBy}
          remarks={atrRemarks || 'Please review corrective actions and revise ATR details before resubmission.'}
          actionText="Please update observation notes or action plans below and resubmit for Programme Coordinator approval."
        />
      )}

      {!hideHeader && !showHistory && isApproved && (
        <div className="atr-alert-approved">
          <CheckCircle2 size={20} style={{ color: '#10b981', flexShrink: 0 }} />
          <div>
            <span className="atr-alert-approved-title">
              ✓ Verified &amp; Approved by {verifiedBy}
            </span>
            <span className="atr-alert-approved-desc">
              Course Action Taken Report (ATR) for <strong>{currentCourse?.code}</strong> has been verified and approved by the Programme Coordinator.
            </span>
          </div>
        </div>
      )}

      {!showHistory && !suppressPendingMessage && isSubmitted && !isApproved && (
        <div className="atr-alert-pending">
          <Clock size={20} style={{ color: '#d97706', flexShrink: 0 }} />
          <div>
            <span className="atr-alert-pending-title">
              Submitted — Pending Programme Coordinator Review
            </span>
            <span className="atr-alert-pending-desc">
              Course ATR for <strong>{currentCourse?.code}</strong> has been submitted and is awaiting verification by {verifiedBy || 'Programme Coordinator'}.
            </span>
          </div>
        </div>
      )}


      {/* ── CURRENT / CARRY-FORWARD COURSE ATR ───────────────────────────── */}
      {showHistory ? (
        <div className="atr-history-card">
          <div className="atr-history-title">
            Previous-Year Course ATR{previousYearAtr?.batch?.name ? ` — ${previousYearAtr.batch.name}` : ''}
          </div>
          {previousYearLoadState === 'loading' ? (
            <div className="atr-history-msg">Loading the previous academic batch Course ATR…</div>
          ) : previousYearLoadState === 'error' ? (
            <div className="atr-history-error">Unable to load the previous academic batch Course ATR.</div>
          ) : !(previousYearAtr?.outcomes ?? []).length ? (
            <div className="atr-history-msg">No previous-year Course ATR is available for this course.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="audit-data-table" style={{ margin: 0 }}>
                <thead><tr><th>CO</th><th>Outcome Statement</th><th>Target</th><th>Attainment</th><th>Achievement</th><th>Observation</th><th>Actions Taken</th></tr></thead>
                <tbody>{previousYearAtr.outcomes.map((outcome, index) => <tr key={outcome.outcomeCode ?? index} style={{ verticalAlign: 'top' }}><td style={{ fontWeight: 800, color: accent }}>{outcome.outcomeCode ?? `CO${index + 1}`}</td><td>{outcome.outcomeStatement ?? '—'}</td><td>{formatLevel(outcome.targetLevel)}</td><td>{formatLevel(outcome.attainmentLevel)}</td><td>{outcome.achievementPercentage != null ? `${Number(outcome.achievementPercentage).toFixed(1)}%` : '—'}</td><td>{outcome.observation || '—'}</td><td>{Array.isArray(outcome.actions) && outcome.actions.length ? outcome.actions.map((action, actionIndex) => <div key={actionIndex} style={{ marginBottom: 4 }}><strong>Action {actionIndex + 1}:</strong> {action}</div>) : null}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </div>
      ) : coList.length === 0 ? (
        <div className="atr-empty-box">
          No Course Outcomes defined yet. Add COs first via Outcome Management.
        </div>
      ) : (
        <div className="atr-card-stack">
          {coList.map((co, idx) => {
            return (
              <div key={co.code} className={co.met ? 'atr-outcome-card-met' : 'atr-outcome-card-gap'}>

                {/* Card banner */}
                <div className={co.met ? 'atr-outcome-banner-met' : 'atr-outcome-banner-gap'}>
                  <span className="atr-outcome-banner-text">
                    <span style={{ color: accent, fontWeight: '900', marginRight: '6px' }}>{co.code}:</span>
                    {co.statement}
                  </span>
                </div>

                {/* Inner table */}
                <table className="audit-data-table atr-outcome-table">
                  <thead>
                    <tr className="atr-outcome-table-header">
                      <th style={{ width: '70px', textAlign: 'center' }}>CO</th>
                      <th style={{ width: '100px', textAlign: 'center' }}>Target</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Attainment</th>
                      <th style={{ width: '130px', textAlign: 'center' }}>Observation</th>
                      <th>{co.met ? 'Action Taken' : 'Corrective Actions for Improvement'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="atr-cell-code" style={{ color: accent }}>{co.code}</td>
                      <td className="atr-cell-target">{formatLevel(co.target)}</td>
                      <td className={co.met ? 'atr-cell-attainment-met' : 'atr-cell-attainment-gap'}>{formatLevel(co.actual)}</td>
                      <td className="atr-cell-center-top">
                        <span className={co.met ? 'atr-badge-achieved' : 'atr-badge-gap'}>
                          {co.pct.toFixed(1)}% Target Achieved
                        </span>
                      </td>
                      <td className="atr-cell-actions">
                        {locked ? (
                            <div className="atr-actions-list-locked">
                              {co.actions.map((act, aIdx) => (
                                <div key={aIdx} className="atr-action-readonly-item">
                                  <strong style={{ color: '#2563eb', marginRight: '6px' }}>Action {aIdx + 1}:</strong> {act}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="atr-actions-list-editable">
                              {co.actions.map((act, aIdx) => (
                                <div key={aIdx} className="atr-action-row">
                                  <span className="atr-action-label">Action {aIdx + 1}:</span>
                                  <textarea rows={2} value={act} disabled={locked}
                                    onChange={(e) => handleUpdateAction(idx, aIdx, e.target.value)}
                                    className="atr-action-textarea"
                                  />
                                  {!locked && co.actions.length > 1 && (
                                    <button onClick={() => handleDeleteAction(idx, aIdx)}
                                      className="atr-btn-delete-action">
                                      <span style={{ fontSize: '15px', lineHeight: 1 }}>×</span>
                                    </button>
                                  )}
                                </div>
                              ))}
                              {!locked && (
                                <button onClick={() => handleAddAction(idx)}
                                  className="atr-btn-add-action">
                                  + Add Action
                                </button>
                              )}
                            </div>
                          )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}
