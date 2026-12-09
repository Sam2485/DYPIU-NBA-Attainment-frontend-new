import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Target,
  Layers,
  CheckCircle2,
  ArrowRight,
  ChevronRight,
  Check,
  Clock,
  TrendingUp,
  PlayCircle,
  FileText,
  ShieldCheck,
  ClipboardList,
} from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import { useAuth } from '../../context/AuthContext';
import { ScreenLoadingState, ScreenErrorState } from '../../components/common/ScreenState';
import { GlassCard, StatCard, Button, Badge } from '../../components/ui';
import './programme-coordinator.css';

// ── Programme Coordinator 5-Step Programme-Batch Workflow ────────────────────
const PC_STEPS = [
  { step: 1, label: 'Add Courses', desc: 'Add courses to the programme batch', path: '/programme-coordinator/setup-workflow?step=1', icon: BookOpen, color: '#4f46e5', bg: '#eef2ff' },
  { step: 2, label: 'Set PO/PSO Target', desc: 'Set programme-batch PO and PSO targets', path: '/programme-coordinator/setup-workflow?step=2', icon: Target, color: '#7c3aed', bg: '#f5f3ff' },
  { step: 3, label: 'Indirect Programme-Batch Attainment', desc: 'Upload and calculate indirect attainment', path: '/programme-coordinator/setup-workflow?step=3', icon: ClipboardList, color: '#0284c7', bg: '#f0f9ff' },
  { step: 4, label: 'Programme-Batch ATR', desc: 'Prepare the programme-batch action taken report', path: '/programme-coordinator/setup-workflow?step=4', icon: Layers, color: '#0f766e', bg: '#f0fdfa' },
  { step: 5, label: 'Review and Confirm', desc: 'Verify setup summary and finish', path: '/programme-coordinator/setup-workflow?step=5', icon: CheckCircle2, color: '#059669', bg: '#f0fdf4' },
];

