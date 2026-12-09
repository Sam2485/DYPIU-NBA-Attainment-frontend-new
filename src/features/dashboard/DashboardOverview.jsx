import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen, Target, BarChart2, FileText, ArrowRight,
  ChevronRight, Check, Clock, Upload,
  Map, ClipboardList, TrendingUp, Award, ShieldCheck,
  PlayCircle, Settings,
} from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import { useAuth } from '../../context/AuthContext';
import { ScreenLoadingState, ScreenErrorState } from '../../components/common/ScreenState';
import '../course-coordinator/course-coordinator.css';

// ── Style tokens ──────────────────────────────────────────────────────────────
const ink     = 'var(--text-primary)';
const muted   = 'var(--text-muted)';
const accent  = 'var(--brand-primary)';

// ── Workflow steps mirroring WORKFLOW_STEPS in AttainmentProgressTracker ─────
const WORKFLOW_STEPS = [
  { step: 1, label: 'Add COs',             desc: 'Define Course Outcomes & Targets',    path: '/outcomes',       icon: BookOpen,     color: '#4f46e5', bg: '#eef2ff' },
  { step: 2, label: 'CO–PO/PSO Mapping',   desc: 'Map COs to programme outcomes',       path: '/co-mapping',     icon: Map,          color: '#7c3aed', bg: '#f5f3ff' },
  { step: 3, label: 'Direct Assessment',   desc: 'Upload end-sem marks',                path: '/marks-upload',   icon: Upload,       color: '#0369a1', bg: '#e0f2fe' },
  { step: 4, label: 'Indirect Assessment', desc: 'Upload course-end survey',            path: '/survey-upload',  icon: ClipboardList, color: '#059669', bg: '#f0fdf4' },
  { step: 5, label: 'CO Attainment',       desc: 'Compute & view CO attainment',        path: '/co-attainment',  icon: BarChart2,    color: '#d97706', bg: '#fffbeb' },
  { step: 6, label: 'Course ATR',          desc: 'Fill course action-taken report',     path: '/course-atr',     icon: FileText,     color: '#dc2626', bg: '#fef2f2' },
];

