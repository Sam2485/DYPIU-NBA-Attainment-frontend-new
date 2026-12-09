import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import {
  ShieldCheck, CheckCircle2, Clock, Check, Sliders,
  FileText, Layers, XCircle, ChevronDown, AlertCircle, X,
  MessageSquare, BookOpen, Target, TrendingUp, TrendingDown,
} from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import { useAuth } from '../../context/AuthContext';
import CourseATR from '../atr/CourseATR';
import AttainmentConfig from '../configuration/AttainmentConfig';
import ApprovalHeaderControls from '../../components/common/ApprovalHeaderControls';
import RequestRevisionCard from '../../components/common/RequestRevisionCard';
import { GlassCard, Modal, Button, EmptyState } from '../../components/ui';
import './review.css';

// ── Design tokens ─────────────────────────────────────────────────────────────
const ink    = 'var(--text-primary)';
const muted  = 'var(--text-muted)';
const accent = 'var(--brand-primary)';

function NoSubmissionsEmptyState({ itemTitle, courseCode }) {
  return (
    <EmptyState
      title="No Submissions Yet"
      description={`The Course Coordinator has not submitted ${itemTitle} for ${courseCode} yet. Once submitted for review, it will appear here for verification and approval.`}
      icon={Clock}
      style={{
        border: '1.5px dashed var(--border-subtle)',
        margin: '8px 0',
      }}
    />
  );
}

function SectionHeader({
  title,
  subtitle,
  status,
  onApprove,
  onReject,
  revisionCardTitle = 'Revision Requested',
  revisionCardRemarks = 'Please review and revise details as per coordinator notes.',
  revisionCardActionText = 'The Course Coordinator has been notified to revise the submission.',
}) {
  const isNeedsRevision = status === 'REJECTED' || status === 'REVISION_REQUESTED' || status === 'NEEDS_REVISION';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div className="review-surface-card review-section-header-card">
        <div>
          <div className="review-section-title">{title}</div>
          {subtitle && <div className="review-section-subtitle">{subtitle}</div>}
        </div>

        <div className="review-section-actions">
          <ApprovalHeaderControls
            status={status}
            onApprove={onApprove}
            onRequestRevision={onReject}
            approveText="Approve & Verify"
            approvedText="Verified & Approved"
            requestRevisionText="Request Revision"
            editRevisionText="Edit Revision Request"
            showButtonsOnly={true}
          />
        </div>
      </div>

      {isNeedsRevision && (
        <RequestRevisionCard
          title={revisionCardTitle}
          requestedBy="Programme Coordinator"
          remarks={revisionCardRemarks}
          actionText={revisionCardActionText}
        />
      )}
    </div>
  );
}