export default function ProgrammeCoordinatorDashboard() {
  const navigate = useNavigate();
  const { user, role } = useAuth();
  const isSpc = role === 'SCHOOL_PROGRAMME_COORDINATOR';
  const {
    programmeId = null,
    masterProgrammes = [],
    batches = [],
    loadProgrammeBatches = () => Promise.resolve([]),
    batchId,
    setBatchId,
    programmeCoordinatorDashboard = null,
    pcWorkflowProgress = null,
    loadProgrammeCoordinatorDashboard,
    loadPcSetupProgress,
  } = useAcademic();

  const [screenLoading, setScreenLoading] = useState(false);
  const [screenError, setScreenError] = useState(null);
  const dashboardRequestScopeRef = useRef(null);

  const selectedSidebarProgramme = masterProgrammes.find(
    (programme) => String(programme.id) === String(programmeId)
  ) ?? null;
  const selectedProgramme = programmeCoordinatorDashboard?.programme ?? selectedSidebarProgramme;

  // The sidebar resolves the coordinator's assigned programmes first. Do not
  // call the dashboard until its selected master programme exists in that
  // authoritative list.
  const activeProgId = selectedSidebarProgramme?.id ?? null;

  const fetchPcData = async () => {
    setScreenLoading(true);
    setScreenError(null);
    try {
      if (!activeProgId) return;
      const dashboard = await loadProgrammeCoordinatorDashboard(activeProgId);
      const activeBatch =
        dashboard?.batches?.find((batch) => (
          (batch.programmeBatchId ?? batch.id) === dashboard?.setupProgress?.programmeBatchId
        )) ??
        dashboard?.batches?.find((batch) => batch.status === 'ACTIVE') ??
        dashboard?.batches?.[0];
      const activeBatchId = activeBatch?.programmeBatchId ?? activeBatch?.id;
      if (activeBatchId && !batchId) {
        setBatchId(activeBatchId);
      }
      if (isSpc) {
        loadProgrammeBatches(activeProgId).catch(() => {});
      }
      await loadPcSetupProgress(activeProgId, activeBatchId ?? batchId, user?.email);
    } catch (err) {
      console.warn('ProgrammeCoordinatorDashboard fetch failed:', err);
      setScreenError(err?.customMessage || err?.message || 'Failed to load Programme Coordinator dashboard.');
    } finally {
      setScreenLoading(false);
    }
  };

  useEffect(() => {
    if (!activeProgId || !user?.email) return;
    const requestScope = `${activeProgId}:${user.email.toLowerCase()}`;
    if (dashboardRequestScopeRef.current === requestScope) return;
    dashboardRequestScopeRef.current = requestScope;
    fetchPcData();
  }, [activeProgId, loadPcSetupProgress, loadProgrammeCoordinatorDashboard, setBatchId, user?.email]);

  const dashboardProgrammeId =
    programmeCoordinatorDashboard?.programme?.id ??
    programmeCoordinatorDashboard?.masterProgrammeId ??
    programmeCoordinatorDashboard?.programmeId ??
    null;
  const scopedDashboard = dashboardProgrammeId && String(dashboardProgrammeId) !== String(activeProgId)
    ? null
    : programmeCoordinatorDashboard;
  const dashboardStatistics = scopedDashboard?.statistics ?? scopedDashboard?.stats ?? {};
  const countValue = (...values) => {
    const value = values.find((candidate) => Number.isFinite(Number(candidate)));
    return value === undefined ? 0 : Number(value);
  };
  const courseCount = countValue(
    dashboardStatistics.courses,
    dashboardStatistics.coursesCount,
    scopedDashboard?.totalCoursesCount,
    scopedDashboard?.courses?.length
  );
  const courseOfferingsCount = countValue(
    dashboardStatistics.programmeBatchCourses,
    dashboardStatistics.programmeBatchCoursesCount,
    dashboardStatistics.totalProgrammeBatchCourses,
    dashboardStatistics.courseOfferings,
    dashboardStatistics.courseOfferingsCount,
    scopedDashboard?.programmeBatchCoursesCount,
    scopedDashboard?.courseOfferingsCount,
    scopedDashboard?.programmeBatchCourses?.length
  );
  const pendingVerifications = countValue(
    dashboardStatistics.pendingVerifications,
    dashboardStatistics.pendingVerificationCount,
    scopedDashboard?.pendingVerificationsCount
  );
  const pendingCourseAtrApprovals = countValue(
    dashboardStatistics.pendingCourseAtrApprovals,
    dashboardStatistics.pendingCourseAtrApprovalCount,
    scopedDashboard?.pendingCourseAtrApprovals
  );
  const dashboardBatches = scopedDashboard?.batches ?? [];
  const effectiveBatches = dashboardBatches.length > 0
    ? dashboardBatches
    : batches.filter((b) => !activeProgId || String(b.masterProgrammeId ?? b.programmeId) === String(activeProgId));
  const batchesCount = countValue(
    dashboardStatistics.programmeBatches,
    dashboardStatistics.programmeBatchesCount,
    dashboardStatistics.totalProgrammeBatches,
    dashboardStatistics.batches,
    dashboardStatistics.batchesCount,
    effectiveBatches.length
  );
  const activeBatchLabel =
    scopedDashboard?.activeBatch ??
    dashboardBatches.find((batch) => (
      (batch.programmeBatchId ?? batch.id) === scopedDashboard?.setupProgress?.programmeBatchId
    ))?.name ??
    dashboardBatches.find((batch) => batch.status === 'ACTIVE')?.name ??
    dashboardBatches[0]?.name ??
    '—';

  // ── Per-step completion tracking ───────────────────────────────────────────
  const safeProgress = pcWorkflowProgress ?? scopedDashboard?.setupProgress ?? {};
  const workflowProgress = scopedDashboard?.workflowProgress ?? {};
  const stepNumber = (value) => {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
    const aliases = {
      courses: 1,
      course: 1,
      po_pso_target: 2,
      po_pso_targets: 2,
      targets: 2,
      indirect_attainment: 3,
      programme_atr: 4,
      review: 5,
    };
    return aliases[String(value ?? '').trim().toLowerCase()] ?? null;
  };
  const stepStatus = PC_STEPS.map((s, idx) => {
    if (Object.prototype.hasOwnProperty.call(workflowProgress, String(s.step))) {
      return Boolean(workflowProgress[String(s.step)]);
    }
    if (Array.isArray(safeProgress.stepStatus)) {
      return !!safeProgress.stepStatus[idx];
    }
    if (Array.isArray(safeProgress.completedSteps)) {
      return safeProgress.completedSteps.some((step) => stepNumber(step) === s.step);
    }
    const namedStep = PC_STEPS[idx].label.toLowerCase().replaceAll(' ', '_').replace('/', '_');
    return Boolean(
      safeProgress[s.step] ||
      safeProgress[`step-${s.step}`] ||
      safeProgress.stepStatuses?.[s.step] === 'COMPLETED' ||
      safeProgress.stepStatuses?.[PC_STEPS[idx].key] === 'COMPLETED' ||
      safeProgress[namedStep]
    );
  });

  const completedCount = stepStatus.filter(Boolean).length;
  const progressPct = Math.round((completedCount / PC_STEPS.length) * 100);
  const nextStep = PC_STEPS.find((_, i) => !stepStatus[i]) || null;
  const targetStepNum = nextStep ? nextStep.step : 1;

  // ── Quick actions ─────────────────────────────────────────────────────────
  const quickActions = [
    {
      id: 'setup',
      title: isSpc ? 'Courses' : 'Manage Courses',
      desc: isSpc ? 'View programme courses, allocations, and course structures.' : 'Add courses, assign coordinators, and view course structures.',
      path: isSpc ? '/school-programme-coordinator/courses' : '/programme-coordinator/manage-courses',
      icon: BookOpen,
      iconColor: '#4f46e5',
      iconBg: '#eef2ff',
    },
    {
      id: 'targets',
      title: 'Target Settings',
      desc: isSpc ? 'View PO and PSO benchmark target levels (0.0 – 3.0 scale).' : 'Set PO and PSO benchmark target levels (0.0 – 3.0 scale).',
      path: isSpc ? '/school-programme-coordinator/target-settings' : '/programme-coordinator/target-settings',
      icon: Target,
      iconColor: '#7c3aed',
      iconBg: '#f5f3ff',
    },
    {
      id: 'indirect',
      title: 'Indirect Attainment',
      desc: isSpc ? 'View surveys & co-curricular events and programme exit survey attainment.' : 'Evaluate surveys & co-curricular events and programme exit survey.',
      path: isSpc ? '/school-programme-coordinator/indirect-attainment' : '/programme-coordinator/indirect-attainment',
      icon: ClipboardList,
      iconColor: '#059669',
      iconBg: '#f0fdf4',
    },
    {
      id: 'programme-atr',
      title: 'Programme ATR',
      desc: isSpc ? 'View PO/PSO gap analysis, observations & Action Taken Report.' : 'Formulate PO/PSO gap analysis, observations & Action Taken Report.',
      path: isSpc ? '/school-programme-coordinator/programme-atr' : '/programme-atr',
      icon: Layers,
      iconColor: '#0284c7',
      iconBg: '#f0f9ff',
    },
    ...(!isSpc ? [{
      id: 'verification',
      title: 'Approvals & Verification',
      desc: 'Review CO mapping, attainment, and Course ATR from coordinators.',
      path: '/coordinator-review',
      icon: ShieldCheck,
      iconColor: '#059669',
      iconBg: '#f0fdf4',
      badge: pendingVerifications > 0 ? `${pendingVerifications} pending` : null,
      badgeWarn: pendingVerifications > 0,
    }] : []),
    {
      id: 'reports',
      title: 'Reports & Downloads',
      desc: 'Access consolidated Course & Programme Attainment and ATR Reports.',
      path: isSpc ? '/school-programme-coordinator/reports' : '/reports',
      icon: FileText,
      iconColor: '#d97706',
      iconBg: '#fffbeb',
    },
  ];

  // ── Style tokens ─────────────────────────────────────────────────────────
  const ink = 'var(--text-primary)';
  const muted = 'var(--text-muted)';
  const accent = 'var(--brand-primary)';

  if (screenLoading && !programmeCoordinatorDashboard) {
    return <ScreenLoadingState message="Loading Programme Coordinator Dashboard..." />;
  }

  if (screenError && !programmeCoordinatorDashboard) {
    return <ScreenErrorState title="Failed to load Dashboard" message={screenError} onRetry={fetchPcData} />;
  }

  return (
    <div className="animated-page pc-page-container">

      {/* ── HEADER ────────────────────────────────────────────────────────────── */}
      <GlassCard
        padding="20px 24px"
        className="pc-dashboard-header"
      >
        <div className="pc-header-content">
          <div className="pc-eyebrow">
            {isSpc ? 'School Programme Coordinator Dashboard' : 'Programme Coordinator Dashboard'}
          </div>
          <h1 className="pc-dashboard-title">
            Welcome, {user?.name || (isSpc ? 'School Programme Coordinator' : 'Programme Coordinator')}
          </h1>
          <p className="pc-dashboard-subtitle">
            <strong>{selectedProgramme?.name || 'Programme Overview'}</strong>
            {selectedProgramme?.code ? ` · ${selectedProgramme.code}` : ''}
            &nbsp;·&nbsp; Batch: <strong>{activeBatchLabel}</strong>
          </p>
        </div>
        {!isSpc && (
          <div className="pc-header-action">
            <Button
              variant="primary"
              onClick={() => navigate(`/programme-coordinator/setup-workflow?step=${targetStepNum}`)}
              icon={PlayCircle}
            >
              {targetStepNum === 1 && completedCount === 0
                ? 'Start Programme Setup (Step 1)'
                : completedCount === PC_STEPS.length
                ? 'Manage Programme Setup'
                : `Continue Setup (Step ${targetStepNum}: ${nextStep?.label || ''})`}
              <ArrowRight size={14} style={{ marginLeft: 4 }} />
            </Button>
          </div>
        )}
      </GlassCard>

      {/* ── STAT CARDS ────────────────────────────────────────────────────────── */}
      <div className="pc-stat-cards-grid">
        <StatCard
          label={isSpc ? 'Programme Batches' : 'Programme Courses'}
          value={isSpc ? batchesCount : courseCount}
          subtitle={isSpc ? 'Under selected programme' : 'In active curriculum'}
          icon={isSpc ? Layers : BookOpen}
          variant="primary"
        />

        <StatCard
          label={isSpc ? 'Courses' : 'Course Offerings'}
          value={courseOfferingsCount}
          subtitle={isSpc ? 'Total course offerings' : 'Across the selected batches'}
          icon={BookOpen}
          variant="info"
        />

        {!isSpc && (
          <>
            <StatCard
              label="Pending Verifications"
              value={pendingVerifications}
              subtitle={
                pendingVerifications > 0
                  ? `${pendingCourseAtrApprovals} course ATR approval(s) pending`
                  : 'All up to date'
              }
              icon={ShieldCheck}
              variant={pendingVerifications > 0 ? 'warning' : 'success'}
            />

            <StatCard
              label="Setup Progress"
              value={`${progressPct}%`}
              subtitle={`${completedCount} of ${PC_STEPS.length} Steps Completed`}
              icon={TrendingUp}
              variant={progressPct === 100 ? 'success' : 'warning'}
            />
          </>
        )}
      </div>

      {/* ── QUICK ACTIONS ─────────────────────────────────────────────────────── */}
      <div className="pc-section-container">
        <div className="pc-section-title">
          Quick Actions
        </div>
        <div className="pc-quick-actions-grid">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <GlassCard
                key={action.id}
                interactive
                onClick={() => navigate(action.path)}
                padding="16px 18px"
                className="pc-quick-action-card"
              >
                <div className="pc-quick-action-icon" style={{ background: action.iconBg, color: action.iconColor }}>
                  <Icon size={18} />
                </div>
                <div className="pc-quick-action-content">
                  <div className="pc-quick-action-header-row">
                    <span className="pc-quick-action-title">{action.title}</span>
                    {action.badge && (
                      <Badge status={action.badgeWarn ? 'warning' : 'success'}>
                        {action.badge}
                      </Badge>
                    )}
                  </div>
                  <p className="pc-quick-action-desc">{action.desc}</p>
                </div>
                <ChevronRight size={16} className="pc-quick-action-arrow" />
              </GlassCard>
            );
          })}
        </div>
      </div>

      {/* ── 4-STEP WORKFLOW PROGRESS ──────────────────────────────────────────── */}
      {!isSpc && (
        <GlassCard padding="20px 24px">
          <div className="pc-workflow-header">
            <div>
              <div className="pc-workflow-title">Programme Setup Workflow</div>
              <div className="pc-workflow-meta">
                {completedCount} of {PC_STEPS.length} steps completed &nbsp;·&nbsp; {selectedProgramme?.name || 'Programme Setup'}
              </div>
            </div>
            <div className="pc-workflow-progress-wrapper">
              <span className="pc-workflow-percentage">{progressPct}%</span>
              <div className="pc-workflow-progress-track">
                <div className="pc-workflow-progress-bar" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
          </div>

          <div className="pc-workflow-step-list">
            {PC_STEPS.map((s, idx) => {
              const done    = stepStatus[idx];
              const current = !done && (idx === 0 || stepStatus[idx - 1]);
              const Icon    = s.icon;
              return (
                <div
                  key={s.step}
                  onClick={() => navigate(`/programme-coordinator/setup-workflow?step=${s.step}`)}
                  className="pc-workflow-step-item"
                  style={{
                    background: current ? 'rgba(99, 102, 241, 0.12)' : done ? 'var(--surface-input)' : 'var(--surface-card)',
                    border: `1.5px solid ${current ? 'var(--border-accent)' : done ? 'var(--border-glass)' : 'var(--border-subtle)'}`,
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.boxShadow = 'var(--shadow-lg)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'none'; }}
                >
                  {/* Step indicator circle */}
                  <div
                    className="pc-workflow-step-circle"
                    style={{
                      background: done ? 'rgba(34, 197, 94, 0.12)' : current ? 'rgba(99, 102, 241, 0.12)' : 'var(--surface-input)',
                      border: `1.5px solid ${done ? 'rgba(34, 197, 94, 0.4)' : current ? accent : 'var(--border-glass)'}`,
                      color: done ? '#16a34a' : current ? accent : muted,
                    }}
                  >
                    {done ? <Check size={14} /> : <Icon size={14} />}
                  </div>

                  {/* Step info */}
                  <div className="pc-workflow-step-content">
                    <div className="pc-workflow-step-header">
                      <span style={{ fontSize: '11px', fontWeight: '700', color: current ? accent : muted, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                        Step {s.step}
                      </span>
                      <span style={{ fontSize: '13.5px', fontWeight: '700', color: current ? ink : done ? '#334155' : muted }}>
                        {s.label}
                      </span>
                    </div>
                    <div className="pc-workflow-step-desc">
                      {s.desc}
                    </div>
                  </div>

                  {/* Status tag */}
                  <div style={{ flexShrink: 0 }}>
                    {done ? (
                      <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#16a34a', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '6px', padding: '3px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Check size={11} /> Completed
                      </span>
                    ) : current ? (
                      <span style={{ fontSize: '11.5px', fontWeight: '700', color: accent, background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: '6px', padding: '3px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={11} /> In Progress
                      </span>
                    ) : (
                      <span style={{ fontSize: '11.5px', fontWeight: '600', color: '#94a3b8', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '3px 10px' }}>
                        Pending
                      </span>
                    )}
                  </div>

                  <ChevronRight size={16} style={{ color: current ? accent : '#cbd5e1', flexShrink: 0 }} />
                </div>
              );
            })}
          </div>
        </GlassCard>
      )}

    </div>
  );
}