export default function DashboardOverview() {
  const navigate = useNavigate();
  const { user, role }  = useAuth();
  const {
    selectedCourseOffering = null,
    selectedProgramme = null,
    courseOfferings = [],
    academicYear = null,
    activePOs        = [],
    attainmentConfigs = {},
    workflowProgressStore = {},
    ccWorkflowProgress = null,
    courseCoordinatorDashboard = null,
    loadCourseCoordinatorDashboard,
    batchId = null,
    courseOfferingId = null,
    selectCourseOffering = () => {},
    loadAssignedCourseOfferings = () => Promise.resolve([]),
  } = useAcademic();

  const [screenLoading, setScreenLoading] = useState(false);
  const [screenError, setScreenError] = useState(null);

  const dashboardData  = courseCoordinatorDashboard ?? {};
  const course         = selectedCourseOffering || courseOfferings[0] || null;
  const courseId       = dashboardData.courseOfferingId || dashboardData.programmeBatchCourseId || course?.id || null;
  const courseCode     = dashboardData.courseCode || course?.courseCode || '—';
  const courseName     = dashboardData.courseName || course?.courseName || 'No course selected';
  const progName       = dashboardData.programmeName || selectedProgramme?.name || course?.programme || 'Programme';
  const progCode       = selectedProgramme?.code || '';
  const courseCOs      = course?.courseOutcomes || [];
  const courseProgress = dashboardData.setupProgress || (courseOfferingId && workflowProgressStore[courseOfferingId]) || (courseId && workflowProgressStore[courseId]) || ccWorkflowProgress || {};
  const courseOutcomesCount = dashboardData.courseOutcomesCount ?? courseCOs.length;
  const poCount = dashboardData.poCount ?? activePOs?.length ?? 0;
  const psoCount = dashboardData.psoCount ?? 0;
  const assignedCourseCount = dashboardData.assignedCourseCount ?? 0;
  const isCourseCoordinator = role === 'FACULTY' || role === 'COURSE_COORDINATOR';

  const fetchCCData = async (targetOfferingId = courseOfferingId) => {
    setScreenLoading(true);
    setScreenError(null);
    try {
      await loadCourseCoordinatorDashboard?.(targetOfferingId, user?.email);
    } catch (err) {
      console.warn('DashboardOverview fetch failed:', err);
      setScreenError(err?.customMessage || err?.message || 'Failed to load Course Coordinator dashboard.');
    } finally {
      setScreenLoading(false);
    }
  };

  useEffect(() => {
    const isCourseCoordinator = role === 'FACULTY' || role === 'COURSE_COORDINATOR';
    if (!isCourseCoordinator || !user?.email || !batchId) return;
    let isCurrent = true;
    loadAssignedCourseOfferings(user, batchId).then((offerings) => {
      if (!isCurrent) return;
      const selected = (offerings ?? []).find(
        (offering) => String(offering.id) === String(courseOfferingId)
      ) ?? offerings?.[0];
      if (selected && String(selected.id) !== String(courseOfferingId)) {
        selectCourseOffering(selected);
        return;
      }
      fetchCCData(selected?.id ?? courseOfferingId);
    }).catch((err) => {
      if (!isCurrent) return;
      setScreenError(err?.customMessage || err?.message || 'Failed to load assigned courses.');
    });
    return () => { isCurrent = false; };
  }, [batchId, courseOfferingId, loadAssignedCourseOfferings, loadCourseCoordinatorDashboard, role, selectCourseOffering, user]);

  const stepStatus = WORKFLOW_STEPS.map((s, idx) => {
    if (Array.isArray(courseProgress?.stepStatus)) {
      return !!courseProgress.stepStatus[idx];
    }
    if (Array.isArray(courseProgress?.completedSteps)) {
      return courseProgress.completedSteps.some((step) => Number(step) === s.step);
    }
    return !!courseProgress?.[s.path] || !!courseProgress?.[s.step];
  });

  const completedCount = stepStatus.filter(Boolean).length;
  const progressPct    = Math.round((completedCount / WORKFLOW_STEPS.length) * 100);
  const nextStep       = WORKFLOW_STEPS.find((_, i) => !stepStatus[i]) || null;
  const targetStepNum  = nextStep ? nextStep.step : 1;

  // Quick action cards
  const quickActions = [
    {
      id: 'attainment-config',
      title: 'Attainment Settings',
      desc: 'Configure Direct/Indirect weightages and CO thresholds.',
      path: '/attainment-config',
      icon: Settings,
      iconColor: '#6366f1',
      iconBg: '#eef2ff',
    },
    {
      id: 'outcomes',
      title: 'Outcome Management',
      desc: 'Add, edit, and view Course Outcomes (COs).',
      path: '/outcomes',
      icon: BookOpen,
      iconColor: '#4f46e5',
      iconBg: '#eef2ff',
    },
    {
      id: 'course-atr',
      title: 'Course ATR',
      desc: 'Fill target gap analysis & corrective Action Taken Report.',
      path: '/course-atr',
      icon: FileText,
      iconColor: '#dc2626',
      iconBg: '#fef2f2',
    },
    {
      id: 'reports',
      title: 'Reports & Downloads',
      desc: 'View and export Course Attainment and ATR reports.',
      path: '/reports',
      icon: FileText,
      iconColor: '#059669',
      iconBg: '#f0fdf4',
    },
    {
      id: 'mapping',
      title: 'CO–PO Mapping',
      desc: 'Map course outcomes to programme outcomes.',
      path: '/co-mapping',
      icon: Map,
      iconColor: '#7c3aed',
      iconBg: '#f5f3ff',
    },
    {
      id: 'marks',
      title: 'Direct Assessment',
      desc: 'Upload end-semester marks data.',
      path: '/marks-upload',
      icon: Upload,
      iconColor: '#0369a1',
      iconBg: '#e0f2fe',
    },
    {
      id: 'survey',
      title: 'Indirect Assessment',
      desc: 'Upload course-end survey results.',
      path: '/survey-upload',
      icon: ClipboardList,
      iconColor: '#059669',
      iconBg: '#f0fdf4',
    },
  ];

  if (screenLoading && !course && courseOfferings.length === 0) {
    return <ScreenLoadingState message="Loading Course Coordinator Dashboard..." />;
  }

  if (screenError && !course && courseOfferings.length === 0) {
    return <ScreenErrorState title="Failed to load Dashboard" message={screenError} onRetry={fetchCCData} />;
  }

  return (
    <div className="animated-page cc-page-container">

      {/* ── HEADER BANNER ─────────────────────────────────────────────────── */}
      <div className="cc-surface-card cc-dashboard-header">
        <div className="cc-dashboard-header-content">
          <div className="cc-dashboard-eyebrow">
            Course Coordinator Dashboard
          </div>
          <h1 className="cc-dashboard-title">
            Welcome, {user?.name || 'Course Coordinator'}
          </h1>
          <p className="cc-dashboard-subtitle">
            {courseCode !== '—' ? <><strong style={{ color: ink }}>{courseCode}</strong> — {courseName} &nbsp;·&nbsp;</> : null}
            {progCode ? <span>{progCode}</span> : progName}
            {dashboardData.batchName ? <span style={{ color: '#94a3b8' }}> &nbsp;·&nbsp; {dashboardData.batchName}</span> : null}
            {academicYear ? <span style={{ color: '#94a3b8' }}> &nbsp;·&nbsp; {academicYear}</span> : null}
          </p>
        </div>
        <div className="cc-dashboard-header-action">
          <button
            onClick={() => navigate(`/course-coordinator/workflow?step=${targetStepNum}`)}
            className="cc-dashboard-cta-btn"
          >
            <PlayCircle size={15} />
            {targetStepNum === 1
              ? 'Start Course Attainment Workflow (Step 1)'
              : `Continue Workflow (Step ${targetStepNum}: ${nextStep?.label || ''})`}
            <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* ── STAT CARDS ─────────────────────────────────────────────────────── */}
      <div className="cc-stat-cards-grid">

        {/* Course */}
        <div className="cc-surface-card cc-stat-card">
          <div className="cc-stat-header">
            <span className="cc-stat-label">Active Course</span>
            <div className="cc-stat-icon-wrapper" style={{ background: '#eef2ff', color: accent }}>
              <BookOpen size={15} />
            </div>
          </div>
          <div className="cc-stat-value" style={{ fontSize: '20px' }}>{courseCode}</div>
          <div className="cc-stat-subtext" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{courseName}</div>
        </div>

        {/* COs added */}
        <div className="cc-surface-card cc-stat-card">
          <div className="cc-stat-header">
            <span className="cc-stat-label">Course Outcomes</span>
            <div className="cc-stat-icon-wrapper" style={{ background: '#f0fdf4', color: '#16a34a' }}>
              <Target size={15} />
            </div>
          </div>
          <div className="cc-stat-value">{courseOutcomesCount}</div>
          <div className="cc-stat-subtext">COs defined</div>
        </div>

        {/* POs mapped */}
        <div className="cc-surface-card cc-stat-card">
          <div className="cc-stat-header">
            <span className="cc-stat-label">Programme Outcomes</span>
            <div className="cc-stat-icon-wrapper" style={{ background: '#f5f3ff', color: '#7c3aed' }}>
              <Award size={15} />
            </div>
          </div>
          <div className="cc-stat-value">{poCount}</div>
          <div className="cc-stat-subtext">POs in programme</div>
        </div>

        {/* PSOs */}
        <div className="cc-surface-card cc-stat-card">
          <div className="cc-stat-header">
            <span className="cc-stat-label">Programme Specific Outcomes</span>
            <div className="cc-stat-icon-wrapper" style={{ background: '#fdf4ff', color: '#c026d3' }}>
              <Target size={15} />
            </div>
          </div>
          <div className="cc-stat-value">{psoCount}</div>
          <div className="cc-stat-subtext">PSOs in programme</div>
        </div>

        {/* Assigned courses */}
        <div className="cc-surface-card cc-stat-card">
          <div className="cc-stat-header">
            <span className="cc-stat-label">Assigned Courses</span>
            <div className="cc-stat-icon-wrapper" style={{ background: '#e0f2fe', color: '#0369a1' }}>
              <BookOpen size={15} />
            </div>
          </div>
          <div className="cc-stat-value">{assignedCourseCount}</div>
          <div className="cc-stat-subtext">{dashboardData.departmentName || 'Course coordinator scope'}</div>
        </div>

        {/* Workflow progress */}
        <div className="cc-surface-card cc-stat-card">
          <div className="cc-stat-header">
            <span className="cc-stat-label">Workflow Progress</span>
            <div className="cc-stat-icon-wrapper" style={{ background: progressPct === 100 ? '#f0fdf4' : '#fffbeb', color: progressPct === 100 ? '#16a34a' : '#d97706' }}>
              <TrendingUp size={15} />
            </div>
          </div>
          <div className="cc-stat-value" style={{ color: progressPct === 100 ? '#16a34a' : ink }}>{progressPct}%</div>
          <div style={{ marginTop: '8px', height: '5px', background: '#f1f5f9', borderRadius: '3px', overflow: 'hidden' }}>
            <div style={{ width: `${progressPct}%`, height: '100%', background: progressPct === 100 ? '#10b981' : accent, borderRadius: '3px', transition: 'width .4s ease' }} />
          </div>
        </div>

      </div>

      {/* ── QUICK ACTIONS ───────────────────────────────────────────────────── */}
      <div className="cc-section-container">
        <div className="cc-section-title">
          Quick Actions
        </div>
        <div className="cc-quick-actions-grid">
          {quickActions.map((action) => {
            const Icon = action.icon;

            return (
              <div
                key={action.id}
                onClick={() => navigate(action.path)}
                className="cc-surface-card cc-quick-action-card"
              >
                <div
                  className="cc-quick-action-icon"
                  style={{
                    background: action.iconBg,
                    color: action.iconColor,
                  }}
                >
                  <Icon size={18} />
                </div>
                <div className="cc-quick-action-content">
                  <div className="cc-quick-action-title">
                    {action.title}
                  </div>
                  <p className="cc-quick-action-desc">
                    {action.desc}
                  </p>
                </div>
                <ChevronRight size={16} style={{ color: '#cbd5e1', flexShrink: 0 }} />
              </div>
            );
          })}
        </div>
      </div>

      {/* ── 6-STEP WORKFLOW PROGRESS ────────────────────────────────────────── */}
      <div className="cc-surface-card cc-dashboard-workflow-card">
        <div className="cc-dashboard-workflow-header">
          <div>
            <div className="cc-dashboard-workflow-title">Course Attainment Workflow</div>
            <div className="cc-dashboard-workflow-subtitle">
              {completedCount} of {WORKFLOW_STEPS.length} steps completed &nbsp;·&nbsp; Follow the guided 6-step process below.
            </div>
          </div>
          <div className="cc-dashboard-progress-wrap">
            <span className="cc-dashboard-progress-pct">{progressPct}%</span>
            <div className="cc-dashboard-progress-track">
              <div className="cc-dashboard-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>
        </div>

        <div className="cc-dashboard-steps-list">
          {WORKFLOW_STEPS.map((s, idx) => {
            const done    = stepStatus[idx];
            const current = !done && (idx === 0 || stepStatus[idx - 1]);
            const Icon    = s.icon;

            return (
              <div
                key={s.step}
                onClick={() => navigate(`/course-coordinator/workflow?step=${s.step}`)}
                className="cc-dashboard-step-item"
                style={{
                  background: done ? '#fafafa' : current ? '#fafafe' : '#ffffff',
                  border: `1px solid ${done ? '#e2e8f0' : current ? '#c7d2fe' : '#f1f5f9'}`,
                  boxShadow: current ? '0 0 0 2px #c7d2fe33' : 'none',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.boxShadow = '0 2px 10px rgba(0,0,0,0.05)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.boxShadow = current ? '0 0 0 2px #c7d2fe33' : 'none'; }}
              >
                {/* Step icon circle */}
                <div
                  className="cc-dashboard-step-circle"
                  style={{
                    background: done ? '#f0fdf4' : current ? s.bg : '#f8fafc',
                    border: `1.5px solid ${done ? '#86efac' : current ? s.color + '55' : '#e2e8f0'}`,
                    color: done ? '#16a34a' : current ? s.color : '#94a3b8',
                  }}
                >
                  {done ? (
                    <Check size={15} />
                  ) : (
                    <Icon size={15} />
                  )}
                </div>

                {/* Step info */}
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '10px', fontWeight: '700', color: done ? '#16a34a' : current ? s.color : '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Step {s.step}
                    </span>
                    {current && (
                      <span style={{ fontSize: '10px', fontWeight: '700', background: '#eef2ff', color: accent, border: '1px solid #c7d2fe', borderRadius: '4px', padding: '1px 6px' }}>
                        UP NEXT
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: '600', color: done ? muted : ink, marginTop: '1px' }}>{s.label}</div>
                  <div style={{ fontSize: '11.5px', color: '#94a3b8', marginTop: '1px' }}>{s.desc}</div>
                </div>

                {/* Status badge */}
                <span style={{
                  fontSize: '11px', fontWeight: '600', borderRadius: '5px', padding: '3px 9px', flexShrink: 0,
                  background: done ? '#f0fdf4' : current ? '#eef2ff' : '#f8fafc',
                  color:      done ? '#16a34a' : current ? accent       : '#94a3b8',
                  border:     `1px solid ${done ? '#bbf7d0' : current ? '#c7d2fe' : '#e2e8f0'}`,
                }}>
                  {done ? (
                    '✓ Done'
                  ) : current ? (
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><Clock size={10} /> Pending</span>
                  ) : (
                    'Locked'
                  )}
                </span>

                {/* Arrow */}
                <ChevronRight size={14} style={{ color: '#cbd5e1', flexShrink: 0 }} />
              </div>
            );
          })}
        </div>

        {/* Completion banner */}
        {completedCount === WORKFLOW_STEPS.length && (
          <div className="cc-completion-banner">
            <ShieldCheck size={20} style={{ color: '#16a34a', flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#15803d' }}>All Steps Complete</div>
              <div style={{ fontSize: '12px', color: '#166534', marginTop: '1px' }}>
                Course attainment process is complete. Your submission is ready for Programme Coordinator review.
              </div>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}
