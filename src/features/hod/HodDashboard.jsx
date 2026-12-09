import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  GraduationCap,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Layers,
  FileText,
  Calendar,
  Users,
  UserCheck,
  ChevronRight,
  Check,
  Clock,
  TrendingUp,
  PlayCircle,
} from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import { useAuth } from '../../context/AuthContext';
import { ScreenLoadingState, ScreenErrorState } from '../../components/common/ScreenState';
import { GlassCard, StatCard, Button, Badge } from '../../components/ui';
import './hod.css';

// ── HOD Department Setup Workflow Definition ─────────────────────────────────
const HOD_STEPS = [
  { step: 2, label: 'Batch Setup',            desc: 'Create programme batches',         path: '/hod/setup-workflow?step=2', icon: Calendar,      color: '#0284c7', bg: '#f0f9ff' },
  { step: 3, label: 'Coordinator Allocation', desc: 'Assign programme coordinators',    path: '/hod/setup-workflow?step=3', icon: UserCheck,     color: '#7c3aed', bg: '#f5f3ff' },
  { step: 4, label: 'PO / PSO / PEO',         desc: 'Define the outcome framework',    path: '/hod/setup-workflow?step=4', icon: Layers,        color: '#0f766e', bg: '#f0fdfa' },
  { step: 5, label: 'Review & Confirm',       desc: 'Verify setup and finish',          path: '/hod/setup-workflow?step=5', icon: CheckCircle2,  color: '#059669', bg: '#f0fdf4' },
];

