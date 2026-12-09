import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  BookOpen, Map, Upload, ClipboardList,
  BarChart2, FileText, Check, ArrowRight, ArrowLeft, X, ChevronDown,
  CheckCircle2, AlertTriangle,
} from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import { useAuth } from '../../context/AuthContext';
import { useDashboard } from '../../context/dashboard';
import ErrorBoundary from '../../components/common/ErrorBoundary';

// ── Inline step components ─────────────────────────────────────────────────────
import OutcomesManagement from '../outcomes/OutcomesManagement';
import COMappingMatrix from '../mapping/COMappingMatrix';
import EndSemMarksHub from '../marks/EndSemMarksHub';
import CourseEndSurveyHub from '../survey/CourseEndSurveyHub';
import COAttainmentEngine from '../coAttainment/COAttainmentEngine';
import CourseATR from '../atr/CourseATR';
import '../course-coordinator/course-coordinator.css';

// ── Style tokens ───────────────────────────────────────────────────────────────
const ink     = 'var(--text-primary)';
const muted   = 'var(--text-muted)';
const accent  = 'var(--brand-primary)';

// ── Step definitions ───────────────────────────────────────────────────────────
const STEPS = [
  { number: 1, title: 'Add COs',            desc: 'Define Course Outcomes & Targets', path: '/outcomes',      icon: BookOpen,     color: '#4f46e5', bg: '#eef2ff' },
  { number: 2, title: 'CO–PO/PSO Mapping',  desc: 'Map COs to programme outcomes',   path: '/co-mapping',    icon: Map,          color: '#7c3aed', bg: '#f5f3ff' },
  { number: 3, title: 'Direct Assessment',  desc: 'Upload end-semester marks',       path: '/marks-upload',  icon: Upload,       color: '#0369a1', bg: '#e0f2fe' },
  { number: 4, title: 'Indirect Assessment',desc: 'Upload course-end survey',        path: '/survey-upload', icon: ClipboardList,color: '#059669', bg: '#f0fdf4' },
  { number: 5, title: 'CO Attainment',      desc: 'Compute & review attainment',     path: '/co-attainment', icon: BarChart2,    color: '#d97706', bg: '#fffbeb' },
  { number: 6, title: 'Course ATR',         desc: 'Fill Course Action Taken Report', path: '/course-atr',    icon: FileText,     color: '#dc2626', bg: '#fef2f2' },
];