// ── MAIN HUB COMPONENT ────────────────────────────────────────────────────────
export default function CoordinatorReviewHub() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const {
    availableCourses = [],
    masterProgrammes = [],
    programmeId,
    academicYear,
    attainmentConfigs        = {},
    updateCourseAttainmentConfig = () => {},
    courseVerificationStore  = {},
    updateCourseVerificationStatus = () => {},
    courseAtrStore           = {},
    updateCourseCOs          = () => {},
    activePOs                = [],
    activePSOs               = [],
    poPsoTargets             = {},
    coTargets                = {},
    loadProgrammeBatchCourseApprovalStatus = () => Promise.resolve(null),
  } = useAcademic();

  const selectedProgramme =
    masterProgrammes.find((p) => p.id === programmeId) ||
    masterProgrammes[0] ||
    { name: 'B.Tech CSE', code: 'BE-COMP' };

  // ── Active tab (URL-driven) ───────────────────────────────────────────────
  const TABS = ['config', 'cos', 'atr'];
  const currentTabParam = searchParams.get('tab') || 'config';
  const [activeTab, setActiveTab] = useState(
    TABS.includes(currentTabParam) ? currentTabParam : 'config',
  );
  useEffect(() => {
    const t = searchParams.get('tab');
    if (t && TABS.includes(t)) setActiveTab(t);
  }, [searchParams]);
  const handleTabChange = (t) => { setActiveTab(t); setSearchParams({ tab: t }); };

  // ── Selected course ───────────────────────────────────────────────────────
  const [reviewCourseId, setReviewCourseId] = useState(availableCourses[0]?.id || null);
  const selectedCourse = (reviewCourseId && availableCourses.find((c) => c.id === reviewCourseId)) || availableCourses[0] || null;

  const courseReview = (reviewCourseId && courseVerificationStore[reviewCourseId]) || {
    configStatus: 'DRAFT', coStatus: 'DRAFT', atrStatus: 'DRAFT', programmeAtrStatus: 'DRAFT',
  };

  const attainmentConfig = (reviewCourseId && attainmentConfigs[reviewCourseId]) || {
    directWeight: 80, indirectWeight: 20, directThreshold: 60,
    directLevels:   [{ level: 1, minPercentage: 0, maxPercentage: 50 }, { level: 2, minPercentage: 50, maxPercentage: 70 }, { level: 3, minPercentage: 70, maxPercentage: 100 }],
    indirectLevels: [{ level: 1, minPercentage: 0, maxPercentage: 50 }, { level: 2, minPercentage: 50, maxPercentage: 70 }, { level: 3, minPercentage: 70, maxPercentage: 100 }],
  };

  const courseCOs  = selectedCourse?.courseOutcomes || [];
  const rawAtrData = (reviewCourseId && courseAtrStore[reviewCourseId]) || [];

  const courseAtrData = (() => {
    if (courseCOs.length === 0) return rawAtrData;
    const rawMap = new Map(rawAtrData.map((i) => [i.code, i]));
    return courseCOs.map((co) => {
      const ex       = rawMap.get(co.code);
      const target   = ex?.target ?? co.targetLevel ?? 2.50;
      const actual   = ex?.actual ?? ex?.attainment ?? null;
      const pct      = actual !== null ? Number(((actual / target) * 100).toFixed(2)) : 0;
      return {
        code: co.code, statement: co.statement, target, actual, pct,
        actions: Array.isArray(ex?.actions) ? ex.actions.filter(Boolean) : [],
      };
    });
  })();

  // Active status & remarks for top alert banner
  const activeStatusKey  = activeTab === 'config' ? 'configStatus' : activeTab === 'cos' ? 'coStatus' : 'atrStatus';
  const activeRemarkKey  = activeTab === 'config' ? 'configRemarks' : activeTab === 'cos' ? 'coRemarks' : 'atrRemarks';

  const activeTabStatus  = courseReview[activeStatusKey] || 'DRAFT';
  const activeTabRemarks = courseReview[activeRemarkKey] || '';

  // ── REJECTION REMARKS MODAL STATE ───────────────────────────────────────────
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectModalData, setRejectModalData] = useState(null);
  const [rejectRemarksInput, setRejectRemarksInput] = useState('');

  const openRejectModal = (statusType, title, defaultRemark = '') => {
    setRejectModalData({ statusType, title });
    setRejectRemarksInput(defaultRemark || 'Please review threshold settings and revise target attainment parameters before resubmission.');
    setShowRejectModal(true);
  };

  const handleConfirmReject = async () => {
    if (!rejectModalData) return;
    const { statusType } = rejectModalData;
    try {
      await updateCourseVerificationStatus(reviewCourseId, statusType, 'REVISION_REQUESTED', rejectRemarksInput, user?.name || 'Programme Coordinator');

      if (statusType === 'coStatus') {
        const updated = courseCOs.map((co) => ({ ...co, status: 'REVISION_REQUESTED' }));
        updateCourseCOs(reviewCourseId, updated);
      }
      if (reviewCourseId) {
        await loadProgrammeBatchCourseApprovalStatus(reviewCourseId);
      }
    } catch (err) {
      console.error('Failed to request revision:', err);
    } finally {
      setShowRejectModal(false);
      setRejectModalData(null);
      setRejectRemarksInput('');
    }
  };

  const handleApproveSubmission = async (statusType) => {
    try {
      await updateCourseVerificationStatus(reviewCourseId, statusType, 'VERIFIED', '', user?.name || 'Programme Coordinator');
      if (statusType === 'configStatus') {
        updateCourseAttainmentConfig(reviewCourseId, { status: 'VERIFIED' });
      } else if (statusType === 'coStatus') {
        const updated = courseCOs.map((co) => ({ ...co, status: 'APPROVED', approvedBy: user?.name || 'Programme Coordinator' }));
        updateCourseCOs(reviewCourseId, updated);
      }
      if (reviewCourseId) {
        await loadProgrammeBatchCourseApprovalStatus(reviewCourseId);
      }
    } catch (err) {
      console.error('Failed to approve submission:', err);
    }
  };

  const tabDefs = [
    { id: 'config', label: '1. Attainment Settings', icon: Sliders,      status: courseReview.configStatus },
    { id: 'cos',    label: '2. CO Approvals',        icon: CheckCircle2, status: courseReview.coStatus     },
    { id: 'atr',    label: '3. Course ATR',          icon: FileText,     status: courseReview.atrStatus    },
  ];

  return (
    <div className="animated-page review-page-container">

      {/* ── PAGE HEADER ───────────────────────────────────────────────────── */}
      <div className="review-surface-card review-header">
        <div className="review-header-content">
          <div className="review-header-eyebrow">
            Programme Coordinator &nbsp;·&nbsp; Verification Panel
          </div>
          <h2 className="review-header-title">
            Course Submissions Review
          </h2>
          <p className="review-header-subtitle">
            Verify and approve course submissions for <strong>{selectedProgramme.name}</strong> ({academicYear}).
          </p>
        </div>

        {/* Course selector */}
        <div className="review-course-select-wrapper">
          <select
            value={reviewCourseId}
            onChange={(e) => setReviewCourseId(e.target.value)}
            className="review-course-select"
          >
            {availableCourses.map((c) => (
              <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
            ))}
          </select>
          <ChevronDown size={13} className="review-course-select-icon" />
        </div>
      </div>

      {/* ── TAB STRIP ─────────────────────────────────────────────────────── */}
      <div className="review-surface-card review-tab-strip">
        <div className="review-tab-list">
          {tabDefs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => handleTabChange(id)}
              className={`review-tab-btn ${activeTab === id ? 'active' : ''}`}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ── TAB 1: ATTAINMENT SETTINGS ─────────────────────────────────────── */}
      {activeTab === 'config' && (
        !courseReview.configStatus || courseReview.configStatus === 'NO_SUBMISSION' || courseReview.configStatus === 'DRAFT' || courseReview.configStatus === 'NOT_SUBMITTED' ? (
          <NoSubmissionsEmptyState itemTitle="Attainment Settings" courseCode={selectedCourse?.code || 'this course'} />
        ) : (
          <div style={{ display: 'grid', gap: '16px' }}>
            <SectionHeader
              title="Attainment Settings"
              subtitle={`Submitted by Course Coordinator: ${selectedCourse?.coordinator || selectedCourse?.faculty || 'Course Coordinator'}`}
              status={courseReview.configStatus}
              onApprove={() => handleApproveSubmission('configStatus')}
              onReject={() => openRejectModal('configStatus', `Attainment Settings — ${selectedCourse?.code}`)}
              revisionCardTitle={`Revision Requested for Attainment Settings (${selectedCourse?.code})`}
              revisionCardRemarks={courseReview.configRemarks || 'Please review direct/indirect weightages and percentage level bands.'}
              revisionCardActionText="The Course Coordinator has been notified to revise threshold levels and assessment weightages."
            />

            <AttainmentConfig
              hideHeader
              readOnly
              suppressPendingMessage
              reviewCourseId={reviewCourseId}
              initialConfig={attainmentConfig}
            />
          </div>
        )
      )}

      {/* ── TAB 2: CO APPROVALS ───────────────────────────────────────────── */}
      {activeTab === 'cos' && (
        !courseReview.coStatus || courseReview.coStatus === 'NO_SUBMISSION' || courseReview.coStatus === 'DRAFT' || courseReview.coStatus === 'NOT_SUBMITTED' ? (
          <NoSubmissionsEmptyState itemTitle="Course Outcomes" courseCode={selectedCourse?.code || 'this course'} />
        ) : (
          <div style={{ display: 'grid', gap: '16px' }}>
            <SectionHeader
              title="CO Approvals"
              subtitle={`Submitted by Course Coordinator: ${selectedCourse?.coordinator || selectedCourse?.faculty || 'Course Coordinator'}`}
              status={courseReview.coStatus}
              onApprove={() => handleApproveSubmission('coStatus')}
              onReject={() => openRejectModal('coStatus', `CO Approvals — ${selectedCourse?.code}`)}
              revisionCardTitle={`Revision Requested for CO Approvals (${selectedCourse?.code})`}
              revisionCardRemarks={courseReview.coRemarks || 'Please review and update Course Outcome statements.'}
              revisionCardActionText="The Course Coordinator has been notified to revise Course Outcome statements."
            />

            <div className="review-surface-card review-table-card">
              <table className="audit-data-table">
                <thead>
                  <tr>
                    <th style={{ width: '80px', textAlign: 'center' }}>Code</th>
                    <th>Statement</th>
                    <th style={{ width: '140px', textAlign: 'center' }}>Target Level</th>
                  </tr>
                </thead>
                <tbody>
                  {courseCOs.map((co) => {
                    const courseCoTargets = (reviewCourseId && coTargets[reviewCourseId]) || {};
                    const targetVal = courseCoTargets?.[co.code] ?? co.targetLevel ?? co.target ?? 2.50;
                    return (
                      <tr key={co.code}>
                        <td className="review-table-code-cell">{co.code}</td>
                        <td className="review-table-statement-cell">{co.statement}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="review-table-target-badge">
                            {Number(targetVal).toFixed(2)} / 3.00
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* ── TAB 3: COURSE ATR REVIEW ──────────────────────────────────────── */}
      {activeTab === 'atr' && (
        !courseReview.atrStatus || courseReview.atrStatus === 'NO_SUBMISSION' || courseReview.atrStatus === 'DRAFT' || courseReview.atrStatus === 'NOT_SUBMITTED' ? (
          <NoSubmissionsEmptyState itemTitle="Course Action Taken Report (ATR)" courseCode={selectedCourse?.code || 'this course'} />
        ) : (
          <div style={{ display: 'grid', gap: '16px' }}>
            <SectionHeader
              title="Course ATR"
              subtitle={`Submitted by Course Coordinator: ${selectedCourse?.coordinator || selectedCourse?.faculty || 'Course Coordinator'}`}
              status={courseReview.atrStatus}
              onApprove={() => handleApproveSubmission('atrStatus')}
              onReject={() => openRejectModal('atrStatus', `Course ATR — ${selectedCourse?.code}`)}
              revisionCardTitle={`Revision Requested for Course ATR (${selectedCourse?.code})`}
              revisionCardRemarks={courseReview.atrRemarks || 'Please review gap analysis observations and action plans.'}
              revisionCardActionText="The Course Coordinator has been notified to revise the Action Taken Report."
            />

            <CourseATR courseId={reviewCourseId} hideHeader={true} hideFooter={true} readOnly={true} />
          </div>
        )
      )}

      {/* ── REJECTION REMARKS MODAL DIALOG ──────────────────────────────────── */}
      <Modal
        isOpen={showRejectModal}
        onClose={() => setShowRejectModal(false)}
        title="Send Back Submission for Revision"
        maxWidth={540}
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowRejectModal(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleConfirmReject}
            >
              Send Back with Remarks →
            </Button>
          </>
        }
      >
        <p className="review-modal-target-item">
          Target Item: <strong>{rejectModalData?.title}</strong>
        </p>

        <label className="review-modal-label">
          Enter Remarks &amp; Action Required for Course Coordinator:
        </label>
        <textarea
          rows={4}
          value={rejectRemarksInput}
          onChange={(e) => setRejectRemarksInput(e.target.value)}
          placeholder="e.g. Target threshold for CO3 should be revised to 2.8 and direct weightage adjusted to 80%."
          className="review-modal-textarea"
        />
      </Modal>

    </div>
  );
}
