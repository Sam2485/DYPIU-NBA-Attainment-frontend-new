import { useEffect, useState } from 'react';
import { Plus, Trash2, X, CheckCircle2, ChevronDown, Download, AlertCircle, History, Upload, FileSpreadsheet, Sparkles } from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import DeleteConfirmModal from '../../components/common/DeleteConfirmModal';
import OutcomeExcelImportModal from './OutcomeExcelImportModal';
import { getErrorMessage } from '../../utils/errorMessage';
import './hod.css';

export default function HodProgrammeOutcomes() {
  const {
    masterProgrammes = [],
    programmeId,
    setProgrammeId,
    selectedDepartmentId,
    loadProgrammes = () => Promise.resolve([]),
    batches = [],
    loadProgrammeBatches = () => Promise.resolve([]),
    loadProgrammeBatchOutcomes = () => Promise.resolve(null),
    loadAvailableOutcomeSourceBatches = () => Promise.resolve([]),
    importBatchOutcomesFromSource = () => Promise.resolve(null),
    saveProgrammeBatchOutcomeDefinitions = () => Promise.resolve(null),
    activePOs = [],
    activePSOs = [],
    activePEOs = [],
    updateProgrammePOs  = () => {},
    updateProgrammePSOs = () => {},
    updateProgrammePEOs = () => {},
    downloadOutcomeTemplate = () => Promise.resolve(null),
  } = useAcademic();

  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [savedSignature, setSavedSignature] = useState(null);
  const [saveState, setSaveState] = useState('idle');
  const [availableBatchSources, setAvailableBatchSources] = useState([]);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isExcelImportModalOpen, setIsExcelImportModalOpen] = useState(false);
  const [excelImportScope, setExcelImportScope] = useState('ALL');
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = useState(false);
  const [isImportMenuOpen, setIsImportMenuOpen] = useState(false);
  const [selectedSourceBatchId, setSelectedSourceBatchId] = useState('');
  const [importLoading, setImportLoading] = useState(false);
  const [importBanner, setImportBanner] = useState(null);

  const outcomesSignature = (pos = activePOs, psos = activePSOs, peos = activePEOs) => JSON.stringify({
    pos: pos.map(({ code, statement, description, competencies = [] }) => ({ code, statement: statement ?? description ?? '', competencies })),
    psos: psos.map(({ code, statement, description, competencies = [] }) => ({ code, statement: statement ?? description ?? '', competencies })),
    peos: peos.map(({ code, statement, description }) => ({ code, statement: statement ?? description ?? '' })),
  });

  useEffect(() => {
    let cancelled = false;

    const loadDepartmentOutcomes = async () => {
      const programmes = await loadProgrammes(selectedDepartmentId);
      if (cancelled) return;

      const activeProgrammeId = programmeId && programmes.some((programme) => programme.id === programmeId)
        ? programmeId
        : programmes[0]?.id;

      if (!activeProgrammeId) return;
      if (activeProgrammeId !== programmeId) {
        setProgrammeId(activeProgrammeId);
        return;
      }
    };

    loadDepartmentOutcomes().catch(() => {});
    return () => { cancelled = true; };
  }, [loadProgrammes, programmeId, selectedDepartmentId, setProgrammeId]);

  useEffect(() => {
    if (!programmeId) return;
    loadProgrammeBatches(programmeId)
      .then((programmeBatches) => {
        setSelectedBatchId((current) =>
          programmeBatches.some((batch) => batch.id === current)
            ? current
            : programmeBatches[0]?.id ?? ''
        );
      })
      .catch(() => {});
  }, [loadProgrammeBatches, programmeId]);

  useEffect(() => {
    let cancelled = false;
    if (!programmeId || !selectedBatchId) {
      loadProgrammeBatchOutcomes(null, null)
        .then(() => {
          if (cancelled) return;
          setSavedSignature(outcomesSignature([], [], []));
          setSaveState('idle');
        })
        .catch(() => {});
      return () => { cancelled = true; };
    }
    loadProgrammeBatchOutcomes(programmeId, selectedBatchId)
      .then(({ pos = [], psos = [], peos = [] } = {}) => {
        if (cancelled) return;
        setSavedSignature(outcomesSignature(pos, psos, peos));
        setSaveState('idle');
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [loadProgrammeBatchOutcomes, programmeId, selectedBatchId]);

  useEffect(() => {
    if (!selectedBatchId) {
      setAvailableBatchSources([]);
      return;
    }
    loadAvailableOutcomeSourceBatches(selectedBatchId)
      .then((sources) => {
        setAvailableBatchSources(sources || []);
        if (sources && sources.length > 0) {
          const defaultSrc = sources.find((s) => s.isDirectPredecessor) || sources[0];
          setSelectedSourceBatchId(defaultSrc.batchId);
        }
      })
      .catch(() => setAvailableBatchSources([]));
  }, [loadAvailableOutcomeSourceBatches, selectedBatchId]);

  const handleOpenImportModal = () => {
    if (!availableBatchSources || availableBatchSources.length === 0) {
      setImportBanner({
        type: 'error',
        message: 'No previous batches with defined outcomes found for this master programme.',
      });
      setTimeout(() => setImportBanner(null), 5000);
      return;
    }
    setIsImportModalOpen(true);
  };

  const handleConfirmImport = async () => {
    if (!selectedBatchId || !selectedSourceBatchId) return;
    try {
      setImportLoading(true);
      await importBatchOutcomesFromSource(selectedBatchId, selectedSourceBatchId);
      const srcObj = availableBatchSources.find((s) => s.batchId === selectedSourceBatchId);
      setIsImportModalOpen(false);
      setImportBanner({
        type: 'success',
        message: `Successfully imported outcomes from ${srcObj?.name || 'previous batch'} into current batch!`,
      });
      setSaveState('idle');
      setTimeout(() => setImportBanner(null), 6000);
    } catch (err) {
      console.error('Failed to import outcomes:', err);
      setImportBanner({
        type: 'error',
        message: err?.response?.data?.message || err?.message || 'Failed to import outcomes from previous batch.',
      });
      setTimeout(() => setImportBanner(null), 6000);
    } finally {
      setImportLoading(false);
    }
  };

  const selectedProgramme =
    masterProgrammes.find((p) => p.id === programmeId) ||
    masterProgrammes[0] ||
    { name: 'B.Tech Computer Science & Engineering', code: 'BE-COMP' };

  const [activeTab, setActiveTab] = useState('PO');
  const [deleteModalConfig, setDeleteModalConfig] = useState({
    isOpen: false,
    title: '',
    itemName: '',
    description: '',
    onConfirm: () => {},
  });

  const triggerDeleteConfirm = ({ title, itemName, description, onConfirm }) => {
    setDeleteModalConfig({
      isOpen: true,
      title,
      itemName,
      description,
      onConfirm: () => {
        onConfirm();
        setDeleteModalConfig((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  // ── PO HANDLERS ─────────────────────────────────────────────────────────────
  const handleAddPO = () => {
    const n = activePOs.length + 1;
    const newPo = {
      code: `PO${n}`,
      statement: `New Programme Outcome ${n}...`,
      status: 'VERIFIED',
      competencies: [{ id: `comp-PO${n}-1`, order: 1, statement: `Competency 1 for PO${n}` }],
    };
    updateProgrammePOs(programmeId, [...activePOs, newPo]);
  };

  const handleUpdatePOCode = (i, v) => {
    updateProgrammePOs(programmeId, activePOs.map((p, idx) => (idx === i ? { ...p, code: v } : p)));
  };
  const handleUpdatePOStatement = (i, v) => {
    updateProgrammePOs(programmeId, activePOs.map((p, idx) => (idx === i ? { ...p, statement: v } : p)));
  };
  const handleDeletePO = (i) => {
    const item = activePOs[i];
    triggerDeleteConfirm({
      title: 'Delete Programme Outcome?',
      itemName: item?.code,
      description: 'This action cannot be undone. This PO mapping will be permanently removed.',
      onConfirm: () => updateProgrammePOs(programmeId, activePOs.filter((_, idx) => idx !== i)),
    });
  };
  const handleAddPOCompetency = (pi) => {
    updateProgrammePOs(
      programmeId,
      activePOs.map((p, i) => {
        if (i !== pi) return p;
        const comps = p.competencies || [];
        const n = comps.length + 1;
        return { ...p, competencies: [...comps, { id: `comp-${p.code}-${n}`, order: n, statement: `Competency ${n} for ${p.code}` }] };
      }),
    );
  };
  const handleUpdatePOCompetency = (pi, ci, v) => {
    updateProgrammePOs(
      programmeId,
      activePOs.map((p, i) => {
        if (i !== pi) return p;
        const comps = [...(p.competencies || [])];
        comps[ci] = { ...comps[ci], statement: v };
        return { ...p, competencies: comps };
      }),
    );
  };
  const handleDeletePOCompetency = (pi, ci) => {
    updateProgrammePOs(
      programmeId,
      activePOs.map((p, i) => {
        if (i !== pi) return p;
        const comps = (p.competencies || []).filter((_, c) => c !== ci).map((c, idx) => ({ ...c, order: idx + 1 }));
        return { ...p, competencies: comps };
      }),
    );
  };

  // ── PSO HANDLERS ────────────────────────────────────────────────────────────
  // Normalise: ensure every PSO has a competencies array (context seed data may omit it)
  const normalisedPSOs = activePSOs.map((pso) => ({
    ...pso,
    competencies: pso.competencies ?? [],
  }));

  const handleAddPSO = () => {
    const n = normalisedPSOs.length + 1;
    const newPso = {
      code: `PSO${n}`,
      statement: `New Programme Specific Outcome ${n}...`,
      competencies: [{ id: `psocomp-PSO${n}-1`, order: 1, statement: `Competency 1 for PSO${n}` }],
    };
    updateProgrammePSOs(programmeId, [...normalisedPSOs, newPso]);
  };

  const handleUpdatePSOCode = (i, v) => {
    updateProgrammePSOs(programmeId, normalisedPSOs.map((p, idx) => (idx === i ? { ...p, code: v } : p)));
  };
  const handleUpdatePSOStatement = (i, v) => {
    updateProgrammePSOs(programmeId, normalisedPSOs.map((p, idx) => (idx === i ? { ...p, statement: v } : p)));
  };
  const handleDeletePSO = (i) => {
    const item = normalisedPSOs[i];
    triggerDeleteConfirm({
      title: 'Delete Programme Specific Outcome?',
      itemName: item?.code,
      description: 'This action cannot be undone. This PSO mapping will be permanently removed.',
      onConfirm: () => updateProgrammePSOs(programmeId, normalisedPSOs.filter((_, idx) => idx !== i)),
    });
  };
  const handleAddPSOCompetency = (pi) => {
    updateProgrammePSOs(
      programmeId,
      normalisedPSOs.map((p, i) => {
        if (i !== pi) return p;
        const comps = p.competencies || [];
        const n = comps.length + 1;
        return { ...p, competencies: [...comps, { id: `psocomp-${p.code}-${n}`, order: n, statement: `Competency ${n} for ${p.code}` }] };
      }),
    );
  };
  const handleUpdatePSOCompetency = (pi, ci, v) => {
    updateProgrammePSOs(
      programmeId,
      normalisedPSOs.map((p, i) => {
        if (i !== pi) return p;
        const comps = [...(p.competencies || [])];
        comps[ci] = { ...comps[ci], statement: v };
        return { ...p, competencies: comps };
      }),
    );
  };
  const handleDeletePSOCompetency = (pi, ci) => {
    updateProgrammePSOs(
      programmeId,
      normalisedPSOs.map((p, i) => {
        if (i !== pi) return p;
        const comps = (p.competencies || []).filter((_, c) => c !== ci).map((c, idx) => ({ ...c, order: idx + 1 }));
        return { ...p, competencies: comps };
      }),
    );
  };

  // ── PEO HANDLERS ────────────────────────────────────────────────────────────
  const handleAddPEO = () => {
    const n = activePEOs.length + 1;
    updateProgrammePEOs(programmeId, [...activePEOs, { code: `PEO${n}`, statement: `New Programme Educational Objective ${n}...` }]);
  };
  const handleUpdatePEOStatement = (i, v) => {
    updateProgrammePEOs(programmeId, activePEOs.map((p, idx) => (idx === i ? { ...p, statement: v } : p)));
  };
  const handleDeletePEO = (i) => {
    const item = activePEOs[i];
    triggerDeleteConfirm({
      title: 'Delete Programme Educational Objective?',
      itemName: item?.code,
      description: 'This action cannot be undone. This PEO mapping will be permanently removed.',
      onConfirm: () => updateProgrammePEOs(programmeId, activePEOs.filter((_, idx) => idx !== i)),
    });
  };

  const currentSignature = outcomesSignature();
  const isSaved = !!selectedBatchId && savedSignature === currentSignature;
  const handleSaveOutcomes = async () => {
    if (!programmeId || !selectedBatchId || isSaved) return;
    setSaveState('saving');
    try {
      await saveProgrammeBatchOutcomeDefinitions(programmeId, selectedBatchId, {
        pos: activePOs,
        psos: normalisedPSOs,
        peos: activePEOs,
      });
      setSavedSignature(outcomesSignature());
      setSaveState('saved');
    } catch (error) {
      setSaveState('error');
      alert(getErrorMessage(error, 'Unable to save outcomes.'));
    }
  };

  return (
    <div className="animated-page hod-outcomes-container">

      {/* ── PAGE HEADER ───────────────────────────────────────────────────────── */}
      <div className="banner-dark-gradient hod-outcomes-header-banner">
        <div>
          <div className="hod-outcomes-header-eyebrow">
            HOD Portal &nbsp;·&nbsp; Programme Outcomes
          </div>
          <h2 className="hod-outcomes-header-title">
            Programme Outcomes
          </h2>
          <p className="hod-outcomes-header-desc">
            {selectedProgramme.code} &nbsp;—&nbsp; {selectedProgramme.name}
          </p>
        </div>

        {/* Programme and batch selectors */}
        <div className="hod-outcomes-header-controls">
          <div className="hod-outcomes-select-wrapper">
            <select
              value={programmeId}
              onChange={(e) => setProgrammeId(e.target.value)}
              className="hod-outcomes-select-programme"
            >
              {masterProgrammes.map((p) => (
                <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
              ))}
            </select>
            <ChevronDown size={13} className="hod-outcomes-select-chevron" />
          </div>
          <div className="hod-outcomes-select-wrapper--batch">
            <select
              value={selectedBatchId}
              onChange={(event) => setSelectedBatchId(event.target.value)}
              className="hod-outcomes-select-batch"
            >
              {batches.length === 0 ? <option value="">No programme batches available</option> : batches.map((batch) => (
                <option key={batch.id} value={batch.id}>{batch.name} · {batch.status}</option>
              ))}
            </select>
            <ChevronDown size={13} className="hod-outcomes-select-chevron" />
          </div>
        </div>
      </div>

      {/* ── IMPORT NOTIFICATION BANNER ──────────────────────────────────────── */}
      {importBanner && (
        <div className={`hod-outcomes-banner ${importBanner.type === 'error' ? 'hod-outcomes-banner--error' : 'hod-outcomes-banner--success'}`}>
          {importBanner.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{importBanner.message}</span>
        </div>
      )}

      {/* ── BATCH SELECTOR + TAB STRIP + SAVE OUTCOMES ───────────────────────── */}
      <div className="hod-outcomes-toolbar">
        {/* Tab strip */}
        <div className="hod-outcomes-tab-strip">
          {[
            ['PO',  `POs (${activePOs.length})`],
            ['PSO', `PSOs (${normalisedPSOs.length})`],
            ['PEO', `PEOs (${activePEOs.length})`],
          ].map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`hod-outcomes-tab-btn ${activeTab === tab ? 'hod-outcomes-tab-btn--active' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="hod-outcomes-actions">
          <button
            type="button"
            onClick={handleOpenImportModal}
            disabled={!selectedBatchId || availableBatchSources.length === 0 || saveState === 'saving' || importLoading}
            title={availableBatchSources.length === 0 ? "No previous batches with outcomes found" : "Import POs, PSOs & PEOs from a previous batch"}
            className={`hod-outcomes-btn-import ${availableBatchSources.length > 0 ? 'hod-outcomes-btn-import--active' : ''}`}
          >
            <Download size={14} /> Import from Previous Batch
            {availableBatchSources.length > 0 && (
              <span className="hod-outcomes-btn-import-badge">
                {availableBatchSources.length}
              </span>
            )}
          </button>

          {/* Template Download Dropdown */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => {
                setIsTemplateMenuOpen((v) => !v);
                setIsImportMenuOpen(false);
              }}
              disabled={!selectedBatchId}
              title="Download Excel templates (.xlsx)"
              className="hod-outcomes-btn-dropdown-trigger"
            >
              <Download size={13} /> Sample Template <ChevronDown size={13} />
            </button>

            {isTemplateMenuOpen && (
              <div className="hod-outcomes-dropdown-panel">
                <button
                  type="button"
                  onClick={async () => {
                    setIsTemplateMenuOpen(false);
                    try {
                      await downloadOutcomeTemplate(selectedBatchId, 'ALL');
                    } catch (err) {
                      alert(err?.response?.data?.message || err.message || 'Failed to download template.');
                    }
                  }}
                  className="hod-outcomes-dropdown-item"
                >
                  <FileSpreadsheet size={14} color="#4338ca" />
                  <div>
                    <div className="hod-outcomes-dropdown-item-title">PO &amp; PSO Template</div>
                    <div className="hod-outcomes-dropdown-item-desc">Combined (2 Sheets)</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    setIsTemplateMenuOpen(false);
                    try {
                      await downloadOutcomeTemplate(selectedBatchId, 'PO');
                    } catch (err) {
                      alert(err?.response?.data?.message || err.message || 'Failed to download template.');
                    }
                  }}
                  className="hod-outcomes-dropdown-item"
                >
                  <CheckCircle2 size={14} color="#4338ca" />
                  <div>
                    <div className="hod-outcomes-dropdown-item-title">PO Template Only</div>
                    <div className="hod-outcomes-dropdown-item-desc">Single Sheet (.xlsx)</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    setIsTemplateMenuOpen(false);
                    try {
                      await downloadOutcomeTemplate(selectedBatchId, 'PSO');
                    } catch (err) {
                      alert(err?.response?.data?.message || err.message || 'Failed to download template.');
                    }
                  }}
                  className="hod-outcomes-dropdown-item"
                >
                  <Sparkles size={14} color="#0891b2" />
                  <div>
                    <div className="hod-outcomes-dropdown-item-title">PSO Template Only</div>
                    <div className="hod-outcomes-dropdown-item-desc">Single Sheet (.xlsx)</div>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Import Excel Dropdown */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => {
                setIsImportMenuOpen((v) => !v);
                setIsTemplateMenuOpen(false);
              }}
              disabled={!selectedBatchId}
              title="Import POs, PSOs & Competencies from Excel workbook"
              className="hod-outcomes-btn-excel-trigger"
            >
              <Upload size={13} /> Import Excel <ChevronDown size={13} />
            </button>

            {isImportMenuOpen && (
              <div className="hod-outcomes-dropdown-panel hod-outcomes-dropdown-panel--excel">
                <button
                  type="button"
                  onClick={() => {
                    setIsImportMenuOpen(false);
                    setExcelImportScope('ALL');
                    setIsExcelImportModalOpen(true);
                  }}
                  className="hod-outcomes-dropdown-item hod-outcomes-dropdown-item--purple"
                >
                  <FileSpreadsheet size={14} color="#6d28d9" />
                  <div>
                    <div className="hod-outcomes-dropdown-item-title">Import PO &amp; PSO</div>
                    <div className="hod-outcomes-dropdown-item-desc">Combined (2 Sheets)</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsImportMenuOpen(false);
                    setExcelImportScope('PO');
                    setIsExcelImportModalOpen(true);
                  }}
                  className="hod-outcomes-dropdown-item hod-outcomes-dropdown-item--purple"
                >
                  <CheckCircle2 size={14} color="#4338ca" />
                  <div>
                    <div className="hod-outcomes-dropdown-item-title">Import PO Only</div>
                    <div className="hod-outcomes-dropdown-item-desc">Single Sheet · Preserves PSOs</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsImportMenuOpen(false);
                    setExcelImportScope('PSO');
                    setIsExcelImportModalOpen(true);
                  }}
                  className="hod-outcomes-dropdown-item hod-outcomes-dropdown-item--purple"
                >
                  <Sparkles size={14} color="#0891b2" />
                  <div>
                    <div className="hod-outcomes-dropdown-item-title">Import PSO Only</div>
                    <div className="hod-outcomes-dropdown-item-desc">Single Sheet · Preserves POs</div>
                  </div>
                </button>
              </div>
            )}
          </div>

          <button
            onClick={handleSaveOutcomes}
            disabled={!selectedBatchId || isSaved || saveState === 'saving'}
            className={`hod-outcomes-btn-save ${isSaved ? 'hod-outcomes-btn-save--saved' : 'hod-outcomes-btn-save--unsaved'}`}
            style={{ opacity: !selectedBatchId ? 0.55 : 1 }}
          >
            <CheckCircle2 size={14} /> {saveState === 'saving' ? 'Saving…' : isSaved ? 'Saved' : 'Save Outcomes'}
          </button>
        </div>
      </div>

      {/* ── TAB: PO ───────────────────────────────────────────────────────────── */}
      {activeTab === 'PO' && (
        <div className="hod-outcomes-list">
          {activePOs.length === 0 && (
            <div className="hod-outcomes-empty-state">
              No POs yet — click <strong>Add PO</strong> above to get started.
            </div>
          )}

          {activePOs.map((po, idx) => (
            <div key={idx} className="hod-outcome-card hod-outcome-card--po">
              {/* PO code + statement row */}
              <div className={`hod-outcome-header-row ${po.competencies?.length ? 'hod-outcome-header-row--has-comp' : ''}`}>
                <input
                  type="text"
                  value={po.code}
                  onChange={(e) => handleUpdatePOCode(idx, e.target.value)}
                  className="hod-outcome-code-input hod-outcome-code-input--po"
                />
                <input
                  type="text"
                  value={po.statement}
                  onChange={(e) => handleUpdatePOStatement(idx, e.target.value)}
                  className="hod-outcome-statement-input"
                />
                <button
                  onClick={() => handleAddPOCompetency(idx)}
                  className="hod-outcome-btn-add-comp"
                >
                  <Plus size={13} /> Competency
                </button>
                <button
                  onClick={() => handleDeletePO(idx)}
                  className="hod-outcome-btn-delete"
                >
                  <Trash2 size={13} />
                </button>
              </div>

              {/* Competencies table */}
              {(po.competencies || []).length > 0 && (
                <div className="hod-outcome-competencies-container">
                  <div className="hod-outcome-competencies-title">
                    Competencies ({(po.competencies || []).length})
                  </div>
                  <table className="audit-data-table">
                    <thead>
                      <tr>
                        <th className="hod-outcome-comp-table-no">No.</th>
                        <th>Statement</th>
                        <th className="hod-outcome-comp-table-action-col"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {(po.competencies || []).map((comp, ci) => (
                        <tr key={comp.id || ci}>
                          <td className="hod-outcome-comp-table-no-cell hod-outcome-comp-table-no-cell--po">
                            {po.code}.{ci + 1}
                          </td>
                          <td>
                            <input
                              type="text"
                              value={comp.statement}
                              onChange={(e) => handleUpdatePOCompetency(idx, ci, e.target.value)}
                              className="hod-outcome-comp-input"
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              onClick={() => handleDeletePOCompetency(idx, ci)}
                              className="hod-outcome-comp-btn-delete"
                            >
                              <X size={12} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}

          {/* Inline add button */}
          <button
            onClick={handleAddPO}
            className="hod-outcome-btn-add hod-outcome-btn-add--po"
          >
            <Plus size={15} /> Add Programme Outcome (PO{activePOs.length + 1})
          </button>
        </div>
      )}

      {/* ── TAB: PSO ──────────────────────────────────────────────────────────── */}
      {activeTab === 'PSO' && (
        <div className="hod-outcomes-list">
          {normalisedPSOs.length === 0 && (
            <div className="hod-outcomes-empty-state">
              No PSOs yet — click <strong>Add PSO</strong> above to get started.
            </div>
          )}

          {normalisedPSOs.map((pso, idx) => (
            <div key={idx} className="hod-outcome-card hod-outcome-card--pso">
              <div className={`hod-outcome-header-row ${pso.competencies.length ? 'hod-outcome-header-row--has-comp' : ''}`}>
                <input
                  type="text"
                  value={pso.code}
                  onChange={(e) => handleUpdatePSOCode(idx, e.target.value)}
                  className="hod-outcome-code-input hod-outcome-code-input--pso"
                />
                <input
                  type="text"
                  value={pso.statement}
                  onChange={(e) => handleUpdatePSOStatement(idx, e.target.value)}
                  className="hod-outcome-statement-input"
                />
                <button
                  onClick={() => handleAddPSOCompetency(idx)}
                  className="hod-outcome-btn-add-comp"
                >
                  <Plus size={13} /> Competency
                </button>
                <button
                  onClick={() => handleDeletePSO(idx)}
                  className="hod-outcome-btn-delete"
                >
                  <Trash2 size={13} />
                </button>
              </div>

              {pso.competencies.length > 0 && (
                <div className="hod-outcome-competencies-container">
                  <div className="hod-outcome-competencies-title">
                    Competencies ({pso.competencies.length})
                  </div>
                  <table className="audit-data-table">
                    <thead>
                      <tr>
                        <th className="hod-outcome-comp-table-no">No.</th>
                        <th>Statement</th>
                        <th className="hod-outcome-comp-table-action-col"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {pso.competencies.map((comp, ci) => (
                        <tr key={comp.id || ci}>
                          <td className="hod-outcome-comp-table-no-cell hod-outcome-comp-table-no-cell--pso">
                            {pso.code}.{ci + 1}
                          </td>
                          <td>
                            <input
                              type="text"
                              value={comp.statement}
                              onChange={(e) => handleUpdatePSOCompetency(idx, ci, e.target.value)}
                              className="hod-outcome-comp-input"
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              onClick={() => handleDeletePSOCompetency(idx, ci)}
                              className="hod-outcome-comp-btn-delete"
                            >
                              <X size={12} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}

          <button
            onClick={handleAddPSO}
            className="hod-outcome-btn-add hod-outcome-btn-add--pso"
          >
            <Plus size={15} /> Add Programme Specific Outcome (PSO{normalisedPSOs.length + 1})
          </button>
        </div>
      )}

      {/* ── TAB: PEO ──────────────────────────────────────────────────────────── */}
      {activeTab === 'PEO' && (
        <div className="hod-outcomes-list hod-outcomes-list--peo">
          {activePEOs.length === 0 && (
            <div className="hod-outcomes-empty-state">
              No PEOs yet — click <strong>Add PEO</strong> above to get started.
            </div>
          )}

          {activePEOs.map((peo, idx) => (
            <div key={idx} className="hod-outcome-card hod-outcome-card--peo">
              <span className="hod-outcome-peo-code">{peo.code}</span>
              <input
                type="text"
                value={peo.statement}
                onChange={(e) => handleUpdatePEOStatement(idx, e.target.value)}
                className="hod-outcome-statement-input"
              />
              <button
                onClick={() => handleDeletePEO(idx)}
                className="hod-outcome-btn-delete"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}

          <button
            onClick={handleAddPEO}
            className="hod-outcome-btn-add hod-outcome-btn-add--peo"
          >
            <Plus size={15} /> Add Programme Educational Objective (PEO{activePEOs.length + 1})
          </button>
        </div>
      )}

      {/* ── IMPORT OUTCOMES MODAL ────────────────────────────────────────── */}
      {isImportModalOpen && (
        <div className="hod-import-modal-overlay">
          <div className="hod-import-modal-card">
            <div className="hod-import-modal-header">
              <div className="hod-import-modal-header-left">
                <div className="hod-import-modal-icon-tile">
                  <Download size={18} />
                </div>
                <div>
                  <h3 className="hod-import-modal-title">Import from Previous Batch</h3>
                  <p className="hod-import-modal-subtitle">Copy POs, PSOs, PEOs, targets & competencies</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="hod-import-modal-close-btn"
              >
                <X size={18} />
              </button>
            </div>

            <div className="hod-import-modal-body">
              <div className="hod-import-modal-field">
                <label className="hod-import-modal-label">Target Batch</label>
                <div className="hod-import-modal-readonly">
                  {batches.find(b => b.id === selectedBatchId)?.name || selectedBatchId}
                </div>
              </div>

              <div className="hod-import-modal-field hod-import-modal-field--last">
                <label className="hod-import-modal-label">Select Source Batch to Import From</label>
                <div style={{ position: 'relative' }}>
                  <select
                    value={selectedSourceBatchId}
                    onChange={(e) => setSelectedSourceBatchId(e.target.value)}
                    className="hod-import-modal-select"
                  >
                    {availableBatchSources.map((s) => (
                      <option key={s.batchId} value={s.batchId}>
                        {s.name} ({s.poCount} POs, {s.psoCount} PSOs{s.peoCount > 0 ? `, ${s.peoCount} PEOs` : ''}) {s.isDirectPredecessor ? '★ Preceding Batch' : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="hod-import-modal-chevron" />
                </div>
              </div>

              <div className="hod-import-modal-notice">
                <AlertCircle size={16} className="hod-import-modal-notice-icon" />
                <div>
                  <strong>Notice:</strong> This action will copy all outcome statements, target benchmarks, and competencies into this batch with status <strong>DRAFT</strong>. Any existing unsaved drafts in this batch will be replaced.
                </div>
              </div>
            </div>

            <div className="hod-import-modal-footer">
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                disabled={importLoading}
                className="hod-import-modal-btn-cancel"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={importLoading || !selectedSourceBatchId}
                className="hod-import-modal-btn-confirm"
              >
                <Download size={14} />
                {importLoading ? 'Importing…' : 'Confirm Import'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── EXCEL BULK IMPORT MODAL ────────────────────────────────────────── */}
      <OutcomeExcelImportModal
        isOpen={isExcelImportModalOpen}
        onClose={() => setIsExcelImportModalOpen(false)}
        batchId={selectedBatchId}
        batchName={batches.find((b) => b.id === selectedBatchId)?.name || selectedBatchId}
        programmeId={programmeId}
        programmeName={selectedProgramme?.name}
        initialScope={excelImportScope}
        onImportSuccess={(result, scope) => {
          const successMsg = scope === 'PO'
            ? `Successfully imported ${result.totalPOsImported || 0} POs and ${result.totalCompetenciesImported || 0} PO competencies (PSOs preserved)!`
            : scope === 'PSO'
            ? `Successfully imported ${result.totalPSOsImported || 0} PSOs and ${result.totalCompetenciesImported || 0} PSO competencies (POs preserved)!`
            : `Successfully imported ${result.totalPOsImported || 0} POs and ${result.totalPSOsImported || 0} PSOs with ${result.totalCompetenciesImported || 0} competencies from Excel!`;

          setImportBanner({
            type: 'success',
            message: successMsg,
          });
          loadProgrammeBatchOutcomes(programmeId, selectedBatchId);
          setTimeout(() => setImportBanner(null), 6000);
        }}
      />

      {/* ── DELETE CONFIRM MODAL ──────────────────────────────────────────────── */}
      <DeleteConfirmModal
        isOpen={deleteModalConfig.isOpen}
        title={deleteModalConfig.title}
        itemName={deleteModalConfig.itemName}
        description={deleteModalConfig.description}
        confirmText="Delete"
        onConfirm={deleteModalConfig.onConfirm}
        onClose={() => setDeleteModalConfig((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