export default function CourseCoordinatorWorkflow() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  const {
    courseOfferings           = [],
    selectedCourseOffering    = null,
    selectCourseOffering      = () => {},
    loadAssignedCourseOfferings = () => Promise.resolve([]),
    loadCourseOutcomes        = () => Promise.resolve([]),
    batchId                   = null,
    courseOfferingId          = null,
    workflowProgressStore     = {},
  } = useAcademic();
  const {
    ccWorkflowProgress = null,
    markWorkflowStepComplete = () => Promise.resolve(null),
    loadCcSetupProgress = () => Promise.resolve(null),
  } = useDashboard();

  const course = selectedCourseOffering || courseOfferings[0] || null;
  const courseId = course?.id || null;
  const courseProgress = ccWorkflowProgress || {};

  // ── Per-step completion flags ──
  const stepDone = STEPS.map((s, idx) => {
    if (Array.isArray(courseProgress?.stepStatus)) {
      return !!courseProgress.stepStatus[idx];
    }
    if (Array.isArray(courseProgress?.completedSteps)) {
      return courseProgress.completedSteps.map(String).includes(String(s.number));
    }
    return !!courseProgress?.[s.path] || !!courseProgress?.[s.number];
  });

  const completedCount = stepDone.filter(Boolean).length;

  // Compute the current in-progress step (first incomplete step)
  const firstIncompleteIdx = stepDone.findIndex((done) => !done);
  const firstIncompleteStep = firstIncompleteIdx !== -1 ? firstIncompleteIdx + 1 : 1;

  // ── URL ↔ state sync ────────────────────────────────────────────────────────
  const rawStepParam = searchParams.get('step');
  const parsedStep = parseInt(rawStepParam, 10);
  const hasValidParam = parsedStep >= 1 && parsedStep <= STEPS.length;

  const [currentStep, setCurrentStep] = useState(
    hasValidParam ? parsedStep : firstIncompleteStep
  );
  const selectedOfferingIdRef = useRef(courseOfferingId);
  const stepSaveRef = useRef(null);

  useEffect(() => {
    selectedOfferingIdRef.current = courseOfferingId;
  }, [courseOfferingId]);

  useEffect(() => {
    let isCurrent = true;
    loadAssignedCourseOfferings(user, batchId).then((offerings) => {
      if (!isCurrent || offerings.length === 0) return;
      const selected = offerings.find((offering) => offering.id === selectedOfferingIdRef.current) || offerings[0];
      selectCourseOffering(selected);
    }).catch(() => {});
    return () => { isCurrent = false; };
  }, [batchId, loadAssignedCourseOfferings, selectCourseOffering, user]);

  useEffect(() => {
    if (currentStep !== 1 || !courseOfferingId) return;
    loadCourseOutcomes(courseOfferingId).catch(() => {});
  }, [courseOfferingId, currentStep, loadCourseOutcomes]);

  useEffect(() => {
    if (batchId && user?.email) loadCcSetupProgress(batchId, user.email).catch(() => {});
  }, [batchId, loadCcSetupProgress, user?.email]);

  useEffect(() => {
    const s = parseInt(searchParams.get('step'), 10);
    if (!s || isNaN(s) || s < 1 || s > STEPS.length) {
      setSearchParams({ step: firstIncompleteStep }, { replace: true });
      setCurrentStep(firstIncompleteStep);
    } else if (s !== currentStep) {
      setCurrentStep(s);
    }
  }, [searchParams, firstIncompleteStep]);

  const goToStep = (n) => {
    setCurrentStep(n);
    setSearchParams({ step: n });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ── Save & Next ──────────────────────────────────────────────────────────────
  const handleSaveAndNext = async () => {
    if (stepSaveRef.current) {
      try {
        await stepSaveRef.current();
      } catch (err) {
        console.error('Failed to save step before navigating:', err);
      }
    }
    if (courseId) {
      await markWorkflowStepComplete(courseOfferingId || courseId, STEPS[currentStep - 1].path);
      if (batchId && user?.email) {
        await loadCcSetupProgress(batchId, user.email).catch(() => {});
      }
    }
    if (currentStep < STEPS.length) {
      goToStep(currentStep + 1);
    }
  };

  const handleFinish = async () => {
    if (stepSaveRef.current) {
      try {
        await stepSaveRef.current();
      } catch (err) {
        console.error('Failed to save step before finishing:', err);
      }
    }
    if (courseId) {
      await markWorkflowStepComplete(courseOfferingId || courseId, STEPS[STEPS.length - 1].path);
      if (batchId && user?.email) {
        await loadCcSetupProgress(batchId, user.email).catch(() => {});
      }
    }
    navigate('/dashboard');
  };

  const currentStepMeta = STEPS[currentStep - 1] || STEPS[0];

  return (
    <div className="animated-page cc-workflow-page-container">

      {/* ── HEADER ────────────────────────────────────────────────────────────── */}
      <div className="cc-surface-card cc-workflow-header-card">
        <div>
          <h2 className="cc-workflow-title">
            {currentStepMeta.title}
          </h2>
        </div>

        <div className="cc-workflow-controls">
          {/* Course Selector */}
          <div className="cc-course-select-wrapper">
            <select
              value={course?.id || ''}
              onChange={(e) => {
                const nextOffering = courseOfferings.find((offering) => offering.id === e.target.value);
                if (!nextOffering) return;
                selectCourseOffering(nextOffering);
                const nextProg = workflowProgressStore[nextOffering.id] || {};
                const nextIncompleteIdx = STEPS.findIndex((s, idx) => {
                  if (Array.isArray(nextProg?.stepStatus)) return !nextProg.stepStatus[idx];
                  return !nextProg[s.path];
                });
                const nextStepNum = nextIncompleteIdx !== -1 ? nextIncompleteIdx + 1 : 1;
                goToStep(nextStepNum);
              }}
              disabled={courseOfferings.length === 0}
              className="cc-course-select"
            >
              {courseOfferings.length === 0 ? (
                <option value="">No courses assigned yet</option>
              ) : (
                courseOfferings.map((offering) => (
                  <option key={offering.id} value={offering.id}>
                    {offering.courseCode || 'Course'} — {offering.courseName || 'Programme Batch Course'} · Sem {offering.semester ?? '—'}
                  </option>
                ))
              )}
            </select>
            <ChevronDown size={13} className="cc-course-select-icon" />
          </div>

          <button
            onClick={() => navigate('/dashboard')}
            className="cc-exit-btn"
          >
            <X size={14} /> Exit
          </button>
        </div>
      </div>

      {/* ── NO COURSES ASSIGNED ALERT BANNER ───────────────────────────────────── */}
      {courseOfferings.length === 0 && (
        <div className="cc-alert-no-courses">
          <AlertTriangle size={24} style={{ color: '#d97706', flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <div className="cc-alert-title">
              No courses assigned yet
            </div>
            <div className="cc-alert-desc">
              You currently have no course offerings allocated to you or course allocations are awaiting HOD approval. Once your course coordinator assignments are approved by the HOD, your assigned courses will appear here automatically.
            </div>
          </div>
        </div>
      )}

      {/* ── STEP STEPPER (icon circles) ───────────────────────────────────────── */}
      <div className="cc-surface-card cc-stepper-card">
        <div className="cc-stepper-track-wrapper">
          {/* connector line */}
          <div
            className="cc-stepper-line"
            style={{
              left: `${100 / (STEPS.length * 2)}%`,
              right: `${100 / (STEPS.length * 2)}%`,
            }}
          />
          <div className="cc-stepper-grid">
            {STEPS.map((s) => {
              const done   = stepDone[s.number - 1];
              const active = currentStep === s.number;
              const Icon   = s.icon;
              return (
                <button
                  key={s.number}
                  type="button"
                  onClick={() => goToStep(s.number)}
                  className="cc-step-btn"
                  style={{ opacity: active || done ? 1 : 0.55 }}
                >
                  <div
                    className="cc-step-circle"
                    style={{
                      background: done ? '#f0fdf4' : active ? s.bg : '#f8fafc',
                      border: `2px solid ${done ? '#86efac' : active ? s.color : '#e2e8f0'}`,
                      color: done ? '#16a34a' : active ? s.color : muted,
                      boxShadow: active ? `0 4px 12px ${s.color}33` : 'none',
                    }}
                  >
                    {done ? <Check size={14} style={{ color: '#16a34a' }} /> : <Icon size={14} />}
                  </div>
                  <div
                    className="cc-step-label"
                    style={{
                      fontWeight: active ? '800' : done ? '700' : '600',
                      color: done ? '#16a34a' : active ? ink : muted,
                    }}
                  >
                    {s.title}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── STEP CONTENT WITH STEP-LEVEL ERROR BOUNDARY ───────────────────────── */}
      <div className="cc-surface-card cc-step-content-card">
        <ErrorBoundary
          fallbackTitle={`Step ${currentStep} Error (${currentStepMeta.title})`}
          fallbackMessage={`An error occurred while loading ${currentStepMeta.title}. Other workflow steps and navigation remain available.`}
        >
          {currentStep === 1 && <OutcomesManagement saveRef={stepSaveRef} hideFooter />}
          {currentStep === 2 && <COMappingMatrix saveRef={stepSaveRef} hideFooter />}
          {currentStep === 3 && <EndSemMarksHub hideFooter />}
          {currentStep === 4 && <CourseEndSurveyHub hideFooter />}
          {currentStep === 5 && <COAttainmentEngine hideFooter />}
          {currentStep === 6 && (
            <div>
              <div className="cc-step-header">
                <h3 className="cc-step-header-title">
                  Course ATR
                </h3>
              </div>
              <div className="cc-step-body">
                <CourseATR saveRef={stepSaveRef} hideFooter hideHeader />
              </div>
            </div>
          )}
        </ErrorBoundary>
      </div>

      {/* ── FOOTER NAV ────────────────────────────────────────────────────────── */}
      <div className="cc-surface-card cc-footer-nav">
        {/* Extreme Left: Previous */}
        <div className="cc-footer-left">
          {currentStep > 1 && (
            <button
              className="btn btn-primary cc-btn-prev"
              type="button"
              onClick={() => goToStep(currentStep - 1)}
            >
              <ArrowLeft size={14} /> Previous Step
            </button>
          )}
        </div>

        {/* Middle: Step dots & steps remaining */}
        <div className="cc-footer-center">
          <div className="cc-step-dots-track">
            {STEPS.map((s) => (
              <div
                key={s.number}
                onClick={() => goToStep(s.number)}
                className="cc-step-dot"
                style={{
                  width: currentStep === s.number ? '20px' : '6px',
                  background: stepDone[s.number - 1] ? '#16a34a' : currentStep === s.number ? accent : '#e2e8f0',
                }}
              />
            ))}
          </div>

          {completedCount === STEPS.length ? (
            <span className="cc-steps-complete-pill">
              <Check size={11} /> All complete
            </span>
          ) : (
            <span className="cc-steps-remaining-pill">
              {STEPS.length - completedCount} step{STEPS.length - completedCount !== 1 ? 's' : ''} remaining
            </span>
          )}
        </div>

        {/* Extreme Right: Save & Next / Finish */}
        <div className="cc-footer-right">
          {currentStep < STEPS.length ? (
            <button
              type="button"
              onClick={handleSaveAndNext}
              className="cc-btn-next"
            >
              Save &amp; Next <ArrowRight size={14} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="cc-btn-finish"
            >
              <CheckCircle2 size={15} /> Finish Attainment
            </button>
          )}
        </div>
      </div>

    </div>
  );
}