export default function HodDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    hodDashboard = null,
    hodWorkflowProgress = null,
    loadHodDashboard,
    loadHodSetupProgress,
    selectedDepartmentId,
  } = useAcademic();

  const [screenLoading, setScreenLoading] = useState(false);
  const [screenError, setScreenError] = useState(null);

  const fetchHodData = useCallback(async (departmentId = selectedDepartmentId) => {
    if (!departmentId) return;

    setScreenLoading(true);
    setScreenError(null);
    try {
      await Promise.allSettled([
        loadHodDashboard ? loadHodDashboard(departmentId) : Promise.resolve(),
        loadHodSetupProgress ? loadHodSetupProgress(departmentId) : Promise.resolve(),
      ]);
    } catch (err) {
      console.warn('HodDashboard fetch failed:', err);
      setScreenError(err?.customMessage || err?.message || 'Failed to load HOD dashboard.');
    } finally {
      setScreenLoading(false);
    }
  }, [loadHodDashboard, loadHodSetupProgress, selectedDepartmentId]);

  useEffect(() => {
    fetchHodData(selectedDepartmentId);
  }, [fetchHodData, selectedDepartmentId]);

  const department = hodDashboard?.department ?? null;
  const statistics = hodDashboard?.statistics ?? {};
  const totalProgrammes = statistics.programmesCount ?? statistics.programmes ?? null;
  const totalCourses = statistics.coursesCount ?? null;
  const pendingApprovalsCount = statistics.pendingApprovalsCount ?? null;
  const activeBatches = statistics.activeBatches ?? '—';

  // ── Per-step completion tracking ───────────────────────────────────────────
  const safeProgress = hodWorkflowProgress ?? hodDashboard?.workflowProgress ?? hodDashboard?.setupProgress ?? {};
  const stepStatus = HOD_STEPS.map((s, idx) => {
    if (Array.isArray(safeProgress.stepStatus)) {
      return !!safeProgress.stepStatus[idx];
    }
    if (Array.isArray(safeProgress.completedSteps)) {
      return safeProgress.completedSteps.some((step) => Number(step) === s.step);
    }
    return !!safeProgress[s.step] || !!safeProgress[`step-${s.step}`];
  });

  const completedCount = stepStatus.filter(Boolean).length;
  const progressPct = Math.round((completedCount / HOD_STEPS.length) * 100);
  const nextStep = HOD_STEPS.find((_, i) => !stepStatus[i]) || null;
  const targetStepNum = nextStep ? nextStep.step : 2;

  const quickActions = [
    {
      id: 'batches',
      title: 'Batch Management',
      desc: 'Initialize 4-year batch cycles and manage active batches.',
      path: '/hod/batch-management',
      icon: Calendar,
      iconColor: '#0284c7',
      iconBg: '#f0f9ff',
    },
    {
      id: 'outcomes',
      title: 'Programme Outcomes',
      desc: 'Define and review POs, PSOs, and PEOs.',
      path: '/hod/programme-outcomes',
      icon: Layers,
      iconColor: '#7c3aed',
      iconBg: '#f5f3ff',
    },
    {
      id: 'programme-coordinators',
      title: 'Programme Coordinators',
      desc: 'Assign and manage Programme Coordinators for degree programmes.',
      path: '/hod/programme-coordinators',
      icon: Users,
      iconColor: '#4f46e5',
      iconBg: '#eef2ff',
    },
    {
      id: 'approvals',
      title: 'Approvals & Verification',
      desc: 'Review Programme Coordinator submissions.',
      path: '/hod/approvals',
      icon: ShieldCheck,
      iconColor: '#059669',
      iconBg: '#f0fdf4',
      badge: pendingApprovalsCount > 0 ? `${pendingApprovalsCount} pending` : null,
      badgeWarn: pendingApprovalsCount > 0,
    },
    {
      id: 'reports',
      title: 'Reports Hub',
      desc: 'Access consolidated Attainment and ATR reports.',
      path: '/hod/reports',
      icon: FileText,
      iconColor: '#d97706',
      iconBg: '#fffbeb',
    },
  ];

  // ── Style tokens ─────────────────────────────────────────────────────────
  const ink     = 'var(--text-primary)';
  const muted   = 'var(--text-muted)';
  const accent  = 'var(--brand-primary)';

  if (screenLoading && !hodDashboard) {
    return <ScreenLoadingState message="Loading HOD Dashboard..." />;
  }

  if (screenError && !hodDashboard) {
    return <ScreenErrorState title="Failed to load HOD Dashboard" message={screenError} onRetry={fetchHodData} />;
  }

  return (
    <div className="animated-page hod-page-container">

      {/* ── HEADER ────────────────────────────────────────────────────────────── */}
      <GlassCard
        padding="20px 24px"
        className="hod-dashboard-header"
      >
        <div className="hod-header-content">
          <div className="hod-eyebrow">
            Head of Department Dashboard
          </div>
          <h1 className="hod-dashboard-title">
            Welcome, {user?.name || 'Department HOD'}
          </h1>
          <p className="hod-dashboard-subtitle">
            {department?.name ?? '—'} &nbsp;·&nbsp; Active Batches: <strong style={{ color: ink }}>{activeBatches}</strong>
          </p>
        </div>
        <div style={{ marginLeft: 'auto' }}>
          <Button
            variant="primary"
            onClick={() => navigate(`/hod/setup-workflow?step=${targetStepNum}`)}
            icon={PlayCircle}
          >
            {targetStepNum === 1 && completedCount === 0
              ? 'Start Setup Workflow (Step 1)'
              : completedCount === HOD_STEPS.length
              ? 'Manage Department Setup'
              : `Continue Workflow (Step ${targetStepNum}: ${nextStep?.label || ''})`}
            <ArrowRight size={14} style={{ marginLeft: 4 }} />
          </Button>
        </div>
      </GlassCard>

      {/* ── STAT CARDS ────────────────────────────────────────────────────────── */}
      <div className="hod-stat-cards-grid">
        <StatCard
          label="Degree Programmes"
          value={totalProgrammes ?? '—'}
          subtitle="In your department"
          icon={GraduationCap}
          variant="primary"
        />

        <StatCard
          label="Total Courses"
          value={totalCourses ?? '—'}
          subtitle="Across active curricula"
          icon={Layers}
          variant="info"
        />

        <StatCard
          label="Pending Approvals"
          value={pendingApprovalsCount ?? '—'}
          subtitle={pendingApprovalsCount > 0 ? 'Action required' : 'All clear'}
          icon={ShieldCheck}
          variant={pendingApprovalsCount > 0 ? 'warning' : 'success'}
        />

        <StatCard
          label="Setup Progress"
          value={`${progressPct}%`}
          subtitle={`${completedCount} of ${HOD_STEPS.length} Steps Completed`}
          icon={TrendingUp}
          variant={progressPct === 100 ? 'success' : 'warning'}
        />
      </div>

      {/* ── QUICK ACTIONS ─────────────────────────────────────────────────────── */}
      <div className="hod-section-container">
        <div className="hod-section-title">
          Quick Actions
        </div>
        <div className="hod-quick-actions-grid">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <GlassCard
                key={action.id}
                interactive
                onClick={() => navigate(action.path)}
                padding="16px 18px"
                style={{ display: 'flex', alignItems: 'center', gap: '14px' }}
              >
                <div style={{ width: '38px', height: '38px', borderRadius: '9px', background: action.iconBg, color: action.iconColor, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Icon size={18} />
                </div>
                <div className="hod-quick-action-content">
                  <div className="hod-quick-action-header-row">
                    <span className="hod-quick-action-title">{action.title}</span>
                    {action.badge && (
                      <Badge status={action.badgeWarn ? 'warning' : 'success'}>
                        {action.badge}
                      </Badge>
                    )}
                  </div>
                  <p className="hod-quick-action-desc">{action.desc}</p>
                </div>
                <ChevronRight size={16} style={{ color: '#cbd5e1', flexShrink: 0 }} />
              </GlassCard>
            );
          })}
        </div>
      </div>

      {/* ── 4-STEP WORKFLOW PROGRESS ──────────────────────────────────────────── */}
      <GlassCard padding="20px 24px">
        <div className="hod-workflow-header">
          <div>
            <div style={{ fontSize: '14px', fontWeight: '700', color: ink }}>Department Setup Workflow</div>
            <div style={{ fontSize: '12px', color: muted, marginTop: '2px' }}>
              {completedCount} of {HOD_STEPS.length} steps completed &nbsp;·&nbsp; {department?.name ?? 'Department Setup'}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '12.5px', fontWeight: '700', color: accent }}>{progressPct}%</span>
            <div className="hod-workflow-progress-track">
              <div style={{ width: `${progressPct}%`, height: '100%', background: accent, borderRadius: '3px', transition: 'width .3s ease' }} />
            </div>
          </div>
        </div>

        <div className="hod-workflow-step-list">
          {HOD_STEPS.map((s, idx) => {
            const done    = stepStatus[idx];
            const current = !done && (idx === 0 || stepStatus[idx - 1]);
            const Icon    = s.icon;
            return (
              <div
                key={s.step}
                onClick={() => navigate(`/hod/setup-workflow?step=${s.step}`)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '14px',
                  padding: '12px 16px', borderRadius: '10px',
                  background: current ? 'rgba(99, 102, 241, 0.12)' : done ? 'var(--surface-input)' : 'var(--surface-card)',
                  border: `1.5px solid ${current ? 'var(--border-accent)' : done ? 'var(--border-glass)' : 'var(--border-subtle)'}`,
                  cursor: 'pointer', transition: 'all .15s ease',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.boxShadow = 'var(--shadow-lg)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'none'; }}
              >
                {/* Step indicator circle */}
                <div style={{
                  width: '32px', height: '32px', borderRadius: '50%', flexShrink: 0,
                  display: 'grid', placeItems: 'center',
                  background: done ? 'rgba(34, 197, 94, 0.12)' : current ? 'rgba(99, 102, 241, 0.12)' : 'var(--surface-input)',
                  border: `1.5px solid ${done ? 'rgba(34, 197, 94, 0.4)' : current ? accent : 'var(--border-glass)'}`,
                  color: done ? '#16a34a' : current ? accent : muted,
                }}>
                  {done ? <Check size={14} /> : <Icon size={14} />}
                </div>

                {/* Step info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '11px', fontWeight: '700', color: current ? accent : muted, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                      Step {s.step}
                    </span>
                    <span style={{ fontSize: '13.5px', fontWeight: '700', color: current ? ink : done ? '#334155' : muted }}>
                      {s.label}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', color: muted, marginTop: '2px' }}>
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

    </div>
  );
}
