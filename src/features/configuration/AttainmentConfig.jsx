import { useState, useEffect, useMemo } from 'react';
import { Sliders, Save, CheckCircle2, Clock, ShieldCheck, Target, Layers, PieChart, Award, Zap, ChevronDown, AlertCircle, Lock, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademic } from '../../context/AcademicContext';
import { useAttainment } from '../../context/attainment';
import { useApproval } from '../../context/approval';
import SectionSaveFooter from '../../components/layout/SectionSaveFooter';
import './configuration.css';

// ── Style tokens ───────────────────────────────────────────────────────────
const ink = 'var(--text-primary)';
const muted = 'var(--text-muted)';
const accent = 'var(--brand-primary)';
const configSignature = (config = {}) => JSON.stringify({
  directWeight: config.directWeight,
  indirectWeight: config.indirectWeight,
  directThreshold: config.directThreshold,
  directLevels: config.directLevels ?? [],
  indirectLevels: config.indirectLevels ?? [],
});

export default function AttainmentConfig({
  hideHeader = false,
  readOnly = false,
  reviewCourseId = null,
  suppressPendingMessage = false,
  initialConfig = null,
}) {
  const { role, user } = useAuth();
  const {
    academicYear,
    programmeId,
    selectedProgramme,
    selectedCourse,
    selectedCourseOffering,
    courseOfferingId,
    batchId,
    courseOfferings = [],
    selectCourseOffering = () => {},
    loadAssignedCourseOfferings = () => Promise.resolve([]),
    availableCourses = [],
    attainmentConfigs = {},
    updateCourseAttainmentConfig,
    activePOs = [],
    activePSOs = [],
    poPsoTargets = {},
    updatePoPsoTargets,
    courseVerificationStore = {},
    updateCourseVerificationStatus = () => {},
    loadProgrammeBatchCourseApprovalStatus = () => Promise.resolve(null),
  } = useAcademic();
  const {
    attainmentConfigs: apiConfig = null,
    loadAttainmentConfig = () => Promise.resolve(null),
    updateCourseAttainmentConfig: saveApiConfig = () => Promise.resolve(null),
  } = useAttainment();
  const { submitApproval = () => Promise.resolve(null) } = useApproval();

  const isCoordinator = role === 'PROGRAMME_COORDINATOR' || role === 'DIRECTOR' || role === 'IQAC';
  const isCourseCoordinator = role === 'FACULTY' || role === 'COURSE_COORDINATOR';
  const programmeBatchCourseId = reviewCourseId ?? selectedCourseOffering?.programmeBatchCourseId ?? courseOfferingId ?? null;
  const selectedCourseCode = selectedCourseOffering?.courseCode ?? selectedCourseOffering?.code ?? selectedCourse?.courseCode ?? selectedCourse?.code ?? '';
  const selectedCourseName = selectedCourseOffering?.courseName ?? selectedCourseOffering?.name ?? selectedCourse?.courseName ?? selectedCourse?.name ?? '';
  const safePoPsoTargets = poPsoTargets ?? {};
  const safeAttainmentConfigs = attainmentConfigs ?? {};
  const safeVerificationStore = courseVerificationStore ?? {};
  const assignedOfferings = useMemo(
    () => courseOfferings.filter((offering) => String(offering.batchId ?? offering.programmeBatchId) === String(batchId)),
    [batchId, courseOfferings],
  );

  const courseList = availableCourses.length > 0 ? availableCourses : [
    { id: 'crs-1', code: '310244', name: 'Computer Network and Security' },
    { id: 'crs-2', code: 'CS301', name: 'Data Structures & Algorithms' },
  ];

  const [activeCourseId, setActiveCourseId] = useState(programmeBatchCourseId || selectedCourse?.id || 'crs-1');

  useEffect(() => {
    const targetId = (isCourseCoordinator || reviewCourseId)
      ? programmeBatchCourseId
      : selectedCourse?.id;
    if (targetId) {
      setActiveCourseId(targetId);
    }
  }, [isCourseCoordinator, programmeBatchCourseId, reviewCourseId, selectedCourse]);

  useEffect(() => {
    if (!isCourseCoordinator || !user?.email || !batchId) return;
    loadAssignedCourseOfferings(user, batchId).then((offerings) => {
      const selectedStillAssigned = (offerings ?? []).some(
        (offering) => String(offering.id) === String(courseOfferingId)
      );
      if (!selectedStillAssigned && offerings?.[0]) selectCourseOffering(offerings[0]);
    }).catch(() => {});
  }, [batchId, courseOfferingId, isCourseCoordinator, loadAssignedCourseOfferings, selectCourseOffering, user]);

  // Step 5: PO & PSO Target Levels state for active Programme (Scale 0.0 - 3.0)
  const currentProgTargets = (programmeId && safePoPsoTargets[programmeId]) || {
    poTargets: {},
    psoTargets: {},
  };

  const [localPoTargets, setLocalPoTargets] = useState(currentProgTargets.poTargets || {});
  const [localPsoTargets, setLocalPsoTargets] = useState(currentProgTargets.psoTargets || {});

  useEffect(() => {
    if (safePoPsoTargets[programmeId]) {
      setLocalPoTargets(safePoPsoTargets[programmeId].poTargets || {});
      setLocalPsoTargets(safePoPsoTargets[programmeId].psoTargets || {});
    }
  }, [programmeId, safePoPsoTargets]);

  const handleSavePoPsoTargets = () => {
    updatePoPsoTargets(programmeId, localPoTargets, localPsoTargets);
    alert(`Target Attainment Levels for ${selectedProgramme?.code} saved successfully!`);
  };

  // Attainment Configuration Store (Direct/Indirect weights, Threshold, Direct/Indirect Level 1-3 Bands)
  const defaultConfig = {
    courseCode: selectedCourseCode,
    courseName: selectedCourseName,
    directWeight: 80,
    indirectWeight: 20,
    directThreshold: 60,
    directLevels: [
      { level: 1, minPercentage: 0, maxPercentage: 50 },
      { level: 2, minPercentage: 50, maxPercentage: 70 },
      { level: 3, minPercentage: 70, maxPercentage: 100 },
    ],
    indirectLevels: [
      { level: 1, minPercentage: 0, maxPercentage: 50 },
      { level: 2, minPercentage: 50, maxPercentage: 70 },
      { level: 3, minPercentage: 70, maxPercentage: 100 },
    ],
    status: 'DRAFT',
  };
  const [localCourseConfig, setLocalCourseConfig] = useState(defaultConfig);
  const [isSubmittingForReview, setIsSubmittingForReview] = useState(false);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [savedConfigSignature, setSavedConfigSignature] = useState(null);

  useEffect(() => {
    if ((isCourseCoordinator || reviewCourseId) && programmeBatchCourseId) {
      loadAttainmentConfig(programmeBatchCourseId).catch(() => {});
      loadProgrammeBatchCourseApprovalStatus(programmeBatchCourseId).catch(() => {});
    }
  }, [isCourseCoordinator, loadAttainmentConfig, loadProgrammeBatchCourseApprovalStatus, programmeBatchCourseId, reviewCourseId]);

  useEffect(() => {
    // Approval reviews use the same API response as the Course Coordinator
    // screen, but are rendered read-only. They must still populate the local
    // display state instead of falling back to default values.
    if (initialConfig) {
      setLocalCourseConfig(initialConfig);
      setSavedConfigSignature(configSignature(initialConfig));
      return;
    }
    if (!isCourseCoordinator && !reviewCourseId) return;
    const config = apiConfig || defaultConfig;
    setLocalCourseConfig(config);
    setSavedConfigSignature(apiConfig ? configSignature(config) : null);
  }, [apiConfig, initialConfig, isCourseCoordinator, programmeBatchCourseId, reviewCourseId]);

  const currentConfig = initialConfig
    || ((isCourseCoordinator || reviewCourseId)
      ? localCourseConfig
      : safeAttainmentConfigs[activeCourseId] || defaultConfig);
  const displayedCourseCode = initialConfig?.courseCode || selectedCourseCode || currentConfig.courseCode || 'Course';
  const displayedCourseName = initialConfig?.courseName || selectedCourseName || currentConfig.courseName || 'Title';

  const handleDirectWeightChange = (val) => {
    const direct = Math.min(100, Math.max(0, Number(val)));
    const updated = {
      ...currentConfig,
      directWeight: direct,
      indirectWeight: 100 - direct,
      status: 'DRAFT',
      proposedBy: user?.name || 'Course Coordinator',
      proposedAt: new Date().toISOString().split('T')[0],
    };
    if (isCourseCoordinator) setLocalCourseConfig(updated);
    else updateCourseAttainmentConfig(activeCourseId, updated);
  };

  const handleThresholdChange = (val) => {
    const threshold = Number(val);
    const updated = {
      ...currentConfig,
      directThreshold: threshold,
      status: 'DRAFT',
      proposedBy: user?.name || 'Course Coordinator',
      proposedAt: new Date().toISOString().split('T')[0],
    };
    if (isCourseCoordinator) setLocalCourseConfig(updated);
    else updateCourseAttainmentConfig(activeCourseId, updated);
  };

  const handleDirectLevelChange = (levelIndex, field, val) => {
    const numVal = Math.min(100, Math.max(0, Number(val)));
    const updatedLevels = (currentConfig.directLevels || []).map((lvl, idx) => {
      if (idx === levelIndex) {
        return { ...lvl, [field]: numVal };
      }
      return lvl;
    });
    const updated = {
      ...currentConfig,
      directLevels: updatedLevels,
      status: 'DRAFT',
      proposedBy: user?.name || 'Course Coordinator',
      proposedAt: new Date().toISOString().split('T')[0],
    };
    if (isCourseCoordinator) setLocalCourseConfig(updated);
    else updateCourseAttainmentConfig(activeCourseId, updated);
  };

  const handleIndirectLevelChange = (levelIndex, field, val) => {
    const numVal = Math.min(100, Math.max(0, Number(val)));
    const updatedLevels = (currentConfig.indirectLevels || []).map((lvl, idx) => {
      if (idx === levelIndex) {
        return { ...lvl, [field]: numVal };
      }
      return lvl;
    });
    const updated = {
      ...currentConfig,
      indirectLevels: updatedLevels,
      status: 'DRAFT',
      proposedBy: user?.name || 'Course Coordinator',
      proposedAt: new Date().toISOString().split('T')[0],
    };
    if (isCourseCoordinator) setLocalCourseConfig(updated);
    else updateCourseAttainmentConfig(activeCourseId, updated);
  };

  const handleVerifyConfig = (cId) => {
    const targetConfig = safeAttainmentConfigs[cId] || currentConfig;
    const updated = {
      ...targetConfig,
      status: 'VERIFIED',
      verifiedBy: user?.name || 'Programme Coordinator',
      verifiedAt: new Date().toISOString().split('T')[0],
    };
    updateCourseAttainmentConfig(cId, updated);
    updateCourseVerificationStatus(cId, 'configStatus', 'VERIFIED');
    alert(`Attainment configuration for ${targetConfig?.courseCode || 'course'} verified and approved by Programme Coordinator!`);
  };

  const workspaceConfigStatus = safeVerificationStore[activeCourseId]?.configStatus;
  const currentVerificationStatus = workspaceConfigStatus && workspaceConfigStatus !== 'DRAFT'
    ? workspaceConfigStatus
    : (currentConfig.status || 'DRAFT');
  const isApproved = currentVerificationStatus === 'VERIFIED' || currentVerificationStatus === 'APPROVED';
  const isPendingReview = ['PENDING', 'SUBMITTED', 'PENDING_APPROVAL', 'SUBMITTED_FOR_VERIFICATION'].includes(currentVerificationStatus);
  const isLocked = readOnly || isApproved || isPendingReview;
  const isConfigSaved = savedConfigSignature !== null && savedConfigSignature === configSignature(currentConfig);

  const handleSaveConfig = async () => {
    if (isCourseCoordinator) {
      if (!programmeBatchCourseId || isSavingConfig || isConfigSaved) {
        if (!programmeBatchCourseId) alert('Select an assigned programme-batch course in the sidebar first.');
        return;
      }
      try {
        setIsSavingConfig(true);
        const saved = await saveApiConfig({ ...currentConfig, programmeBatchCourseId }, programmeBatchCourseId);
        const savedConfig = saved || currentConfig;
        setLocalCourseConfig(savedConfig);
        setSavedConfigSignature(configSignature(savedConfig));
        alert('Attainment settings saved successfully.');
      } catch (error) {
        console.error('Failed to save attainment settings:', error);
        alert('Unable to save attainment settings. Please try again.');
      } finally {
        setIsSavingConfig(false);
      }
      return;
    }
    const updatedConfig = {
      ...currentConfig,
      status: 'SUBMITTED',
      submittedBy: user?.name || 'Course Coordinator',
      submittedAt: new Date().toISOString().split('T')[0],
    };
    updateCourseAttainmentConfig(activeCourseId, updatedConfig);
    updateCourseVerificationStatus(activeCourseId, 'configStatus', 'SUBMITTED');
    alert(`Attainment Configurations for ${currentConfig.courseCode || selectedCourse?.code || 'selected course'} submitted for Programme Coordinator review!`);
  };

  const handleSubmitForReview = async () => {
    if (!programmeBatchCourseId) {
      alert('Select an assigned programme-batch course in the sidebar first.');
      return;
    }

    try {
      setIsSubmittingForReview(true);

      // Persist the current form before requesting Programme Coordinator
      // review, so the approval always refers to the saved configuration.
      const saved = await saveApiConfig(
        { ...currentConfig, programmeBatchCourseId },
        programmeBatchCourseId,
      );
      const config = saved || currentConfig;
      setSavedConfigSignature(configSignature(config));

      await submitApproval({
        courseOfferingId: programmeBatchCourseId,
        type: 'ATTAINMENT_CONFIGURATION',
        title: `Attainment Configuration for ${config.courseName || selectedCourseOffering?.courseName || selectedCourse?.name || 'Course'}`,
        programmeBatchCourseId,
        resourceId: programmeBatchCourseId,
      });

      // Reload config and approval status from backend to display the correct status
      await Promise.allSettled([
        loadAttainmentConfig(programmeBatchCourseId),
        loadProgrammeBatchCourseApprovalStatus(programmeBatchCourseId),
      ]);

      setLocalCourseConfig({ ...config, status: 'SUBMITTED' });
      alert('Attainment settings submitted for Programme Coordinator review.');
    } catch (error) {
      console.error('Failed to submit attainment settings for review:', error);
      alert('Unable to submit attainment settings for review. Please try again.');
    } finally {
      setIsSubmittingForReview(false);
    }
  };

  return (
    <div className="animated-page">
      {/* Standard Header Banner */}
      {!hideHeader && (
        <div className="banner-dark-gradient config-header-banner">
          <div className="banner-content-row config-banner-row">
            <div>
              <h2 className="config-banner-title">
                Attainment Settings
              </h2>
            </div>

            <div className="config-banner-controls">
              {isCourseCoordinator && (
                <select
                  value={selectedCourseOffering?.id ?? ''}
                  onChange={(event) => {
                    const offering = assignedOfferings.find((item) => String(item.id) === event.target.value);
                    if (offering) selectCourseOffering(offering);
                  }}
                  disabled={!batchId || assignedOfferings.length === 0}
                  className="config-coordinator-select"
                >
                  {assignedOfferings.length === 0 ? <option value="">No assigned courses for this programme batch</option> : assignedOfferings.map((offering) => <option key={offering.id} value={offering.id}>{offering.courseCode ?? offering.code ?? 'Course'} — {offering.courseName ?? offering.name ?? 'Programme-Batch Course'} · Sem {offering.semester ?? '—'}</option>)}
                </select>
              )}
              {/* Course Selector Dropdown */}
              {!isCourseCoordinator && (
                <div className="config-course-select-wrapper">
                  <select
                    value={activeCourseId}
                    onChange={(e) => setActiveCourseId(e.target.value)}
                    className="config-course-select"
                  >
                    {courseList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={14}
                    className="config-course-select-icon"
                  />
                </div>
              )}

              {!isLocked ? (
                isCourseCoordinator ? (
                  <>
                    <button className="btn btn-primary" onClick={handleSaveConfig} disabled={isSavingConfig || isConfigSaved} style={{ height: '38px', opacity: isSavingConfig || isConfigSaved ? 0.6 : 1, cursor: isSavingConfig || isConfigSaved ? 'not-allowed' : 'pointer' }}>
                      <Save size={15} /> {isSavingConfig ? 'Saving…' : isConfigSaved ? 'Saved' : 'Save Attainment Settings'}
                    </button>
                    <button
                      className="btn btn-primary"
                      onClick={handleSubmitForReview}
                      disabled={isSubmittingForReview || isSavingConfig || isPendingReview}
                      style={{ height: '38px', background: 'var(--surface-card)', color: 'var(--brand-primary)', border: '1px solid var(--border-glass)', opacity: isSubmittingForReview || isSavingConfig || isPendingReview ? 0.5 : 1, cursor: isSubmittingForReview || isSavingConfig || isPendingReview ? 'not-allowed' : 'pointer' }}
                    >
                      <Send size={15} /> {isSubmittingForReview ? 'Submitting…' : isPendingReview ? 'Submitted' : 'Submit for Review'}
                    </button>
                  </>
                ) : (
                  <button className="btn btn-primary" onClick={handleSaveConfig} style={{ height: '38px' }}>
                    <Save size={15} /> {!isCoordinator ? 'Submit Configuration Proposal for Review' : 'Save Attainment Configurations'}
                  </button>
                )
              ) : (
                <span className="config-locked-badge">
                  <Lock size={13} /> {isApproved ? 'Settings Locked' : 'Submitted — Pending Review'}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Verification / Rejection Status Banner */}
      {isApproved && (
        <div className="config-alert-approved">
          <CheckCircle2 size={20} style={{ color: '#16a34a', flexShrink: 0 }} />
          <div>
            <span className="config-alert-approved-title">
              ✓ Approved & Locked by Programme Coordinator
            </span>
            <span className="config-alert-approved-desc">
              Attainment configuration has been verified and approved by {safeVerificationStore[activeCourseId]?.configReviewer || currentConfig.reviewedBy || 'Programme Coordinator'}. Settings are now locked.
            </span>
          </div>
        </div>
      )}

      {(currentVerificationStatus === 'REJECTED' || currentVerificationStatus === 'REVISION_REQUESTED' || currentVerificationStatus === 'NEEDS_REVISION') && (
        <div className="config-alert-revision">
          <AlertCircle size={20} style={{ color: '#dc2626', flexShrink: 0, marginTop: '2px' }} />
          <div>
            <span className="config-alert-revision-title">
              ⚠️ Action Required — Sent Back for Revisions by Programme Coordinator
            </span>
            <span className="config-alert-revision-desc">
              <strong>Remarks Forwarded:</strong> "{safeVerificationStore[activeCourseId]?.configRemarks || currentConfig.revisionReason || 'Please review threshold settings and revise target parameters before resubmission.'}"
            </span>
          </div>
        </div>
      )}

      {!suppressPendingMessage && isPendingReview && (
        <div className="config-alert-pending">
          <Clock size={20} style={{ color: '#d97706', flexShrink: 0 }} />
          <div>
            <span className="config-alert-pending-title">Submitted — Pending Programme Coordinator Review</span>
            <span className="config-alert-pending-desc">Attainment settings are awaiting review by the Programme Coordinator.</span>
          </div>
        </div>
      )}

      {/* Active Course Attainment Configuration Settings */}
      <div className="card config-card">
        <div className="card-header config-card-header">
          <div>
            <h3 className="config-card-title">
              Course Attainment Settings ({displayedCourseCode} - {displayedCourseName})
            </h3>
          </div>

          {isApproved ? (
            <span className="badge badge-active config-badge-approved">
              ✓ VERIFIED & APPROVED BY PROGRAMME COORDINATOR
            </span>
          ) : currentVerificationStatus === 'SUBMITTED' ? (
            <span className="badge badge-pending config-badge-pending">
              ⏳ SUBMITTED FOR PROGRAMME COORDINATOR REVIEW
            </span>
          ) : (
            <span className="badge config-badge-draft">
              DRAFT CONFIGURATION
            </span>
          )}
        </div>

        {/* ── ENHANCED FORM FIELDS FOR WEIGHTAGES AND THRESHOLD ────────────────── */}
        <div className="grid-cards-2 config-weightage-grid">
          {/* Direct & Indirect Assessment Weightage Field */}
          <div className="config-param-card">
            <div>
              <div className="config-param-header">
                <div className="config-param-label-row">
                  <Sliders size={16} style={{ color: '#4f46e5' }} />
                  <label className="config-param-label">
                    Direct Assessment Weightage (%)
                  </label>
                </div>
                <span className="config-param-pill-blue">
                  Direct : Indirect Split
                </span>
              </div>
              <p className="config-param-desc">
                Proportion of final CO attainment derived from Direct Examination vs. Indirect Course Exit Survey.
              </p>
            </div>

            <div className="config-param-input-box" style={{ background: isApproved ? 'var(--surface-input)' : 'var(--surface-card)' }}>
              <div className="config-param-input-group">
                <div style={{ position: 'relative' }}>
                  <input
                    type="number"
                    className="form-input config-input-direct"
                    value={currentConfig.directWeight}
                    onChange={(e) => handleDirectWeightChange(e.target.value)}
                    disabled={isLocked}
                    min="0"
                    max="100"
                    style={{ background: isApproved ? 'var(--surface-input)' : 'var(--surface-card)', cursor: isApproved ? 'not-allowed' : 'text' }}
                  />
                </div>
                <span style={{ fontSize: '13px', fontWeight: '800', color: '#475569' }}>% Direct Weight</span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#0284c7' }}>
                    {currentConfig.indirectWeight !== undefined ? currentConfig.indirectWeight : (100 - currentConfig.directWeight)}%
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>Indirect Weight</div>
                </div>
              </div>
            </div>

            {/* Visual ratio bar */}
            <div className="config-ratio-bar-track">
              <div className="config-ratio-direct-fill" style={{ width: `${currentConfig.directWeight}%` }} title={`Direct: ${currentConfig.directWeight}%`} />
              <div className="config-ratio-indirect-fill" style={{ width: `${100 - currentConfig.directWeight}%` }} title={`Indirect: ${100 - currentConfig.directWeight}%`} />
            </div>
          </div>

          {/* Direct Exam Threshold Marks Field */}
          <div className="config-param-card">
            <div>
              <div className="config-param-header">
                <div className="config-param-label-row">
                  <Target size={16} style={{ color: '#059669' }} />
                  <label className="config-param-label">
                    Direct Exam Threshold Marks (%)
                  </label>
                </div>
                <span className="config-param-pill-green">
                  Benchmark Criteria
                </span>
              </div>
              <p className="config-param-desc">
                Minimum % score in direct assessments required for a student to be counted towards CO target attainment.
              </p>
            </div>

            <div className="config-param-input-box" style={{ background: isApproved ? 'var(--surface-input)' : 'var(--surface-card)' }}>
              <div className="config-param-input-group">
                <div style={{ position: 'relative' }}>
                  <input
                    type="number"
                    className="form-input config-input-threshold"
                    value={currentConfig.directThreshold}
                    onChange={(e) => handleThresholdChange(e.target.value)}
                    disabled={isLocked}
                    min="0"
                    max="100"
                    style={{ background: isApproved ? 'var(--surface-input)' : 'var(--surface-card)', cursor: isApproved ? 'not-allowed' : 'text' }}
                  />
                </div>
                <span style={{ fontSize: '13px', fontWeight: '800', color: '#475569' }}>% Threshold Marks</span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span className="config-threshold-badge">
                  Standard NBA: 60%
                </span>
              </div>
            </div>

            <div className="config-threshold-note">
              Students scoring <strong style={{ color: '#059669' }}>≥ {currentConfig.directThreshold}%</strong> marks are marked as having achieved CO competency.
            </div>
          </div>
        </div>

        {/* ── DYNAMIC EDITABLE MIN-MAX LEVEL 1-3 MAPPING BANDS TABLES ─────────────────── */}
        <div className="config-tables-stack">
          {/* Direct Assessment Level 1-3 Percentage Bands Table */}
          <div className="config-surface-card config-table-card">
            <div className="config-table-header">
              <div className="config-table-header-title">
                <Layers size={16} style={{ color: accent }} />
                <span className="config-table-title-text">Direct Assessment Level Percentage Bands (Configured by Course Coordinator)</span>
              </div>
              <span className="config-table-header-subtext">
                Specify Min % &amp; Max % benchmark for each attainment level
              </span>
            </div>

            <div className="config-table-wrapper">
              <table className="audit-data-table">
                <thead>
                  <tr>
                    <th style={{ width: '90px', textAlign: 'center' }}>Level</th>
                    <th style={{ width: '140px', textAlign: 'center' }}>Min % Marks</th>
                    <th style={{ width: '140px', textAlign: 'center' }}>Max % Marks</th>
                    <th style={{ width: '130px', textAlign: 'center' }}>Attainment Score</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  {(currentConfig.directLevels || []).map((lvl, index) => (
                    <tr key={lvl.level}>
                      <td style={{ textAlign: 'center', fontWeight: '800', color: accent }}>
                        Level {lvl.level}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div className="config-level-input-cell">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            disabled={isLocked}
                            value={lvl.minPercentage}
                            onChange={(e) => handleDirectLevelChange(index, 'minPercentage', e.target.value)}
                            className="form-input config-level-input-direct"
                            style={{ background: isApproved ? 'var(--surface-input)' : 'var(--surface-card)', cursor: isApproved ? 'not-allowed' : 'text' }}
                          />
                          <span style={{ fontSize: '12px', fontWeight: '700', color: '#64748b' }}>%</span>
                        </div>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div className="config-level-input-cell">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            disabled={isLocked}
                            value={lvl.maxPercentage}
                            onChange={(e) => handleDirectLevelChange(index, 'maxPercentage', e.target.value)}
                            className="form-input config-level-input-direct"
                            style={{ background: isApproved ? 'var(--surface-input)' : 'var(--surface-card)', cursor: isApproved ? 'not-allowed' : 'text' }}
                          />
                          <span style={{ fontSize: '12px', fontWeight: '700', color: '#64748b' }}>%</span>
                        </div>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className="config-score-pill-direct">
                          {lvl.level}.0 / 3.0
                        </span>
                      </td>
                      <td style={{ fontSize: '12.5px', color: ink, fontWeight: '600' }}>
                        {lvl.level === 1 ? 'Low Direct Attainment' : lvl.level === 2 ? 'Medium Direct Attainment' : 'High Direct Attainment'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Indirect Assessment Level 1-3 Percentage Bands Table */}
          <div className="config-surface-card config-table-card">
            <div className="config-table-header">
              <div className="config-table-header-title">
                <Layers size={16} style={{ color: '#0284c7' }} />
                <span className="config-table-title-text">Indirect Assessment Level Percentage Bands (Configured by Course Coordinator)</span>
              </div>
              <span className="config-table-header-subtext">
                Specify Min % &amp; Max % benchmark for indirect survey feedback
              </span>
            </div>

            <div className="config-table-wrapper">
              <table className="audit-data-table">
                <thead>
                  <tr>
                    <th style={{ width: '90px', textAlign: 'center' }}>Level</th>
                    <th style={{ width: '140px', textAlign: 'center' }}>Min % Survey Rating</th>
                    <th style={{ width: '140px', textAlign: 'center' }}>Max % Survey Rating</th>
                    <th style={{ width: '130px', textAlign: 'center' }}>Attainment Score</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  {(currentConfig.indirectLevels || []).map((lvl, index) => (
                    <tr key={lvl.level}>
                      <td style={{ textAlign: 'center', fontWeight: '800', color: '#0284c7' }}>
                        Level {lvl.level}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div className="config-level-input-cell">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            disabled={isLocked}
                            value={lvl.minPercentage}
                            onChange={(e) => handleIndirectLevelChange(index, 'minPercentage', e.target.value)}
                            className="form-input config-level-input-indirect"
                            style={{ background: isApproved ? 'var(--surface-input)' : 'var(--surface-card)', cursor: isApproved ? 'not-allowed' : 'text' }}
                          />
                          <span style={{ fontSize: '12px', fontWeight: '700', color: '#64748b' }}>%</span>
                        </div>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div className="config-level-input-cell">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            disabled={isLocked}
                            value={lvl.maxPercentage}
                            onChange={(e) => handleIndirectLevelChange(index, 'maxPercentage', e.target.value)}
                            className="form-input config-level-input-indirect"
                            style={{ background: isApproved ? 'var(--surface-input)' : 'var(--surface-card)', cursor: isApproved ? 'not-allowed' : 'text' }}
                          />
                          <span style={{ fontSize: '12px', fontWeight: '700', color: '#64748b' }}>%</span>
                        </div>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className="config-score-pill-indirect">
                          {lvl.level}.0 / 3.0
                        </span>
                      </td>
                      <td style={{ fontSize: '12.5px', color: ink, fontWeight: '600' }}>
                        {lvl.level === 1 ? 'Low Indirect Attainment' : lvl.level === 2 ? 'Medium Indirect Attainment' : 'High Indirect Attainment'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
