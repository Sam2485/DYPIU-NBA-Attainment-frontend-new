import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Users, UserCheck, CheckCircle2, Search, Plus, Edit2, Trash2, Save, X, GraduationCap } from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import DeleteConfirmModal from '../../components/common/DeleteConfirmModal';
import './hod.css';

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export default function HodCourseManagement() {
  const {
    masterProgrammes = [],
    departments = [],
    programmeId,
    setProgrammeId,
    selectedDepartmentId,
    loadProgrammes = () => Promise.resolve([]),
    loadCourses = () => Promise.resolve([]),
    loadCourseCoordinators = () => Promise.resolve([]),
    loadProgrammeCoordinators = () => Promise.resolve([]),
    programmeCoordinators = [],
    assignHodCoordinator = () => Promise.resolve(null),
    courses = [],
    batchId,
    courseOfferings = [],
    loadCourseOfferings = () => Promise.resolve([]),
    addCourseOffering = () => Promise.resolve(null),
    assignCourseCoordinator = () => {},
    addCourse = () => {},
    updateCourse = () => {},
    deleteCourse = () => {},
    courseCoordinators = [],
  } = useAcademic();

  const activeFaculties = useMemo(
    () => courseCoordinators.filter((faculty) => faculty?.id != null),
    [courseCoordinators]
  );

  const [searchQuery, setSearchQuery] = useState('');

  const assignedHods = departments.map((d) => d.hod).filter(Boolean);

  const selectedProgramme = masterProgrammes.find((p) => p.id === programmeId) ?? null;

  const durationYears = selectedProgramme?.durationYears ?? 4;
  const totalSemesters = durationYears * 2;
  const programmeSemesters = Array.from({ length: totalSemesters }, (_, i) => `Sem ${ROMAN_NUMERALS[i] || i + 1}`);

  // Inline Add Course Form State
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newSem, setNewSem] = useState('1');
  const [newCoordinator, setNewCoordinator] = useState('');

  // Inline Edit Row State
  const [editingCourseId, setEditingCourseId] = useState(null);
  const [editCode, setEditCode] = useState('');
  const [editName, setEditName] = useState('');
  const [editSem, setEditSem] = useState('');
  const [editCoordinator, setEditCoordinator] = useState('');

  useEffect(() => {
    const loadCourseData = async () => {
      const programmes = await loadProgrammes(selectedDepartmentId ?? null);
      if (!programmeId && programmes[0]?.id) setProgrammeId(programmes[0].id);
      await Promise.all([loadCourseCoordinators(), loadProgrammeCoordinators()]);
    };

    loadCourseData().catch(() => {});
  }, [loadCourseCoordinators, loadProgrammes, loadProgrammeCoordinators, programmeId, selectedDepartmentId, setProgrammeId]);

  useEffect(() => {
    if (programmeId) loadCourses({ targetProgrammeId: programmeId }).catch(() => {});
  }, [loadCourses, programmeId]);

  useEffect(() => {
    if (batchId) loadCourseOfferings(batchId).catch(() => {});
  }, [batchId, loadCourseOfferings]);

  useEffect(() => {
    setNewSem('1');
  }, [programmeId]);

  useEffect(() => {
    setNewCoordinator((current) => current || String(activeFaculties[0]?.id ?? ''));
  }, [activeFaculties]);

  // Filter courses by selected programme & search query
  const filteredCourses = courses
    .filter((c) => c.programmeId === programmeId)
    .filter(
      (c) =>
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.courseCoordinatorName || '').toLowerCase().includes(searchQuery.toLowerCase())
    );

  const handleAddCourse = async (e) => {
    e.preventDefault();
    if (!newCode || !newName || !programmeId) return;

    const createdCourse = {
      id: `crs-${newCode.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      programmeId,
      code: newCode.trim().toUpperCase(),
      name: newName.trim(),
      semester: Number.parseInt(newSem, 10),
      credits: 4,
      status: 'ACTIVE',
    };

    const savedCourse = await addCourse(createdCourse);
    if (savedCourse) {
      const coordinator = activeFaculties.find(
        (faculty) => String(faculty.id) === String(newCoordinator)
      );
      if (batchId && coordinator) {
        await addCourseOffering({
          programmeBatchId: batchId,
          code: savedCourse.code,
          name: savedCourse.name,
          credits: savedCourse.credits,
          courseType: savedCourse.courseType,
          semester: savedCourse.semester,
          courseCoordinatorEmail: coordinator.email || '',
          assignedFaculty: coordinator.email || '',
        });
      }
      setNewCode('');
      setNewName('');
    }
  };

  const handleStartEdit = (course) => {
    setEditingCourseId(course.id);
    setEditCode(course.code);
    setEditName(course.name);
    setEditSem(String(course.semester ?? 1));
    setEditCoordinator(String(course.courseCoordinatorId ?? ''));
  };

  const handleSaveEdit = async (courseId) => {
    const course = courses.find((item) => item.id === courseId);
    if (!course) return;
    await updateCourse(courseId, {
      code: editCode.trim().toUpperCase(),
      name: editName.trim(),
      programmeId: course.programmeId,
      semester: Number.parseInt(editSem, 10),
      credits: course.credits ?? 4,
      status: course.status ?? 'ACTIVE',
    });
    if (batchId && editCoordinator) {
      await assignCourseCoordinator(courseId, Number(editCoordinator), batchId);
    }
    setEditingCourseId(null);
  };

  const handleProgrammeCoordinatorChange = async (coordinatorName) => {
    if (!selectedProgramme) return;
    const coordinator = programmeCoordinators.find(
      (item) => (item.name || item.username || item.email) === coordinatorName
    );
    if (!coordinator) return;
    await assignHodCoordinator({
      programmeId: selectedProgramme.id,
      coordinatorId: coordinator.id,
      coordinator: coordinator.name || coordinator.username || coordinator.email,
      coordinatorEmail: coordinator.email || '',
    });
  };

  const handleCourseCoordinatorChange = async (courseId, coordinatorId) => {
    if (!batchId || !coordinatorId) return;
    await assignCourseCoordinator(courseId, Number(coordinatorId), batchId);
  };

  const [deletingCourse, setDeletingCourse] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const handleOpenDelete = (course) => {
    setDeletingCourse(course);
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = () => {
    if (deletingCourse) {
      deleteCourse(deletingCourse.id);
      setShowDeleteModal(false);
      setDeletingCourse(null);
    }
  };

  const accent = 'var(--brand-primary)';
  const ink = 'var(--text-primary)';
  const muted = 'var(--text-muted)';

  return (
    <div className="animated-page hod-page-container">

      {/* ── HEADER BANNER ────────────────────────────────────────────────────── */}
      <div className="banner-dark-gradient" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
          {/* Left: title block */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <span className="hod-course-badge">
                HOD Portal · Programme Coordinators
              </span>
            </div>
            <h2 className="hod-course-title">
              Programme &amp; Course Allocation
            </h2>
            <p className="hod-course-desc">
              Assign Programme Coordinator and manage courses for{' '}
              <strong style={{ color: accent }}>{selectedProgramme?.name ?? '—'}</strong>{' '}
              <span style={{ opacity: 0.8 }}>({durationYears} Years → {totalSemesters} Semesters)</span>
            </p>
          </div>

          {/* Right: Programme Selector */}
          <div className="hod-programme-select-box">
            <label style={{ display: 'block', fontSize: '10px', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              Programme
            </label>
            <div style={{ position: 'relative' }}>
              <GraduationCap size={15} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#64748b', pointerEvents: 'none', zIndex: 1 }} />
              <select
                value={programmeId}
                onChange={(e) => setProgrammeId(e.target.value)}
                className="hod-programme-select-control"
              >
                {masterProgrammes.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} — {p.name} ({p.durationYears || 4} Yrs / {(p.durationYears || 4) * 2} Sems)</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* ── PROGRAMME COORDINATOR ALLOCATION CONTROL (BY HOD) ───────────────── */}
      <div className="hod-alloc-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          {/* Icon tile */}
          <div className="hod-alloc-icon-tile">
            <UserCheck size={20} />
          </div>
          <div>
            <div className="hod-alloc-label">
              Programme Coordinator — Assigned by HOD
            </div>
            <div className="hod-alloc-title">
              {selectedProgramme?.name ?? '—'}
              <span className="hod-alloc-pill">
                {selectedProgramme?.code ?? '—'}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
          {/* Avatar initial of currently assigned coordinator */}
          {selectedProgramme?.coordinator && (
            <div className="hod-alloc-avatar">
              {(selectedProgramme.coordinator || '').charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <label className="hod-form-label">
              Assigned Programme Coordinator
            </label>
            <select
              value={selectedProgramme?.coordinator || ''}
              onChange={(e) => handleProgrammeCoordinatorChange(e.target.value)}
              className="hod-alloc-select"
            >
              <option value="">Unassigned</option>
              {programmeCoordinators.map((fac) => {
                const facultyName = fac.name || fac.username || fac.email;
                const isHod = assignedHods.includes(facultyName);
                return (
                  <option key={fac.id} value={facultyName} disabled={isHod} style={{ color: isHod ? '#94a3b8' : '#0f172a' }}>
                    {facultyName} {isHod ? '(Disabled — Is HOD)' : ''}
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      </div>

      {/* ── INLINE ADD COURSE FORM ────────────────────────────────────────────── */}
      <form
        onSubmit={handleAddCourse}
        className="hod-add-course-card"
      >
        <div className="hod-add-course-title">
          Add Course for {selectedProgramme?.code ?? '—'} (Semesters: {totalSemesters} Total)
        </div>
        <div className="hod-add-course-grid">
          <div>
            <label className="hod-form-label">Code *</label>
            <input
              type="text"
              required
              placeholder="CS305"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              className="hod-form-input"
              style={{ fontWeight: '700', color: accent }}
            />
          </div>
          <div>
            <label className="hod-form-label">Course Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Compiler Design"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="hod-form-input"
            />
          </div>
          <div>
            <label className="hod-form-label">Semester ({totalSemesters} Sems) *</label>
            <select
              value={newSem}
              onChange={(e) => setNewSem(e.target.value)}
              className="hod-form-input"
              style={{ cursor: 'pointer', fontWeight: '700', color: accent }}
            >
              {programmeSemesters.map((s, index) => <option key={s} value={index + 1}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="hod-form-label">Course Coordinator *</label>
            <select
              value={newCoordinator}
              onChange={(e) => setNewCoordinator(e.target.value)}
              className="hod-form-input"
              style={{ cursor: 'pointer', color: accent, fontWeight: '600' }}
            >
              <option value="">Unassigned</option>
              {activeFaculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name || faculty.username || faculty.email}</option>)}
            </select>
          </div>
          <button
            type="submit"
            className="hod-add-course-btn"
          >
            <Plus size={14} /> Add
          </button>
        </div>
      </form>

      {/* ── SEARCH + COUNT BAR ───────────────────────────────────────────────── */}
      <div className="hod-search-bar-row">
        <div style={{ position: 'relative', width: '280px' }}>
          <Search size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
          <input
            type="text"
            placeholder="Search code, name, faculty..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="hod-form-input"
            style={{ paddingLeft: '34px', fontSize: '12.5px' }}
          />
        </div>
        <span style={{ fontSize: '12px', fontWeight: '600', color: muted }}>
          {filteredCourses.length} course{filteredCourses.length !== 1 ? 's' : ''} in {selectedProgramme?.code ?? '—'}
        </span>
      </div>

      {/* ── COURSES TABLE ─────────────────────────────────────────────────────── */}
      <div className="hod-course-table-card">
        <table className="audit-data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ width: '90px' }}>Code</th>
              <th>Course Name</th>
              <th style={{ width: '130px', textAlign: 'center' }}>Semester ({totalSemesters} Sems)</th>
              <th style={{ width: '240px' }}>Course Coordinator</th>
              <th style={{ width: '110px', textAlign: 'center' }}>Status</th>
              <th style={{ width: '90px', textAlign: 'center' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredCourses.length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '32px', color: muted, fontSize: '12.5px' }}>
                  No courses found for <strong>{selectedProgramme?.name ?? 'the selected programme'}</strong>. Add one above.
                </td>
              </tr>
            )}

            {filteredCourses.map((c) => {
              const isEditing = editingCourseId === c.id;
              const offering = courseOfferings.find(
                (item) => item.courseId === c.id && item.batchId === batchId
              );

              return (
                <tr
                  key={c.id}
                  style={{ transition: 'background 0.12s' }}
                  onMouseEnter={(e) => { if (!isEditing) e.currentTarget.style.background = '#f8faff'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}
                >
                  {/* Code */}
                  <td>
                    {isEditing ? (
                      <input
                        type="text"
                        value={editCode}
                        onChange={(e) => setEditCode(e.target.value)}
                        className="hod-form-input"
                        style={{ height: '34px', fontWeight: '700', color: accent, fontSize: '12px' }}
                      />
                    ) : (
                      <span style={{ fontWeight: '700', color: accent }}>{c.code}</span>
                    )}
                  </td>

                  {/* Name */}
                  <td>
                    {isEditing ? (
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="hod-form-input"
                        style={{ height: '34px', fontSize: '12px' }}
                      />
                    ) : (
                      <span style={{ fontWeight: '600', color: ink }}>{c.name}</span>
                    )}
                  </td>

                  {/* Semester Dropdown dynamically bounded by 2 * durationYears */}
                  <td style={{ textAlign: 'center' }}>
                    {isEditing ? (
                      <select
                        value={editSem}
                        onChange={(e) => setEditSem(e.target.value)}
                        className="hod-form-input"
                        style={{ height: '34px', fontSize: '12px', cursor: 'pointer', fontWeight: '700', color: accent }}
                      >
                        {programmeSemesters.map((s, index) => <option key={s} value={index + 1}>{s}</option>)}
                      </select>
                    ) : (
                      <span style={{ fontSize: '12px', color: accent, fontWeight: '800', background: '#e0e7ff', padding: '2px 8px', borderRadius: '4px' }}>
                        {c.semester}
                      </span>
                    )}
                  </td>

                  {/* Coordinator */}
                  <td>
                    {isEditing ? (
                      <select
                        value={editCoordinator}
                        onChange={(e) => setEditCoordinator(e.target.value)}
                        className="hod-form-input"
                        style={{ height: '34px', fontSize: '12px', cursor: 'pointer', color: accent, fontWeight: '600' }}
                      >
                        <option value="">Unassigned</option>
                        {activeFaculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name || faculty.username || faculty.email}</option>)}
                      </select>
                    ) : (
                      <select
                        value={offering?.courseCoordinatorId != null ? String(offering.courseCoordinatorId) : ''}
                        onChange={(e) => handleCourseCoordinatorChange(c.id, e.target.value)}
                        className="hod-form-input"
                        style={{ height: '34px', fontSize: '12px', cursor: 'pointer', color: accent, fontWeight: '600' }}
                      >
                        <option value="">Unassigned</option>
                        {activeFaculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name || faculty.username || faculty.email}</option>)}
                      </select>
                    )}
                  </td>

                  {/* Status */}
                  <td style={{ textAlign: 'center' }}>
                    <span className="hod-status-allocated">
                      <CheckCircle2 size={11} /> Allocated
                    </span>
                  </td>

                  {/* Actions */}
                  <td style={{ textAlign: 'center' }}>
                    {isEditing ? (
                      <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                        <button
                          onClick={() => handleSaveEdit(c.id)}
                          className="hod-btn-icon-save"
                          title="Save"
                        >
                          <Save size={12} />
                        </button>
                        <button
                          onClick={() => setEditingCourseId(null)}
                          className="hod-btn-icon-cancel"
                          title="Cancel"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                        <button
                          onClick={() => handleStartEdit(c)}
                          className="hod-btn-icon-edit"
                          title="Edit course"
                        >
                          <Edit2 size={12} />
                        </button>
                        <button
                          onClick={() => handleOpenDelete(c)}
                          className="hod-btn-icon-delete"
                          title="Delete course"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ── DELETE CONFIRM MODAL ──────────────────────────────────────────────── */}
      <DeleteConfirmModal
        isOpen={showDeleteModal && !!deletingCourse}
        title="Delete Course?"
        itemName={deletingCourse ? `${deletingCourse.code} - ${deletingCourse.name}` : ''}
        description="This action cannot be undone. All data associated with this course will be permanently removed."
        confirmText="Delete Course"
        onConfirm={handleConfirmDelete}
        onClose={() => setShowDeleteModal(false)}
      />
    </div>
  );
}
