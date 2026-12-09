import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, UserCheck, Search, Check, X, AlertCircle, Trash2 } from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import DeleteConfirmModal from '../../components/common/DeleteConfirmModal';
import './director.css';

export default function DirectorDepartmentManagement() {
  const {
    departments = [],
    selectedSchoolId,
    hods = [],
    loadSchools = () => Promise.resolve([]),
    loadDepartments = () => Promise.resolve([]),
    loadHods = () => Promise.resolve([]),
    addDepartment = () => {},
    updateDepartment = () => {},
    deleteDepartment = () => {},
  } = useAcademic();

  const [searchQuery, setSearchQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [deletingDept, setDeletingDept] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [selectedHod, setSelectedHod] = useState('');
  const [hodEmail, setHodEmail] = useState('');

  useEffect(() => {
    const loadDirectorDepartmentData = async () => {
      const schools = await loadSchools();
      const schoolId = selectedSchoolId ?? schools[0]?.id;

      await Promise.allSettled([
        loadDepartments(schoolId),
        loadHods(),
      ]);
    };

    loadDirectorDepartmentData().catch(() => {});
  }, [loadDepartments, loadHods, loadSchools, selectedSchoolId]);

  const handleOpenAdd = () => {
    setEditingDept(null);
    setDeptName(''); setDeptCode('');
    setSelectedHod('');
    setHodEmail('');
    setShowModal(true);
  };

  const handleOpenEdit = (dept) => {
    setEditingDept(dept);
    setDeptName(dept.name); setDeptCode(dept.code);
    setSelectedHod(dept.hod || '');
    setHodEmail(dept.hodEmail || '');
    setShowModal(true);
  };

  const handleOpenDelete = (dept) => {
    setDeletingDept(dept);
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = () => {
    if (deletingDept) {
      deleteDepartment(deletingDept.id);
      setShowDeleteModal(false);
      setDeletingDept(null);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!deptName || !deptCode || !selectedSchoolId) return;

    const hod = hods.find((item) => item.name === selectedHod);
    const payload = {
      id: editingDept?.id ?? `dept-${deptCode.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name: deptName.trim(),
      code: deptCode.trim().toUpperCase(),
      schoolId: selectedSchoolId,
      hod: selectedHod,
      hodEmail: hodEmail.trim() || hod?.email || '',
      status: editingDept?.status ?? 'ACTIVE',
    };

    try {
      if (editingDept) {
        await updateDepartment(editingDept.id, payload);
      } else {
        await addDepartment(payload);
      }
      setShowModal(false);
    } catch (error) {
      console.error('Failed to save department:', error);
    }
  };

  const filteredDepts = departments.filter(
    (d) =>
      d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (d.hod || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="animated-page director-page-container">

      {/* ── HEADER ──────────────────────────────────────────────────────────── */}
      <div className="director-surface-card director-mgmt-header">
        <div>
          <div className="director-eyebrow">Director Portal</div>
          <h2 className="director-dashboard-title">Departments & HOD Allocation</h2>
          <p className="director-dashboard-subtitle">Create departments and assign Heads of Department.</p>
        </div>
        <button
          onClick={handleOpenAdd}
          className="director-btn-primary"
        >
          <Plus size={15} /> Add Department
        </button>
      </div>

      {/* ── SEARCH BAR ──────────────────────────────────────────────────────── */}
      <div className="director-surface-card director-search-bar">
        <div className="director-search-input-wrap">
          <Search size={15} className="director-search-icon" />
          <input
            type="text"
            placeholder="Search by name, code or HOD…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="director-form-input"
            style={{ paddingLeft: '34px' }}
          />
        </div>
        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          {filteredDepts.length} of {departments.length} departments
        </span>
      </div>

      {/* ── TABLE ───────────────────────────────────────────────────────────── */}
      <div className="director-surface-card director-table-container">
        <table className="audit-data-table">
          <thead>
            <tr>
              <th style={{ width: '72px' }}>Code</th>
              <th>Department Name</th>
              <th style={{ width: '220px' }}>Head of Department</th>
              <th style={{ width: '200px' }}>Email</th>
              <th style={{ width: '120px', textAlign: 'center' }}>Status</th>
              <th style={{ width: '130px', textAlign: 'center' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {filteredDepts.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '32px', color: '#94a3b8', fontSize: '12.5px' }}>
                  {departments.length === 0 ? 'No departments yet — add one above.' : 'No results for your search.'}
                </td>
              </tr>
            ) : (
              filteredDepts.map((dept) => {
                const isAssigned = dept.hod && dept.hod !== 'Unassigned';
                const initials = (dept.hod || '').split(' ').map((n) => n[0]).join('').slice(0, 2);
                return (
                  <tr key={dept.id}>
                    <td style={{ fontWeight: '700', color: 'var(--brand-primary)' }}>{dept.code}</td>
                    <td style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{dept.name}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: '#eef2ff', color: 'var(--brand-primary)', display: 'grid', placeItems: 'center', fontSize: '10px', fontWeight: '800', flexShrink: 0 }}>
                          {initials}
                        </div>
                        <span style={{ fontSize: '12.5px', fontWeight: '600', color: isAssigned ? 'var(--text-primary)' : '#dc2626' }}>{dept.hod}</span>
                      </div>
                    </td>
                    <td style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      {dept.hodEmail || '—'}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      {isAssigned ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: '600', color: '#16a34a', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '5px', padding: '2px 8px' }}>
                          <Check size={11} /> Assigned
                        </span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: '600', color: '#dc2626', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '5px', padding: '2px 8px' }}>
                          <AlertCircle size={11} /> Pending
                        </span>
                      )}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                        <button
                          onClick={() => handleOpenEdit(dept)}
                          style={{ height: '32px', padding: '0 10px', fontSize: '12px', fontWeight: '600', background: '#f8fafc', color: 'var(--text-primary)', border: '1px solid #cbd5e1', borderRadius: '7px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          <UserCheck size={13} /> Edit
                        </button>
                        <button
                          onClick={() => handleOpenDelete(dept)}
                          style={{ width: '32px', height: '32px', borderRadius: '7px', border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', cursor: 'pointer', display: 'grid', placeItems: 'center' }}
                          title="Delete Department"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── EDIT / ADD MODAL ─────────────────────────────────────────────────── */}
      {showModal && createPortal(
        <div className="director-modal-backdrop">
          <div className="director-modal-card">

            {/* Modal header */}
            <div className="director-modal-header">
              <div>
                <div style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>
                  {editingDept ? `Edit Department` : 'Add Department'}
                </div>
                {editingDept && <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '1px' }}>{editingDept.code} · {editingDept.name}</div>}
              </div>
              <button onClick={() => setShowModal(false)} className="director-modal-close-btn">
                <X size={14} />
              </button>
            </div>

            {/* Modal form */}
            <form onSubmit={handleSave} className="director-modal-form">
              <div>
                <label className="director-form-label">Department Name *</label>
                <input type="text" required placeholder="e.g. Dept of Computer Science" value={deptName} onChange={(e) => setDeptName(e.target.value)} className="director-form-input" />
              </div>
              <div>
                <label className="director-form-label">Department Code *</label>
                <input type="text" required placeholder="e.g. CSE" value={deptCode} onChange={(e) => setDeptCode(e.target.value)} className="director-form-input" style={{ fontWeight: '700', color: 'var(--brand-primary)' }} />
              </div>
              <div>
                <label className="director-form-label">Assign HOD *</label>
                <select value={selectedHod} onChange={(e) => { const hod = hods.find((item) => item.name === e.target.value); setSelectedHod(e.target.value); setHodEmail(hod?.email || ''); }} className="director-form-input" style={{ cursor: 'pointer' }}>
                  <option value="">Select HOD</option>
                  {hods.map((hod) => <option key={hod.id} value={hod.name}>{hod.name}</option>)}
                </select>
              </div>
              <div>
                <label className="director-form-label">HOD Email</label>
                <input type="email" placeholder="hod@dypiu.ac.in" value={hodEmail} onChange={(e) => setHodEmail(e.target.value)} className="director-form-input" />
              </div>
              <div className="director-modal-footer">
                <button type="button" onClick={() => setShowModal(false)} className="director-modal-btn-cancel">
                  Cancel
                </button>
                <button type="submit" className="director-modal-btn-submit">
                  {editingDept ? 'Save Changes' : 'Add Department'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ── DELETE CONFIRM MODAL ──────────────────────────────────────────────── */}
      <DeleteConfirmModal
        isOpen={showDeleteModal && !!deletingDept}
        title="Delete Department?"
        itemName={deletingDept ? `${deletingDept.name} (${deletingDept.code})` : ''}
        description="This action cannot be undone. All data and programmes under this department will be permanently removed."
        confirmText="Delete Department"
        onConfirm={handleConfirmDelete}
        onClose={() => setShowDeleteModal(false)}
      />
    </div>
  );
}
