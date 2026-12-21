import { useState, useEffect, useMemo } from 'react';
import {
  Save, CheckCircle2, Clock, ShieldCheck, Printer,
  Plus, Lock, Send, History,
} from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import { useAuth } from '../../context/AuthContext';
import { useAttainment } from '../../context/attainment';
import { useApproval } from '../../context/approval';
import RequestRevisionCard from '../../components/common/RequestRevisionCard';
import { reportsApi } from '../../api/reports';
import { openReportPdf } from '../../utils/reportDownload';
import { sortOutcomes } from '../../utils/outcomeOrder';
import './atr.css';

// ── Style tokens ─────────────────────────────────────────────────────────────
const accent     = 'var(--brand-primary)';
const parseObservations = (observationsJson) => {
  if (Array.isArray(observationsJson)) return observationsJson;
  if (typeof observationsJson !== 'string' || !observationsJson.trim()) return [];
  try {
    const parsed = JSON.parse(observationsJson);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};
const atrSignature = (items = []) => JSON.stringify(items.map((item) => ({
  code: item.code,
  remark: item.remark ?? '',
  actions: (item.actions ?? []).filter(Boolean),
})));

export default function ProgrammeATR({ courseId = null, programmeId: propProgrammeId = null, batchId: propBatchId = null, hideFooter = false, hideHeader = false, readOnly = false, showBatchSelector = true, showHeaderActions = true, useBatchApprovalWorkspace = false, saveRef = null }) {
  const { user, role } = useAuth();
  const {
    selectedCourse,
    selectedBatch,
    batchId,
    setBatchId = () => {},
    batches         = [],
    loadProgrammeBatches = () => Promise.resolve([]),
    loadCoordinatorProgrammeBatches = () => Promise.resolve([]),
    masterProgrammes = [],
    activePOs       = [],
    activePSOs      = [],
    poPsoTargets    = {},
    programmeId     = 'prog-1',
    programmeATR = null,
    loadProgrammeATR = () => Promise.resolve(null),
    saveProgrammeATR = () => Promise.resolve(null),
    submitProgrammeATR = () => Promise.resolve(null),
    courseVerificationStore = {},
    updateCourseVerificationStatus = () => {},
  } = useAcademic();
  const { loadPreviousYearProgrammeATR = () => Promise.resolve(null) } = useAttainment();
  const {
    programmeCoordinatorApprovals = [],
    loadProgrammeCoordinatorApprovals = () => Promise.resolve([]),
  } = useApproval();

  const [showHistory, setShowHistory] = useState(false);
  const [previousYearAtr, setPreviousYearAtr] = useState(null);
  const [previousYearLoadState, setPreviousYearLoadState] = useState('idle');
  const [batchApprovalWorkspace, setBatchApprovalWorkspace] = useState(null);

  const activeProgId = propProgrammeId || programmeId || null;
  const targetCourseId = courseId || selectedCourse?.id || null;
  const progAtrKey = activeProgId ? `prog-atr-${activeProgId}` : '';
  const safeVerificationStore = courseVerificationStore ?? {};
  const vRecord = (progAtrKey && safeVerificationStore[progAtrKey]) || (activeProgId && safeVerificationStore[`allocation-${activeProgId}`]) || (targetCourseId && safeVerificationStore[targetCourseId]) || {};
  const storedReportStatus = programmeATR?.status ?? vRecord.programmeAtrStatus ?? 'DRAFT';
  const storedVerificationRemarks = programmeATR?.verificationComments ?? vRecord.programmeAtrRemarks ?? '';
  const storedVerifierName = programmeATR?.verifiedBy ?? vRecord.verifiedBy ?? 'Head of Department (HOD)';

  const isFaculty     = role === 'FACULTY';
  const isCoordinator = role === 'PROGRAMME_COORDINATOR' || role === 'DIRECTOR' || role === 'IQAC' || role === 'HOD';

  const batchList = batches || [];
  const programmeBatches = useMemo(() => batchList.filter((batch) => (
    String(batch.masterProgrammeId ?? batch.programmeId ?? '') === String(activeProgId ?? '')
  )), [activeProgId, batchList]);
  const [selectedBatchId, setSelectedBatchId] = useState(() => propBatchId || batchId || selectedBatch?.id || '');
  const currentBatchObj = programmeBatches.find((b) => String(b.id) === String(selectedBatchId)) || null;
  const currentProgramme = masterProgrammes.find(
    (programme) => String(programme.id) === String(activeProgId)
  ) ?? programmeATR?.programme ?? { id: activeProgId };
  const [atrSaveState, setAtrSaveState] = useState('idle');
  const [savedAtrSignature, setSavedAtrSignature] = useState(null);
  const [submittedForReview, setSubmittedForReview] = useState(false);
  const [currentAtrLoadState, setCurrentAtrLoadState] = useState(() => selectedBatchId ? 'loading' : 'idle');
  const [batchAtrAccess, setBatchAtrAccess] = useState(null);
  const [reportDownloadError, setReportDownloadError] = useState('');
  const workspaceProgrammeAtrApproval = useMemo(() => {
    const workspace = batchApprovalWorkspace ?? {};
    const approvals = [
      ...(workspace.approvalItems ?? workspace.approvals ?? []),
      ...(workspace.courses ?? []).flatMap((course) => course.approvalItems ?? course.approvals ?? []),
    ];
    return approvals.find((approval) => approval.type === 'PROGRAMME_ATR') ?? null;
  }, [batchApprovalWorkspace]);
  const atrApproval = workspaceProgrammeAtrApproval ?? programmeCoordinatorApprovals
    .filter((approval) => approval.type === 'PROGRAMME_ATR' && String(approval.programmeBatchId) === String(selectedBatchId))
    .sort((left, right) => new Date(right.submittedAt ?? right.approvedAt ?? 0) - new Date(left.submittedAt ?? left.approvedAt ?? 0))[0] ?? null;
  const reportStatus = atrApproval?.status ?? storedReportStatus;
  const verificationRemarks = atrApproval?.remarks ?? storedVerificationRemarks;
  const verifierName = atrApproval?.approvedBy ?? storedVerifierName;
  // A completed batch is the sole lifecycle state in which a Programme ATR
  // can be edited. Approval then moves the batch to GRADUATED, which is
  // permanently read-only unless the backend explicitly reopens it.
  const isSubmittedForReview = submittedForReview || ['PENDING', 'SUBMITTED_FOR_VERIFICATION', 'SUBMITTED', 'PENDING_APPROVAL'].includes(reportStatus);
  const responseBatchStatus = batchAtrAccess?.batchStatus ?? batchAtrAccess?.batch?.status ?? currentBatchObj?.status ?? null;
  const isBatchCompleted = String(responseBatchStatus ?? '').toUpperCase() === 'COMPLETED';
  const isBatchGraduated = String(responseBatchStatus ?? '').toUpperCase() === 'GRADUATED';
  const isPendingBatchCompletion = batchAtrAccess?.isUnlocked === false || !isBatchCompleted;
  const batchLockReason = batchAtrAccess?.unlockReason
    || `Programme ATR is locked until the HOD marks this programme batch as completed or graduated. Current batch status: ${responseBatchStatus ?? 'ACTIVE'}.`;
  const isAtrAccessLoading = Boolean(selectedBatchId) && currentAtrLoadState === 'loading';
  const isReadOnlyRole = role === 'SCHOOL_PROGRAMME_COORDINATOR' || role === 'TRUSTEE';
  const locked = readOnly || isReadOnlyRole || isAtrAccessLoading || isPendingBatchCompletion || isBatchGraduated || isSubmittedForReview || reportStatus === 'VERIFIED' || reportStatus === 'APPROVED';

  useEffect(() => {
    if (!activeProgId) return;
    if (role === 'SCHOOL_PROGRAMME_COORDINATOR') {
      loadProgrammeBatches(activeProgId).catch(() => {});
    } else if (role === 'PROGRAMME_COORDINATOR' && user?.email) {
      loadCoordinatorProgrammeBatches(user.email, activeProgId).catch(() => {});
    }
  }, [activeProgId, loadCoordinatorProgrammeBatches, loadProgrammeBatches, role, user?.email]);

  useEffect(() => {
    if (role !== 'PROGRAMME_COORDINATOR' || !activeProgId) return;
    loadProgrammeCoordinatorApprovals(activeProgId).catch(() => {});
  }, [activeProgId, loadProgrammeCoordinatorApprovals, role]);

  // ── Build PO/PSO ATR list ──────────────────────────────────────────
  const progTargets = poPsoTargets ?? { poTargets: {}, psoTargets: {} };

  const normPOs = sortOutcomes(activePOs);
  const normPSOs = sortOutcomes(activePSOs);

  const buildList = () => [
    ...normPOs.map((po) => {
      const target  = progTargets.poTargets?.[po.code] ?? 1.80;
      const actual  = po.attainment ?? null;
      const pct     = actual !== null ? Number(((actual / target) * 100).toFixed(1)) : 0;
      const met     = actual !== null && actual >= target;
      return {
        code: po.code, type: 'PO', statement: po.statement,
        target, actual, pct, met,
        remark: '',
        actions: met ? ['Maintain current teaching methodology and continuous assessment structure.'] : [
          `Conduct expert technical sessions and industry workshops for ${po.code}.`,
          'Increase hands-on practical problem sets and continuous evaluation frequency.',
        ],
      };
    }),
    ...normPSOs.map((pso) => {
      const target  = progTargets.psoTargets?.[pso.code] ?? 1.80;
      const actual  = pso.attainment ?? null;
      const pct     = actual !== null ? Number(((actual / target) * 100).toFixed(1)) : 0;
      const met     = actual !== null && actual >= target;
      return {
        code: pso.code, type: 'PSO', statement: pso.statement,
        target, actual, pct, met,
        remark: '',
        actions: met ? ['Maintain current project evaluation and hands-on lab sessions.'] : [
          `Organize real-time project workshops and industry visits for ${pso.code}.`,
          'Encourage student certifications in latest IT domain software principles.',
        ],
      };
    }),
  ];

  const [atrList, setAtrList] = useState(buildList);

  useEffect(() => {
    setAtrList(buildList());
    setSavedAtrSignature(null);
    setAtrSaveState('idle');
    setSubmittedForReview(false);
  }, [programmeId, targetCourseId, activePOs.length, activePSOs.length]);

  useEffect(() => {
    if (propBatchId || selectedBatch?.id) setSelectedBatchId(propBatchId || selectedBatch.id);
  }, [propBatchId, selectedBatch?.id]);

  useEffect(() => {
    if (!useBatchApprovalWorkspace || !selectedBatchId) {
      setBatchApprovalWorkspace(null);
      return undefined;
    }
    let isCurrent = true;
    reportsApi.getProgrammeBatchApprovalWorkspace(selectedBatchId)
      .then((response) => {
        if (!isCurrent) return;
        setBatchApprovalWorkspace(response?.data?.data ?? response?.data ?? response ?? null);
      })
      .catch(() => {
        if (isCurrent) setBatchApprovalWorkspace(null);
      });
    return () => { isCurrent = false; };
  }, [selectedBatchId, useBatchApprovalWorkspace]);

  useEffect(() => {
    // A standalone Programme ATR must only expose batches belonging to the
    // Master Programme currently selected in the application sidebar.
    if (propBatchId) return;
    const nextBatchId = programmeBatches.some((batch) => String(batch.id) === String(selectedBatchId))
      ? selectedBatchId
      : programmeBatches[0]?.id ?? '';
    if (String(nextBatchId) !== String(selectedBatchId)) setSelectedBatchId(nextBatchId);
    if (nextBatchId && String(nextBatchId) !== String(batchId)) setBatchId(nextBatchId);
  }, [batchId, programmeBatches, propBatchId, selectedBatchId, setBatchId]);

  const handleBatchChange = (nextBatchId) => {
    setSelectedBatchId(nextBatchId);
    setBatchId(nextBatchId);
    setSavedAtrSignature(null);
    setAtrSaveState('idle');
    setSubmittedForReview(false);
  };

  useEffect(() => {
    if (!showHistory || !selectedBatchId) return;
    let isCurrent = true;
    setPreviousYearLoadState('loading');
    setPreviousYearAtr(null);

    loadPreviousYearProgrammeATR(selectedBatchId)
      .then((atr) => {
        if (!isCurrent) return;
        setPreviousYearAtr(atr);
        setPreviousYearLoadState(atr ? 'loaded' : 'empty');
      })
      .catch(() => {
        if (isCurrent) setPreviousYearLoadState('error');
      });

    return () => { isCurrent = false; };
  }, [loadPreviousYearProgrammeATR, selectedBatchId, showHistory]);

  const previousYearOutcomes = [
    ...(previousYearAtr?.poOutcomes ?? []).map((outcome) => ({ ...outcome, type: 'PO' })),
    ...(previousYearAtr?.psoOutcomes ?? []).map((outcome) => ({ ...outcome, type: 'PSO' })),
  ];
  const previousYearAtrList = previousYearOutcomes.map((outcome) => {
    const target = Number(outcome.targetLevel ?? outcome.target) || 0;
    const actual = Number(outcome.attainmentLevel ?? outcome.attainment) || 0;
    return {
      code: outcome.outcomeCode,
      type: outcome.type,
      statement: outcome.outcomeStatement ?? '',
      target,
      actual,
      pct: Number(outcome.achievementPercentage) || (target ? Number(((actual / target) * 100).toFixed(1)) : 0),
      met: actual >= target,
      remark: outcome.observation ?? '',
      actions: outcome.actions ?? [],
    };
  });
  const previousYearPoList = previousYearAtrList.filter((item) => item.type === 'PO');
  const previousYearPsoList = previousYearAtrList.filter((item) => item.type === 'PSO');

  useEffect(() => {
    // The Programme Batch ATR API is scoped solely by programmeBatchId.
    // Do not wait for the master-programme store to resolve before fetching.
    if (!selectedBatchId) {
      setCurrentAtrLoadState('idle');
      return;
    }
    let isCurrent = true;
    setCurrentAtrLoadState('loading');
    setBatchAtrAccess(null);

    loadProgrammeATR(selectedBatchId).then((atr) => {
      if (!isCurrent) return;
      setBatchAtrAccess(atr ? {
        isUnlocked: atr.isUnlocked,
        status: atr.status,
        unlockReason: atr.unlockReason,
        batchStatus: atr.batchStatus ?? atr.batch?.status,
        batch: atr.batch,
      } : null);
      if (!atr) {
        // No saved ATR exists for this batch, so expose the derived draft only
        // after the request has completed.
        setAtrList(buildList());
        setCurrentAtrLoadState('loaded');
        return;
      }
      const outcomeDefinitions = [...normPOs, ...normPSOs];
      const reportOutcomes = [
        ...(atr.poOutcomes ?? []).map((outcome) => ({ ...outcome, type: 'PO' })),
        ...(atr.psoOutcomes ?? []).map((outcome) => ({ ...outcome, type: 'PSO' })),
        ...(atr.poTargetMetRows ?? []).map((outcome) => ({
          ...outcome,
          type: 'PO',
          outcomeCode: outcome.outcomeCode ?? outcome.poCode,
          attainmentLevel: outcome.attainmentLevel ?? outcome.overallAttainment,
          status: outcome.status ?? (outcome.targetMet ? 'ATTAINED' : 'NOT_ATTAINED'),
          actionPlan: outcome.actionPlan ?? outcome.actionProposed,
        })),
        ...(atr.psoTargetMetRows ?? []).map((outcome) => ({
          ...outcome,
          type: 'PSO',
          outcomeCode: outcome.outcomeCode ?? outcome.psoCode,
          attainmentLevel: outcome.attainmentLevel ?? outcome.overallAttainment,
          status: outcome.status ?? (outcome.targetMet ? 'ATTAINED' : 'NOT_ATTAINED'),
          actionPlan: outcome.actionPlan ?? outcome.actionProposed,
        })),
      ];
      const observations = reportOutcomes.length > 0 ? reportOutcomes : parseObservations(atr.observationsJson);
      setAtrList(sortOutcomes(observations).map((observation) => {
        const code = observation.outcomeCode;
        const outcome = outcomeDefinitions.find((item) => item.code === code);
        const attained = observation.attainmentLevel >= observation.targetLevel
          || observation.status === 'ATTAINED';
        const target = Number(observation.targetLevel ?? observation.target) || 0;
        const actual = Number(observation.attainmentLevel ?? observation.attainment) || 0;
        return {
          code,
          type: observation.type ?? (code?.startsWith('PSO') ? 'PSO' : 'PO'),
          statement: observation.outcomeStatement ?? outcome?.statement ?? '',
          target,
          actual,
          pct: Number(observation.achievementPercentage)
            || (target ? Number(((actual / target) * 100).toFixed(1)) : 0),
          met: attained,
          remark: attained ? '' : (observation.observation ?? ''),
          actions: observation.actions?.length ? observation.actions : (observation.actionPlan ? [observation.actionPlan] : attained && observation.observation ? [observation.observation] : []),
        };
      }));
      setCurrentAtrLoadState('loaded');
    }).catch(() => {
      if (isCurrent) {
        setBatchAtrAccess({
          isUnlocked: false,
          unlockReason: 'Programme ATR could not be unlocked. Refresh the page after the HOD completes or graduates this batch.',
          batchStatus: currentBatchObj?.status ?? null,
        });
        setCurrentAtrLoadState('error');
      }
    });

    return () => { isCurrent = false; };
  }, [currentBatchObj?.status, loadProgrammeATR, selectedBatchId, activePOs, activePSOs]);

  const buildAtrPayload = () => {
    const outcomesPayload = (type) => atrList
      .filter((item) => item.type === type)
      .map((item) => ({
        outcomeCode: item.code,
        observation: item.met ? '' : (item.remark || ''),
        actions: item.actions.filter(Boolean),
      }));
    return {
      status: 'DRAFT',
      poOutcomes: outcomesPayload('PO'),
      psoOutcomes: outcomesPayload('PSO'),
    };
  };

  const handleSaveAtr = async () => {
    if (!selectedBatchId || locked || atrSaveState === 'saving' || savedAtrSignature === atrSignature(atrList)) return true;
    try {
      setAtrSaveState('saving');
      await saveProgrammeATR(selectedBatchId, buildAtrPayload());
      setSavedAtrSignature(atrSignature(atrList));
      setAtrSaveState('saved');
    } catch (error) {
      console.error('Failed to save Programme ATR:', error);
      setAtrSaveState('error');
    }
  };

  const isAtrSaved = savedAtrSignature !== null && savedAtrSignature === atrSignature(atrList);
  const currentAtrLoading = currentAtrLoadState === 'loading';
 
  useEffect(() => {
    if (saveRef) {
      saveRef.current = async () => {
        if (!isAtrSaved && selectedBatchId && !locked && atrSaveState !== 'saving') {
          return await handleSaveAtr();
        }
        return true;
      };
    }
    return () => {
      if (saveRef) saveRef.current = null;
    };
  }, [atrSaveState, handleSaveAtr, isAtrSaved, locked, saveRef, selectedBatchId]);

  const handleSubmitAtrForReview = async () => {
    if (!selectedBatchId || locked) return;
    try {
      setAtrSaveState('submitting');
      // Save the current programme ATR immediately before submission so the
      // HOD review always receives the latest observations and actions.
      await saveProgrammeATR(selectedBatchId, buildAtrPayload());
      setSavedAtrSignature(atrSignature(atrList));
      await submitProgrammeATR(selectedBatchId);
      // Reload fresh Programme ATR, approvals queue, and batch workspace from server
      await Promise.allSettled([
        loadProgrammeATR(selectedBatchId),
        activeProgId ? loadProgrammeCoordinatorApprovals(activeProgId) : Promise.resolve(),
        reportsApi.getProgrammeBatchApprovalWorkspace(selectedBatchId).then((response) => {
          setBatchApprovalWorkspace(response?.data?.data ?? response?.data ?? response ?? null);
        }).catch(() => {}),
      ]);
      setSubmittedForReview(true);
      setAtrSaveState('submitted');
    } catch (error) {
      console.error('Failed to submit Programme ATR:', error);
      setAtrSaveState('error');
    }
  };

  const handleOfficialPrint = async () => {
    if (!selectedBatchId) { setReportDownloadError('Select a programme batch before printing the Programme ATR.'); return; }
    setReportDownloadError('');
    try { openReportPdf(await reportsApi.downloadProgrammeAtrPdf(selectedBatchId)); }
    catch (error) { setReportDownloadError(error?.response?.data?.message || 'Unable to open the official Programme ATR PDF.'); }
  };

  const handleAddAction    = (idx)       => setAtrList((p) => p.map((c, i) => i === idx ? { ...c, actions: [...c.actions, 'New corrective action...'] } : c));
  const handleUpdateAction = (idx, j, v) => setAtrList((p) => p.map((c, i) => { if (i !== idx) return c; const a = [...c.actions]; a[j] = v; return { ...c, actions: a }; }));
  const handleDeleteAction = (idx, j)    => setAtrList((p) => p.map((c, i) => i === idx ? { ...c, actions: c.actions.filter((_, k) => k !== j) } : c));

  const poList  = sortOutcomes(atrList.filter((i) => i.type === 'PO'));
  const psoList = sortOutcomes(atrList.filter((i) => i.type === 'PSO'));
  const metCount = atrList.filter((c) => c.met).length;
  const gapCount = atrList.length - metCount;

  // ── ATR Card renderer ────────────────────────────────────────────
  const renderCard = (item, accentColor, isReadOnly = locked) => {
    // PO and PSO codes can overlap. Resolve the row by both its outcome type
    // and code so actions added from a PSO card never modify a PO card.
    const idx = atrList.findIndex((i) => i.type === item.type && i.code === item.code);

    return (
      <div key={`${item.type}-${item.code}`} className={item.met ? 'atr-outcome-card-met' : 'atr-outcome-card-gap'}>
        {/* Card banner */}
        <div className={item.met ? 'atr-outcome-banner-met' : 'atr-outcome-banner-gap'}>
          <span className="atr-outcome-banner-text">
            <span style={{ color: accentColor, fontWeight: '900', marginRight: '6px' }}>{item.code}:</span>
            {item.statement}
          </span>
        </div>

        {/* Inner table */}
        <table className="audit-data-table atr-outcome-table">
          <thead>
            <tr className="atr-outcome-table-header">
              <th style={{ width: '70px', textAlign: 'center' }}>{item.type}</th>
              <th style={{ width: '100px', textAlign: 'center' }}>Target</th>
              <th style={{ width: '110px', textAlign: 'center' }}>Attainment</th>
              <th style={{ width: '130px', textAlign: 'center' }}>Observation</th>
              <th>{item.met ? 'Action Taken' : 'Corrective Actions for Improvement'}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="atr-cell-code" style={{ color: accentColor }}>{item.code}</td>
              <td className="atr-cell-target">{Number(item.target ?? 0).toFixed(2)}</td>
              <td className={item.met ? 'atr-cell-attainment-met' : 'atr-cell-attainment-gap'}>{Number(item.actual ?? 0).toFixed(2)}</td>
              <td className="atr-cell-center-top">
                <span className={item.met ? 'atr-badge-achieved' : 'atr-badge-gap'}>
                  {Number(item.pct ?? 0).toFixed(1)}% {item.met ? 'Achieved' : 'Gap'}
                </span>
              </td>
              <td className="atr-cell-actions">
                <div className="atr-actions-list-editable">
                  {item.actions.map((act, aIdx) => (
                    <div key={aIdx} className="atr-action-row">
                      <span className="atr-action-label">Action {aIdx + 1}:</span>
                      {isReadOnly ? (
                        <div className="atr-action-readonly-box">
                          {act}
                        </div>
                      ) : (
                        <textarea rows={2} value={act}
                          onChange={(e) => handleUpdateAction(idx, aIdx, e.target.value)}
                          className="atr-action-textarea"
                        />
                      )}
                      {!isReadOnly && item.actions.length > 1 && (
                        <button onClick={() => handleDeleteAction(idx, aIdx)}
                          className="atr-btn-delete-action">
                          <span style={{ fontSize: '15px', lineHeight: 1 }}>×</span>
                        </button>
                      )}
                    </div>
                  ))}
                  {!isReadOnly && (
                    <button onClick={() => handleAddAction(idx)}
                      className="atr-btn-add-action">
                      <Plus size={12} /> Add Action
                    </button>
                  )}
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="animated-page atr-page-container">

      {/* ── PAGE HEADER ───────────────────────────────────────────────────── */}
      {!hideHeader && (
        <div className="atr-header-card">
          <div className="atr-header-row">
            <div>
              <h2 className="atr-header-title">
                Programme ATR
              </h2>
            </div>

            <div className="atr-header-controls-wrap">
              {showBatchSelector && (
                <label className="atr-batch-select-label">
                  Programme Batch
                  <select
                    aria-label="Programme batch"
                    value={selectedBatchId}
                    onChange={(event) => handleBatchChange(event.target.value)}
                    disabled={programmeBatches.length === 0}
                    className="atr-batch-select"
                    style={{ cursor: programmeBatches.length ? 'pointer' : 'not-allowed' }}
                  >
                    {programmeBatches.length === 0 ? <option value="">No batches in selected programme</option> : programmeBatches.map((batch) => (
                      <option key={batch.id} value={batch.id}>{batch.name}</option>
                    ))}
                  </select>
                </label>
              )}
              {!showHistory && (!locked ? (
                <>
                  <button className="btn btn-primary atr-btn-submit" onClick={handleSaveAtr} disabled={currentAtrLoading || atrSaveState === 'saving' || isAtrSaved}
                    style={{ background: isAtrSaved ? '#f1f5f9' : undefined, color: isAtrSaved ? '#64748b' : undefined, border: isAtrSaved ? '1px solid #cbd5e1' : undefined, cursor: currentAtrLoading || atrSaveState === 'saving' || isAtrSaved ? 'not-allowed' : 'pointer', opacity: currentAtrLoading || atrSaveState === 'saving' ? 0.7 : 1 }}>
                    <Save size={14} /> {atrSaveState === 'saving' ? 'Saving…' : isAtrSaved ? 'Saved' : 'Save ATR'}
                  </button>
                  <button className="btn btn-primary atr-btn-submit-prog" onClick={handleSubmitAtrForReview} disabled={currentAtrLoading || atrSaveState === 'submitting'}
                    style={{ cursor: currentAtrLoading || atrSaveState === 'submitting' ? 'not-allowed' : 'pointer', opacity: currentAtrLoading || atrSaveState === 'submitting' ? 0.7 : 1 }}>
                    <Send size={14} /> {atrSaveState === 'submitting' ? 'Submitting…' : 'Submit ATR for Review'}
                  </button>
                </>
              ) : (
                <span className="atr-locked-badge">
                  <Lock size={13} /> {isReadOnlyRole ? 'Read Only' : isPendingBatchCompletion ? 'Locked — Awaiting Batch Completion' : isBatchGraduated ? 'Graduated — Permanently Locked' : isSubmittedForReview ? 'Submitted — Pending HOD Review' : 'Report Locked'}
                </span>
              ))}
            </div>
          </div>

          {/* Action buttons below the title */}
          {showHeaderActions && (
            <div className="atr-sub-header-actions">
              <button onClick={() => setShowHistory((v) => !v)} disabled={!selectedBatchId}
                className="atr-btn-secondary">
                <History size={13} /> {showHistory ? 'Hide Carry Forwarded ATR' : 'View Carry Forwarded ATR'}
              </button>

              <button onClick={handleOfficialPrint} disabled={!selectedBatchId}
                className="atr-btn-secondary">
                <Printer size={13} /> Print
              </button>
              {reportDownloadError && <span className="atr-sub-header-error">{reportDownloadError}</span>}
            </div>
          )}
        </div>
      )}

      {isPendingBatchCompletion && (
        <div className="atr-alert-batch-lock">
          <Lock size={18} style={{ color: '#b45309', marginTop: '1px', flexShrink: 0 }} />
          <div>
            <div className="atr-alert-batch-lock-title">Programme ATR Locked</div>
            <div className="atr-alert-batch-lock-desc">{batchLockReason}</div>
          </div>
        </div>
      )}

      {/* ── CARRY-FORWARD REFERENCE ───────────────────────────────────────── */}
      {showHistory && (
        <div className="atr-history-card">
          <div className="atr-history-title">
            Programme ATR Carry-Forward{previousYearAtr?.batch?.name ? ` — ${previousYearAtr.batch.name}` : ' — Previous Academic Batch'}
          </div>
          {previousYearLoadState === 'loading' ? (
            <div className="atr-history-msg">Loading the previous academic batch ATR…</div>
          ) : previousYearLoadState === 'error' ? (
            <div className="atr-history-error">Unable to load the previous academic batch ATR.</div>
          ) : previousYearAtrList.length === 0 ? (
            <div className="atr-history-msg">No previous-year Programme ATR is available for this batch.</div>
          ) : (
            <>
              <div className="atr-section-heading-po">
                <h4 className="atr-section-heading-title">Programme Outcomes (POs)</h4>
              </div>
              <div className="atr-card-stack-spaced">
                {previousYearPoList.map((outcome) => renderCard(outcome, accent, true))}
              </div>
              <div className="atr-section-heading-pso">
                <h4 className="atr-section-heading-title">Programme Specific Outcomes (PSOs)</h4>
              </div>
              <div className="atr-card-stack">
                {previousYearPsoList.map((outcome) => renderCard(outcome, '#0284c7', true))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ── VERIFICATION APPROVED BANNER ─────────────────────────────────── */}
      {!showHistory && (reportStatus === 'VERIFIED' || reportStatus === 'APPROVED') && (
        <div className="atr-alert-approved-programme">
          <CheckCircle2 size={20} style={{ color: '#16a34a', flexShrink: 0 }} />
          <div>
            <span className="atr-alert-approved-title">
              ✓ Verified &amp; Approved by {verifierName}
            </span>
            <span className="atr-alert-approved-desc">
              Programme ATR has been verified and locked for this academic cycle.
            </span>
          </div>
        </div>
      )}

      {/* ── REVISION REQUESTED BANNER ─────────────────────────────────────── */}
      {!showHistory && reportStatus === 'REVISION_REQUESTED' && (
        <RequestRevisionCard
          title={`Programme ATR Revision Requested (${currentProgramme.code || 'Programme'})`}
          requestedBy={verifierName}
          remarks={verificationRemarks || 'Please review the PO/PSO observations and corrective actions as per HOD feedback.'}
          actionText="Please update the programme ATR details below and resubmit for HOD approval."
        />
      )}

      {/* ── PENDING REVIEW BANNER ─────────────────────────────────────────── */}
      {!showHistory && isSubmittedForReview && (
        <div className="atr-alert-pending-programme">
          <Clock size={20} style={{ color: '#d97706', flexShrink: 0 }} />
          <div>
            <span className="atr-alert-pending-title">
              Submitted — Pending HOD Review
            </span>
            <span className="atr-alert-pending-desc">
              Submitted for Head of Department verification.
            </span>
          </div>
        </div>
      )}

      {/* The carry-forward view is intentionally exclusive: never mix the
          previous-year reference with editable/current-cycle ATR content. */}
      {!showHistory && (currentAtrLoading ? (
        <div className="atr-empty-box">
          Loading Programme ATR…
        </div>
      ) : poList.length === 0 && psoList.length === 0 ? (
        <div className="atr-empty-placeholder">
          No POs or PSOs defined yet. Ask your HOD to add them via Programme Outcomes.
        </div>
      ) : <>
        {/* ── PO SECTION HEADING ──────────────────────────────────────────── */}
        <div className="atr-section-heading-po">
          <h4 className="atr-section-heading-title">
            Programme Outcomes (POs)
          </h4>
        </div>

        <div className="atr-card-stack-spaced">
          {poList.length === 0 ? (
            <div className="atr-empty-placeholder">
              No Programme Outcomes defined.
            </div>
          ) : (
            poList.map((po) => renderCard(po, accent))
          )}
        </div>

        {/* ── PSO SECTION HEADING ─────────────────────────────────────────── */}
        <div className="atr-section-heading-pso">
          <h4 className="atr-section-heading-title">
            Programme Specific Outcomes (PSOs)
          </h4>
        </div>

        <div className="atr-card-stack">
          {psoList.length === 0 ? (
            <div className="atr-empty-placeholder-blue">
              No Programme Specific Outcomes defined.
            </div>
          ) : (
            psoList.map((pso) => renderCard(pso, '#0284c7'))
          )}
        </div>

        {/* ── FOOTER ──────────────────────────────────────────────────────── */}
        {!hideFooter && isFaculty && (
          <div className="atr-footer-bar">
            {!locked ? (
              <button className="btn btn-primary" onClick={handleSubmitAtrForReview} disabled={atrSaveState === 'submitting'}
                style={{ height: '40px', padding: '0 20px', fontSize: '13px', fontWeight: '700', cursor: atrSaveState === 'submitting' ? 'not-allowed' : 'pointer', opacity: atrSaveState === 'submitting' ? 0.65 : 1, display: 'inline-flex', alignItems: 'center', gap: '7px', fontFamily: 'inherit' }}>
                <Send size={14} /> {atrSaveState === 'submitting' ? 'Submitting…' : 'Submit Report for Review'}
              </button>
            ) : (
              <span className="atr-locked-badge-lg">
                <Lock size={14} /> {reportStatus === 'APPROVED' || reportStatus === 'VERIFIED' ? 'Report Locked' : 'Submitted — Pending HOD Review'}
              </span>
            )}
          </div>
        )}
      </>)}
    </div>
  );
}
