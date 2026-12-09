import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Users,
  GraduationCap,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Layers,
  Check,
  Clock,
  ChevronRight,
  TrendingUp,
  PlayCircle,
} from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import { useAuth } from '../../context/AuthContext';
import { ScreenLoadingState, ScreenErrorState } from '../../components/common/ScreenState';
import { GlassCard, StatCard, Button, Badge } from '../../components/ui';
import './director.css';

// ── Director 4-Step Setup Workflow Definition ────────────────────────────────
const DIRECTOR_STEPS = [
  { step: 1, label: 'School Info',     desc: 'Configure metadata & Director allocation',      path: '/director/school-structure',     icon: Building2,     color: '#4f46e5', bg: '#eef2ff' },
  { step: 2, label: 'Departments',     desc: 'Department hierarchy & HOD assignments',  path: '/director/department-management', icon: Users,         color: '#0284c7', bg: '#f0f9ff' },
  { step: 3, label: 'Programmes',      desc: 'Map degree programmes & durations',        path: '/director/programme-overview',    icon: GraduationCap, color: '#7c3aed', bg: '#f5f3ff' },
  { step: 4, label: 'Review & Verify', desc: 'Audit structure & complete setup',        path: '/director/reports',              icon: CheckCircle2,  color: '#059669', bg: '#f0fdf4' },
];

