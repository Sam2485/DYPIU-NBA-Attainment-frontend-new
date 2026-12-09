import { useState, useEffect } from 'react';
import { Building2, Layers, ChevronRight } from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import { ScreenLoadingState, ScreenErrorState, ScreenEmptyState } from '../../components/common/ScreenState';
import './director.css';

export default function DirectorSchoolStructure() {
  const {
    selectedSchool = null,
    selectedSchoolId,
    departments = [],
    masterProgrammes = [],
    loadSchools,
    loadDepartments,
    loadMasterProgrammes,
  } = useAcademic();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [expandedDeptId, setExpandedDeptId] = useState(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const schools = await (loadSchools ? loadSchools() : Promise.resolve([]));
      const schoolId =
        selectedSchoolId ??
        selectedSchool?.id ??
        schools[0]?.id ??
        null;

      await Promise.allSettled([
        loadDepartments ? loadDepartments(schoolId) : Promise.resolve(),
        loadMasterProgrammes ? loadMasterProgrammes() : Promise.resolve(),
      ]);
    } catch (err) {
      console.warn('DirectorSchoolStructure fetch failed:', err);
      setError(err?.customMessage || err?.message || 'Failed to load school structure.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [loadDepartments, loadMasterProgrammes, loadSchools, selectedSchool?.id, selectedSchoolId]);

  if (loading && departments.length === 0 && !selectedSchool) {
    return <ScreenLoadingState message="Loading School Structure..." />;
  }

  if (error && departments.length === 0 && !selectedSchool) {
    return <ScreenErrorState title="Failed to load School Structure" message={error} onRetry={fetchData} />;
  }

  const schoolDisplayName = selectedSchool?.name ?? '—';
  const schoolDisplayCode = selectedSchool?.code ?? '—';
  const schoolDirectorName = selectedSchool?.director ?? '—';
  const schoolEstYear = selectedSchool?.estYear ?? '—';

  return (
    <div className="animated-page director-page-container">

      {/* ── HEADER ──────────────────────────────────────────────────────────── */}
      <div className="director-surface-card director-structure-header">
        <div className="director-eyebrow">
          Director View
        </div>
        <h2 className="director-dashboard-title">
          School Structure & Hierarchy
        </h2>
        <p className="director-dashboard-subtitle">
          {schoolDisplayName} ({schoolDisplayCode})
        </p>
      </div>

      {/* ── SCHOOL INFO CARD ─────────────────────────────────────────────────── */}
      <div className="director-surface-card director-school-info-card">
        <div className="director-school-info-left">
          <div className="director-school-icon-box">
            <Building2 size={20} />
          </div>
          <div>
            <div style={{ fontSize: '15px', fontWeight: '800', color: 'var(--text-primary)' }}>{schoolDisplayName}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Director: <strong style={{ color: 'var(--text-primary)' }}>{schoolDirectorName}</strong>
              &nbsp;·&nbsp; Est. {schoolEstYear}
            </div>
          </div>
        </div>
        <div className="director-school-stats-row">
          <div className="director-stat-mini-box">
            <div className="director-stat-mini-label">Departments</div>
            <div className="director-stat-mini-val">{departments?.length ?? 0}</div>
          </div>
          <div className="director-stat-mini-box">
            <div className="director-stat-mini-label">Programmes</div>
            <div className="director-stat-mini-val-accent">{masterProgrammes?.length ?? 0}</div>
          </div>
        </div>
      </div>

      {/* ── SECTION LABEL ────────────────────────────────────────────────────── */}
      <div className="director-tree-header-row">
        <Layers size={15} style={{ color: 'var(--brand-primary)' }} />
        <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
          Department & Programme Tree
        </span>
      </div>

      {/* ── HIERARCHY TREE ───────────────────────────────────────────────────── */}
      {departments.length === 0 ? (
        <div className="director-surface-card" style={{ padding: '24px' }}>
          <ScreenEmptyState title="No Departments Found" description="No departments are registered under this school structure." />
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '14px' }}>
          {departments.map((dept) => {
            const deptProgrammes = masterProgrammes.filter(
              (p) => p.departmentId === dept.id
            );
            const isExpanded = expandedDeptId === dept.id;
            const isAssigned = dept.hod && dept.hod !== 'Unassigned';

            return (
              <div key={dept.id} className="director-surface-card director-dept-item">
                {/* Dept row */}
                <div
                  onClick={() => setExpandedDeptId(isExpanded ? null : dept.id)}
                  className={`director-dept-row ${isExpanded ? 'director-dept-row--expanded' : ''}`}
                >
                  <div className="director-dept-icon-box">
                    {dept.code}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="director-dept-name">{dept.name}</div>
                    <div className="director-dept-meta">
                      HOD: <span style={{ color: isAssigned ? '#16a34a' : '#dc2626', fontWeight: '600' }}>{dept.hod || 'Unassigned'}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span className="director-dept-badge">
                      {deptProgrammes.length} prog.
                    </span>
                    <ChevronRight size={15} style={{ color: '#94a3b8', transform: isExpanded ? 'rotate(90deg)' : 'none', transition: 'transform .2s' }} />
                  </div>
                </div>

                {/* Programmes list */}
                {isExpanded && (
                  <div className="director-dept-programmes-list">
                    {deptProgrammes.length === 0 ? (
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic' }}>No programmes added to this department.</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {deptProgrammes.map((p) => (
                          <div key={p.id} className="director-programme-item">
                            <div>
                              <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)' }}>{p.name}</div>
                              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                                Code: <strong>{p.code}</strong> &nbsp;·&nbsp; Duration: {p.durationYears ?? '—'} Years &nbsp;·&nbsp; Coordinator: <span style={{ color: p.coordinator ? '#4f46e5' : '#94a3b8', fontWeight: '600' }}>{p.coordinator || 'Unassigned'}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}
