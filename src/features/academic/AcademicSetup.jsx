import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Check, Search, ChevronDown, BookOpen, Layers, Send, Lock, CheckCircle2, Clock } from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import { useAuth } from '../../context/AuthContext';
import RequestRevisionCard from '../../components/common/RequestRevisionCard';
import './academic.css';

const SEMESTERS = ['Sem III', 'Sem IV', 'Sem V', 'Sem VI', 'Sem VII', 'Sem VIII'];
const DEFAULT_COURSE_CREDITS = 4;

const semesterNumber = (value) => {
  const match = String(value ?? '').match(/\d+/);
  return match ? Number(match[0]) : null;
};

const semesterLabel = (value) => {
  if (typeof value === 'string' && value.startsWith('Sem ')) return value;
  const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
  const number = Number(value);
  return Number.isInteger(number) && number > 0
    ? `Sem ${numerals[number - 1] || number}`
    : '—';
};

export default function AcademicSetup() {
  const { user } = useAuth();
  const {
    masterProgrammes = [],
    programmeId,
    setProgrammeId,
    batchId,
    activePOs  = [],
    activePSOs = [],
    activePEOs = [],
    courses    = [],
    courseOfferings = [],
    courseCoordinators = [],
    loadProgrammes = () => Promise.resolve([]),
    loadBatches = () => Promise.resolve([]),
    loadCourses = () => Promise.resolve([]),
    loadCourseOfferings = () => Promise.resolve([]),
    loadCourseCoordinators = () => Promise.resolve([]),
    createCourse = () => Promise.resolve(null),
    addCourseOffering = () => Promise.resolve(null),
    updateCourseOffering = () => Promise.resolve(null),
    allocateCourses = () => Promise.resolve(null),
    deleteCourse = () => {},
  } = useAcademic();

  const [allocationSubmission, setAllocationSubmission] = useState(null);

  const selectedProgramme =
    masterProgrammes.find((p) => p.id === programmeId) ||
    masterProgrammes[0] ||
    null;

  const isAllocationApproved = false;
  const isAllocationRevision = false;
  const isAllocationSubmitted = allocationSubmission?.submitted === true;
  const allocationRemarks = '';
  const verifierName = 'Head of Department (HOD)';

  const [activeTab,   setActiveTab]   = useState('courses');
  const [searchQuery, setSearchQuery] = useState('');
  const [outcomeTab,  setOutcomeTab]  = useState('PO');

  // ── Add-course form ───────────────────────────────────────────────────────
  const [newCode,  setNewCode]  = useState('');
  const [newName,  setNewName]  = useState('');
  const [newSem,   setNewSem]   = useState('Sem V');
  const [newCoord, setNewCoord] = useState('');

  const progCourses = courses.filter((c) => !c.programmeId || c.programmeId === programmeId);
  const normPSOs    = activePSOs.map((p) => ({ ...p, competencies: p.competencies ?? [] }));

  const offeringsByCourseId = useMemo(() => {
    const matchingOfferings = courseOfferings.filter(
      (offering) => offering.batchId === batchId
    );
    return new Map(matchingOfferings.map((offering) => [offering.courseId, offering]));
  }, [batchId, courseOfferings]);

  useEffect(() => {
    loadProgrammes(user?.departmentId).catch(() => {});
    loadCourseCoordinators().catch(() => {});
  }, [loadCourseCoordinators, loadProgrammes, user?.departmentId]);

  useEffect(() => {
    if (!programmeId && user?.programmeId) {
      setProgrammeId(user.programmeId);
    }
  }, [programmeId, setProgrammeId, user?.programmeId]);

  useEffect(() => {
    if (!programmeId) return;

    loadCourses({ targetProgrammeId: programmeId }).catch(() => {});
    loadBatches({ targetProgrammeId: programmeId }).catch(() => {});
    setAllocationSubmission(null);
  }, [loadBatches, loadCourses, programmeId]);

  useEffect(() => {
    if (batchId) {
      loadCourseOfferings(batchId).catch(() => {});
    }
  }, [batchId, loadCourseOfferings]);

  const filtered = progCourses.filter((c) =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (offeringsByCourseId.get(c.id)?.courseCoordinatorName || '')
      .toLowerCase()
      .includes(searchQuery.toLowerCase()),
  );

  const handleAddCourse = async (e) => {
    e.preventDefault();
    if (!newCode || !newName || !programmeId) return;

    const semester = semesterNumber(newSem);
    if (!semester) return;

    try {
      const createdCourse = await createCourse({
      id: `crs-${newCode.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      masterProgrammeId: programmeId,
      code: newCode.trim().toUpperCase(),
      name: newName.trim(),
      semester,
      credits: DEFAULT_COURSE_CREDITS,
      status: 'ACTIVE',
      });

      const coordinator = courseCoordinators.find(
        (faculty) => String(faculty.id) === String(newCoord)
      );

      if (createdCourse?.id && batchId && coordinator?.id != null) {
        await addCourseOffering({
          programmeBatchId: batchId,
          code: createdCourse.code,
          name: createdCourse.name,
          credits: createdCourse.credits,
          courseType: createdCourse.courseType,
          semester: createdCourse.semester,
          courseCoordinatorEmail: coordinator.email,
          assignedFaculty: coordinator.email,
        });
      }

      setNewCode('');
      setNewName('');
      setNewCoord('');
    } catch (error) {
      console.error('Failed to create course:', error);
    }
  };

  const handleCoordinatorChange = async (course, coordinatorId) => {
    if (!batchId) {
      alert('Select a batch before assigning a Course Coordinator.');
      return;
    }

    const coordinator = courseCoordinators.find(
      (faculty) => String(faculty.id) === String(coordinatorId)
    );
    if (!coordinator) return;

    const offering = offeringsByCourseId.get(course.id);

    try {
      if (offering) {
        await updateCourseOffering(offering.id, {
          programmeBatchId: batchId,
          code: course.code,
          name: course.name,
          credits: course.credits,
          courseType: course.courseType,
          semester: course.semester,
          courseCoordinatorEmail: coordinator.email,
          assignedFaculty: coordinator.email,
        });
      } else {
        await addCourseOffering({
          programmeBatchId: batchId,
          code: course.code,
          name: course.name,
          credits: course.credits,
          courseType: course.courseType,
          semester: course.semester,
          courseCoordinatorEmail: coordinator.email,
          assignedFaculty: coordinator.email,
        });
      }
    } catch (error) {
      console.error('Failed to assign Course Coordinator:', error);
    }
  };

  const handleSubmitAllocations = async () => {
    if (!programmeId || !batchId) {
      alert('Select a programme and batch before submitting allocations.');
      return;
    }

    const allocations = progCourses.map((course) => {
      const offering = offeringsByCourseId.get(course.id);
      return offering
        ? {
            courseId: course.id,
            courseCode: course.code,
            courseName: course.name,
            semester: course.semester,
            courseCoordinatorId: offering.courseCoordinatorId,
            courseCoordinator: offering.courseCoordinatorName,
            courseCoordinatorEmail: offering.courseCoordinatorEmail,
          }
        : null;
    }).filter(Boolean);

    if (allocations.length !== progCourses.length) {
      alert('Assign a Course Coordinator to every course before submitting allocations.');
      return;
    }

    try {
      const result = await allocateCourses({
        programmeId,
        batchId,
        submit: true,
        allocations,
      });
      setAllocationSubmission(result);
      alert(`Course Coordinator allocations for ${selectedProgramme?.name || 'this programme'} submitted for HOD approval!`);
    } catch (error) {
      console.error('Failed to submit course allocations:', error);
    }
  };

  const tabs = [
    { id: 'courses',   label: `Courses & Coordinator (${progCourses.length})`, icon: BookOpen },
    { id: 'outcomes',  label: 'View PO / PSO / PEO',                           icon: Layers   },
  ];

  return (
    <div className="animated-page academic-setup-container">

      {/* ── PAGE HEADER ───────────────────────────────────────────────────── */}
      <div className="academic-setup-header">
        <div>
          <div className="academic-setup-header-meta">
            Programme Coordinator &nbsp;·&nbsp; Programme Setup
          </div>
          <h2 className="academic-setup-header-title">
            Programme Setup
          </h2>
          <p className="academic-setup-header-desc">
            Manage courses, assign coordinators, and view outcomes.
          </p>
        </div>

        <div className="academic-setup-header-controls">
          <div style={{ position: 'relative' }}>
            <select
              value={programmeId}
              onChange={(e) => setProgrammeId(e.target.value)}
              className="academic-setup-select-programme"
            >
              {masterProgrammes.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
            </select>
            <ChevronDown size={13} className="academic-setup-select-chevron" />
          </div>

          {activeTab === 'courses' && (
            !isAllocationApproved ? (
              <button
                type="button"
                onClick={handleSubmitAllocations}
                className="academic-setup-btn-submit"
              >
                <Send size={14} /> Submit Allocations for HOD Review
              </button>
            ) : (
              <span className="academic-setup-badge-locked">
                <Lock size={13} /> Course &amp; Coordinator Locked
              </span>
            )
          )}
        </div>
      </div>

      {/* ── TAB STRIP ─────────────────────────────────────────────────────── */}
      <div className="academic-setup-tab-strip">
        <div className="academic-setup-tabs-inner">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`academic-setup-tab-btn ${activeTab === id ? 'active' : ''}`}
            >
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>
        {activeTab === 'courses' && (
          <div className="academic-setup-search-wrap">
            <Search size={14} className="academic-setup-search-icon" />
            <input
              type="text"
              placeholder="Search courses..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="academic-setup-search-input"
            />
          </div>
        )}
      </div>

      {/* ── TAB 1: COURSES & COORDINATOR ──────────────────────────────────── */}
      {activeTab === 'courses' && (
        <div>
          {/* ── HOD APPROVAL / REVISION / SUBMISSION STATUS BANNERS ─────────────── */}
          {isAllocationRevision && (
            <RequestRevisionCard
              title={`Course & Coordinator Allocation Revision Requested (${selectedProgramme?.code || 'Programme'})`}
              requestedBy={verifierName}
              remarks={allocationRemarks || 'Please review and adjust course allocations as per HOD notes.'}
              actionText="Please update course list or coordinator assignments below and resubmit for HOD approval."
            />
          )}

          {isAllocationApproved && (
            <div className="academic-setup-banner-approved">
              <CheckCircle2 size={20} style={{ color: '#10b981', flexShrink: 0 }} />
              <div>
                <strong className="academic-setup-banner-approved-text">
                  ✓ ALL COURSE &amp; COORDINATOR ALLOCATIONS VERIFIED &amp; APPROVED BY {verifierName.toUpperCase()}
                </strong>
                <p className="academic-setup-banner-approved-desc">
                  Course list and coordinator assignments for {selectedProgramme.name} are verified and locked.
                </p>
              </div>
            </div>
          )}

          {isAllocationSubmitted && !isAllocationApproved && (
            <div className="academic-setup-banner-submitted">
              <Clock size={20} style={{ color: '#d97706', flexShrink: 0 }} />
              <div>
                <strong className="academic-setup-banner-submitted-text">
                  Submitted — Pending HOD Verification
                </strong>
                <p className="academic-setup-banner-submitted-desc">
                  Course Coordinator allocations for {selectedProgramme.name} have been submitted and are awaiting {verifierName} review.
                </p>
              </div>
            </div>
          )}

          {/* Inline add form */}
          {!isAllocationApproved && (
            <form onSubmit={handleAddCourse} className="academic-setup-add-form">
              <div className="academic-setup-add-title">Add Course</div>
              <div className="academic-setup-add-grid">
                <div>
                  <label className="academic-setup-form-label">Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="CS305"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    className="academic-setup-form-input academic-setup-course-code"
                  />
                </div>
                <div>
                  <label className="academic-setup-form-label">Course Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Compiler Design"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="academic-setup-form-input"
                  />
                </div>
                <div>
                  <label className="academic-setup-form-label">Semester</label>
                  <select
                    value={newSem}
                    onChange={(e) => setNewSem(e.target.value)}
                    className="academic-setup-form-input"
                    style={{ cursor: 'pointer' }}
                  >
                    {SEMESTERS.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="academic-setup-form-label">Course Coordinator</label>
                  <select
                    value={newCoord}
                    onChange={(e) => setNewCoord(e.target.value)}
                    className="academic-setup-form-input"
                    style={{ cursor: 'pointer', color: 'var(--brand-primary)', fontWeight: '600' }}
                  >
                    <option value="">Select coordinator</option>
                    {courseCoordinators.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name || faculty.email}</option>)}
                  </select>
                </div>
                <button
                  type="submit"
                  className="academic-setup-btn-add"
                >
                  <Plus size={14} /> Add
                </button>
              </div>
            </form>
          )}

          {/* Single combined table */}
          <div className="academic-setup-table-card">
            <table className="audit-data-table">
              <thead>
                <tr>
                  <th style={{ width: '90px' }}>Code</th>
                  <th>Course Name</th>
                  <th style={{ width: '110px', textAlign: 'center' }}>Semester</th>
                  <th style={{ width: '250px' }}>Course Coordinator</th>
                  <th style={{ width: '100px', textAlign: 'center' }}>Status</th>
                  <th style={{ width: '60px', textAlign: 'center' }}>Remove</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (
                  <tr><td colSpan={6} className="academic-setup-table-empty">
                    No courses yet — add one above.
                  </td></tr>
                )}
                {filtered.map((c) => {
                  const offering = offeringsByCourseId.get(c.id);
                  const coord = offering?.courseCoordinatorId != null
                    ? String(offering.courseCoordinatorId)
                    : '';
                  return (
                    <tr key={c.id}>
                      <td className="academic-setup-course-code">{c.code}</td>
                      <td className="academic-setup-course-name">{c.name}</td>
                      <td className="academic-setup-course-sem">{semesterLabel(c.semester)}</td>
                      <td>
                        <select
                          disabled={isAllocationApproved}
                          value={coord}
                          onChange={(event) => handleCoordinatorChange(c, event.target.value)}
                          className="academic-setup-select-coord"
                        >
                          <option value="">Select coordinator</option>
                          {courseCoordinators.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name || faculty.email}</option>)}
                        </select>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className="academic-setup-badge-active">
                          <Check size={11} /> Active
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {!isAllocationApproved ? (
                          <button
                            onClick={() => deleteCourse(c.id)}
                            className="academic-setup-btn-delete"
                          >
                            <Trash2 size={13} />
                          </button>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '12px' }}>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB 2: VIEW PO / PSO / PEO (READ-ONLY) ───────────────────────── */}
      {activeTab === 'outcomes' && (
        <div>
          {/* Outcome type sub-tabs */}
          <div className="academic-setup-outcomes-subtabs">
            {[
              ['PO',  `POs (${activePOs.length})`],
              ['PSO', `PSOs (${normPSOs.length})`],
              ['PEO', `PEOs (${activePEOs.length})`],
            ].map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => setOutcomeTab(tab)}
                className={`academic-setup-subtab-btn ${outcomeTab === tab ? 'active' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Read-only notice */}
          <div className="academic-setup-notice">
            <span className="academic-setup-notice-text">
              📖 Read-only view. POs, PSOs and PEOs are managed by the HOD.
            </span>
          </div>

          {/* PO list */}
          {outcomeTab === 'PO' && (
            <div style={{ display: 'grid', gap: '10px' }}>
              {activePOs.length === 0 && (
                <div className="academic-setup-empty-card">
                  No Programme Outcomes defined yet. Ask your HOD to add them.
                </div>
              )}
              {activePOs.map((po, idx) => (
                <div key={idx} className="academic-setup-outcome-card academic-setup-outcome-card--po">
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
                    <span className="academic-setup-outcome-code academic-setup-outcome-code--po">{po.code}</span>
                    <div style={{ flex: 1 }}>
                      <div className="academic-setup-outcome-statement">{po.statement}</div>
                      {(po.competencies || []).length > 0 && (
                        <div className="academic-setup-competencies-grid">
                          {(po.competencies || []).map((comp, ci) => (
                            <div key={ci} className="academic-setup-competency-row">
                              <span className="academic-setup-competency-code academic-setup-competency-code--po">{po.code}.{ci + 1}</span>
                              <span className="academic-setup-competency-text">{comp.statement}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* PSO list */}
          {outcomeTab === 'PSO' && (
            <div style={{ display: 'grid', gap: '10px' }}>
              {normPSOs.length === 0 && (
                <div className="academic-setup-empty-card">
                  No Programme Specific Outcomes defined yet. Ask your HOD to add them.
                </div>
              )}
              {normPSOs.map((pso, idx) => (
                <div key={idx} className="academic-setup-outcome-card academic-setup-outcome-card--pso">
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
                    <span className="academic-setup-outcome-code academic-setup-outcome-code--pso">{pso.code}</span>
                    <div style={{ flex: 1 }}>
                      <div className="academic-setup-outcome-statement">{pso.statement}</div>
                      {pso.competencies.length > 0 && (
                        <div className="academic-setup-competencies-grid">
                          {pso.competencies.map((comp, ci) => (
                            <div key={ci} className="academic-setup-competency-row">
                              <span className="academic-setup-competency-code academic-setup-competency-code--pso">{pso.code}.{ci + 1}</span>
                              <span className="academic-setup-competency-text">{comp.statement}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* PEO list */}
          {outcomeTab === 'PEO' && (
            <div style={{ display: 'grid', gap: '10px' }}>
              {activePEOs.length === 0 && (
                <div className="academic-setup-empty-card">
                  No Programme Educational Objectives defined yet. Ask your HOD to add them.
                </div>
              )}
              {activePEOs.map((peo, idx) => (
                <div key={idx} className="academic-setup-outcome-card academic-setup-outcome-card--peo">
                  <span className="academic-setup-outcome-code academic-setup-outcome-code--peo">{peo.code}</span>
                  <span className="academic-setup-outcome-statement">{peo.statement}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