export default function DirectorDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    directorDashboard = null,
    loadDirectorDashboard,
  } = useAcademic();

  const [screenLoading, setScreenLoading] = useState(false);
  const [screenError, setScreenError] = useState(null);

  const fetchDashboardData = async () => {
    setScreenLoading(true);
    setScreenError(null);
    try {
      await (loadDirectorDashboard ? loadDirectorDashboard(user?.schoolId) : Promise.resolve());
    } catch (err) {
      console.warn('DirectorDashboard fetch failed:', err);
      setScreenError(err?.customMessage || err?.message || 'Failed to load Director dashboard.');
    } finally {
      setScreenLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const statistics = directorDashboard?.statistics ?? {};
  const totalDepts = statistics.departmentsCount ?? statistics.departments ?? null;
  const totalProgrammes = statistics.programmesCount ?? statistics.programmes ?? null;
  const assignedHODs = statistics.assignedHODsCount ?? statistics.assignedHODs ?? statistics.assignedHodsCount ?? statistics.assignedHods ?? null;
  const pendingHODs = statistics.unassignedHODsCount ?? statistics.unassignedHODs ?? statistics.unassignedHodsCount ?? null;
  const pendingApprovalsCount = null;

  // The dashboard's `workflowProgress` can be stale or inconsistent. The setup
  // API's completedSteps list is the authoritative source for this workflow.
  const completedSteps = directorDashboard?.setupProgress?.completedSteps ?? [];
  const stepNumberByCompletedStep = {
    school: 1,
    department: 2,
    programme: 3,
    program: 3,
    review: 4,
  };
  const completedStepNumbers = new Set(
    Array.isArray(completedSteps)
      ? completedSteps
          .map((step) => {
            const numericStep = Number(step);
            return Number.isFinite(numericStep)
              ? numericStep
              : stepNumberByCompletedStep[String(step).trim().toLowerCase()];
          })
          .filter((step) => Number.isInteger(step))
      : []
  );
  const stepStatus = DIRECTOR_STEPS.map((step) => completedStepNumbers.has(step.step));

  const completedCount = stepStatus.filter(Boolean).length;
  const progressPct = Math.round((completedCount / DIRECTOR_STEPS.length) * 100);
  const nextStep = DIRECTOR_STEPS.find((_, i) => !stepStatus[i]) || null;
  const targetStepNum = nextStep ? nextStep.step : 1;

  const quickActions = [
    {
      id: 'structure',
      title: 'School Structure & Hierarchy',
      desc: 'Inspect school metadata, departments, and programmes tree.',
      path: '/director/school-structure',
      icon: Layers,
      iconColor: '#4f46e5',
      iconBg: '#eef2ff',
    },
    {
      id: 'departments',
      title: 'Department Management & HODs',
      desc: 'Add departments and assign Heads of Departments.',
      path: '/director/department-management',
      icon: Users,
      iconColor: '#0284c7',
      iconBg: '#f0f9ff',
      badge: pendingHODs > 0 ? `${pendingHODs} HOD pending` : null,
      badgeWarn: pendingHODs > 0,
    },
    {
      id: 'programmes',
      title: 'Programme Overview',
      desc: 'View degree programmes, coordinators, and setup status.',
      path: '/director/programme-overview',
      icon: GraduationCap,
      iconColor: '#7c3aed',
      iconBg: '#f5f3ff',
    },
    {
      id: 'approvals',
      title: 'Reports & Downloads',
      desc: 'Review and approve departmental PO-PSO frameworks & ATRs.',
      path: '/director/reports',
      icon: ShieldCheck,
      iconColor: '#059669',
      iconBg: '#f0fdf4',
      badge: pendingApprovalsCount > 0 ? `${pendingApprovalsCount} pending` : null,
      badgeWarn: pendingApprovalsCount > 0,
    },
  ];

  // ─── Style tokens ─────────────────────────────────────────────────────────
  const surface = {
    background: 'var(--surface-card)',
    border: '1px solid var(--border-glass)',
    borderRadius: 'var(--radius-xl)',
    backdropFilter: 'var(--glass-blur)',
    WebkitBackdropFilter: 'var(--glass-webkit-blur)',
    boxShadow: 'var(--shadow-card)',
  };
  const ink = 'var(--text-primary)';
  const muted = 'var(--text-muted)';
  const accent = 'var(--brand-primary)';

  if (screenLoading && !directorDashboard) {
    return <ScreenLoadingState message="Loading Director Dashboard..." />;
  }

  if (screenError && !directorDashboard) {
    return <ScreenErrorState title="Failed to load Director Dashboard" message={screenError} onRetry={fetchDashboardData} />;
  }

  const schoolDisplayName = directorDashboard?.school?.name ?? '—';
  const schoolDisplayCode = directorDashboard?.school?.code ?? '—';

  return (
    <div className="animated-page director-page-container">

      {/* ── HEADER ──────────────────────────────────────────────────────────── */}
      <GlassCard
        padding="20px 24px"
        className="director-dashboard-header"
      >
        <div className="director-dashboard-header-text">
          <div className="director-eyebrow">
            Director Dashboard
          </div>
          <h1 className="director-dashboard-title">
            Welcome, {user?.name || 'School Director'}
          </h1>
          <p className="director-dashboard-subtitle">
            <strong style={{ color: ink }}>{schoolDisplayName}</strong> &nbsp;·&nbsp; {schoolDisplayCode}
          </p>
        </div>
        <div style={{ marginLeft: 'auto' }}>
          <Button
            variant="primary"
            onClick={() => navigate(`/director/setup-workflow?step=${targetStepNum}`)}
            icon={PlayCircle}
          >
            {targetStepNum === 1 && completedCount === 0
              ? 'Start School Setup Workflow (Step 1)'
              : completedCount === DIRECTOR_STEPS.length
              ? 'Manage School Structure'
              : `Continue Workflow (Step ${targetStepNum}: ${nextStep?.label || ''})`}
            <ArrowRight size={14} style={{ marginLeft: 4 }} />
          </Button>
        </div>
      </GlassCard>

      {/* ── STAT CARDS ──────────────────────────────────────────────────────── */}
      <div className="director-dashboard-kpi-grid">
        <StatCard
          label="Departments"
          value={totalDepts ?? '—'}
          subtitle={`In ${schoolDisplayCode}`}
          icon={Building2}
          variant="primary"
        />

        <StatCard
          label="HODs Assigned"
          value={`${assignedHODs ?? '—'}/${totalDepts ?? '—'}`}
          subtitle={
            assignedHODs !== null && totalDepts !== null && assignedHODs === totalDepts
              ? 'All HODs Assigned'
              : assignedHODs !== null
                ? `${assignedHODs} of ${totalDepts ?? 0} Assigned`
                : 'Not provided by dashboard'
          }
          icon={Users}
          variant="success"
        />

        <StatCard
          label="Programmes"
          value={totalProgrammes ?? '—'}
          subtitle="Degree programmes"
          icon={GraduationCap}
          variant="info"
        />

        <StatCard
          label="Workflow Progress"
          value={`${progressPct}%`}
          subtitle={`${completedCount} of ${DIRECTOR_STEPS.length} Completed`}
          icon={TrendingUp}
          variant={progressPct === 100 ? 'success' : 'warning'}
        />
      </div>

      {/* ── QUICK ACTIONS ───────────────────────────────────────────────────── */}
      <div className="director-quick-actions-section">
        <div className="director-section-heading">
          Quick Actions
        </div>
        <div className="director-quick-actions-grid">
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
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
                    <span style={{ fontSize: '13.5px', fontWeight: '700', color: ink }}>{action.title}</span>
                    {action.badge && (
                      <Badge status={action.badgeWarn ? 'warning' : 'success'}>
                        {action.badge}
                      </Badge>
                    )}
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: muted, lineHeight: 1.4 }}>{action.desc}</p>
                </div>
                <ChevronRight size={16} style={{ color: '#cbd5e1', flexShrink: 0 }} />
              </GlassCard>
            );
          })}
        </div>
      </div>

      {/* ── 4-STEP WORKFLOW PROGRESS ────────────────────────────────────────── */}
      <GlassCard padding="20px 24px">
        <div className="director-workflow-header">
          <div>
            <div style={{ fontSize: '14px', fontWeight: '700', color: ink }}>School Structure Setup Workflow</div>
            <div style={{ fontSize: '12px', color: muted, marginTop: '2px' }}>
              {completedCount} of {DIRECTOR_STEPS.length} steps completed &nbsp;·&nbsp; Follow the guided 4-step governance process below.
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '12.5px', fontWeight: '700', color: accent }}>{progressPct}%</span>
            <div className="director-progress-track">
              <div style={{ width: `${progressPct}%`, height: '100%', background: accent, borderRadius: '3px', transition: 'width .3s ease' }} />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {DIRECTOR_STEPS.map((s, idx) => {
            const done    = stepStatus[idx];
            const current = !done && (idx === 0 || stepStatus[idx - 1]);
            const Icon    = s.icon;
            return (
              <div
                key={s.step}
                onClick={() => navigate(`/director/setup-workflow?step=${s.step}`)}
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
