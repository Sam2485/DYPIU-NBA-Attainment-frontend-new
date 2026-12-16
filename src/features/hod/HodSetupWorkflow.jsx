import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, UserCheck, Calendar, Layers, CheckCircle2, ArrowRight, ArrowLeft, Save, Check, Plus, Trash2, Edit3, X, AlertCircle, ChevronDown, GraduationCap, Download, Upload, FileSpreadsheet, Sparkles } from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import { useAuth } from '../../context/AuthContext';
import DeleteConfirmModal from '../../components/common/DeleteConfirmModal';
import ErrorBoundary from '../../components/common/ErrorBoundary';
import OutcomeExcelImportModal from './OutcomeExcelImportModal';
import { getErrorMessage } from '../../utils/errorMessage';
import './hod.css';

const STEPS = [
  { number: 1, title: 'Course Ownership',      desc: 'Courses are managed per programme batch', path: '/hod/setup-workflow?step=1', icon: BookOpen, color: '#4f46e5', bg: '#eef2ff' },
  { number: 2, title: 'Batch Setup',          desc: 'Initialize student batch cycle',   path: '/hod/batch-management',      icon: Calendar,    color: '#0284c7', bg: '#f0f9ff' },
  { number: 3, title: 'Coordinator Allocation', desc: 'Assign a coordinator to each batch', path: '/hod/setup-workflow?step=3', icon: UserCheck, color: '#7c3aed', bg: '#f5f3ff' },
  { number: 4, title: 'PO / PSO / PEO',       desc: 'Define outcome framework',         path: '/hod/programme-outcomes',    icon: Layers,      color: '#7c3aed', bg: '#f5f3ff' },
  { number: 5, title: 'Review & Confirm',     desc: 'Verify setup summary & finish',    path: '/hod/reports',               icon: CheckCircle2,color: '#059669', bg: '#f0fdf4' },
];

const outcomeSignature = (pos = [], psos = [], peos = []) => JSON.stringify({
  pos: pos.map((item) => ({
    code: item.code ?? '', statement: item.statement ?? item.description ?? '', target: item.target ?? null,
    competencies: (item.competencies ?? []).map((competency) => ({ code: competency.code ?? '', statement: competency.statement ?? '' })),
  })),
  psos: psos.map((item) => ({
    code: item.code ?? '', statement: item.statement ?? item.description ?? '', target: item.target ?? null,
    competencies: (item.competencies ?? []).map((competency) => ({ code: competency.code ?? '', statement: competency.statement ?? '' })),
  })),
  peos: peos.map((item) => ({ code: item.code ?? '', statement: item.statement ?? item.description ?? item.name ?? '' })),
});

export default function HodSetupWorkflow({ standaloneCoordinatorAllocation = false }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const {
    masterProgrammes = [],
    programmeId,
    setProgrammeId,
    loadMasterProgrammes = () => Promise.resolve([]),
    loadProgrammeBatches = () => Promise.resolve([]),
    programmeCoordinators = [],
    loadProgrammeCoordinators = () => Promise.resolve([]),
    loadProgrammeOutcomes = () => Promise.resolve(),
    loadProgrammeBatchOutcomes = () => Promise.resolve(),
    loadHodSetupProgress = () => Promise.resolve(),
    departments = [],
    batches = [],
    batchId,
    setBatchId,
    createProgrammeBatch = () => Promise.resolve(null),
    updateProgrammeBatch = () => Promise.resolve(null),
    deleteProgrammeBatch = () => Promise.resolve(),
    updateProgrammeBatchStatus = () => Promise.resolve(null),
    assignProgrammeBatchCoordinator = () => Promise.resolve(null),
    activePOs = [],
    activePSOs = [],
    activePEOs = [],
    updateProgrammePOs = () => {},
    updateProgrammePSOs = () => {},
    updateProgrammePEOs = () => {},
    saveProgrammeOutcomeDefinitions = () => Promise.resolve(),
    saveProgrammeBatchOutcomeDefinitions = () => Promise.resolve(),
    loadAvailableOutcomeSourceBatches = () => Promise.resolve([]),
    importBatchOutcomesFromSource = () => Promise.resolve(),
    downloadOutcomeTemplate = () => Promise.resolve(null),
    hodWorkflowProgress = null,
    markHodWorkflowStepComplete = () => {},
    hodDashboard = null,
    selectedDepartmentId,
  } = useAcademic();

  // Prevent step/programme state updates from repeatedly re-requesting the
  // same selected department's master programmes.
  const loadedMasterProgrammeDepartmentRef = useRef(null);
  const loadedBatchScopeRef = useRef(null);

  const [deleteModalConfig, setDeleteModalConfig] = useState({
    isOpen: false,
    title: '',
    itemName: '',
    description: '',
    onConfirm: () => {},
  });

  const [batchCoordinatorSelections, setBatchCoordinatorSelections] = useState({});
  const [assignmentSaveState, setAssignmentSaveState] = useState('idle');
  const [savedAssignmentSignature, setSavedAssignmentSignature] = useState(null);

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

  const selectedProgramme = masterProgrammes.find((p) => p.id === programmeId) || masterProgrammes[0] || {};

  const currentDept = departments.find((d) => d.id === selectedProgramme.departmentId || d.name === selectedProgramme.department)
    || hodDashboard?.department
    || departments[0];
  // Step 2: Batch State
  const [startYearInput, setStartYearInput] = useState('2025');
  const [endYearInput, setEndYearInput] = useState('2029');
  const [batchValidationError, setBatchValidationError] = useState('');
  const [newBatchCoordinatorValue, setNewBatchCoordinatorValue] = useState('');

  // Step 2: Batch Edit State
  const [editingBatchId, setEditingBatchId] = useState(null);
  const [editBatchName, setEditBatchName] = useState('');
  const [editStartYear, setEditStartYear] = useState('');
  const [editEndYear, setEditEndYear] = useState('');
  const [editStatus, setEditStatus] = useState('ACTIVE');
  const [editCoordinatorValue, setEditCoordinatorValue] = useState('');

  const handleStartEditBatch = (b) => {
    setEditingBatchId(b.id);
    setEditBatchName(b.name);
    setEditStartYear(b.startYear || '');
    setEditEndYear(b.endYear || '');
    setEditStatus(b.status || 'ACTIVE');
    const coordinator = coordinatorOptions.find((item) =>
      (b.coordinatorId != null && String(item.id) === String(b.coordinatorId)) ||
      (b.coordinatorEmail && item.email === b.coordinatorEmail) ||
      (b.coordinatorName && (item.name === b.coordinatorName || item.username === b.coordinatorName))
    );
    setEditCoordinatorValue(coordinator ? coordinatorValue(coordinator) : '');
  };

  const handleSaveEditBatch = async (batch) => {
    const coordinator = coordinatorOptions.find(
      (item) => coordinatorValue(item) === editCoordinatorValue
    );
    const payload = {
      name: editBatchName,
      masterProgrammeId: selectedProgramme.id,
      startYear: editStartYear,
      endYear: editEndYear,
      status: editStatus,
    };
    // Use the lifecycle endpoint whenever status changes; normal details are
    // still saved through the programme-batch update endpoint.
    if (batch.status !== editStatus && batch.status === 'INACTIVE') {
      await updateProgrammeBatchStatus(batch.id, editStatus, 'Reactivating batch for update');
    }
    await updateProgrammeBatch(batch.id, { ...payload, status: batch.status === editStatus ? batch.status : 'ACTIVE' });
    if (coordinator) await assignProgrammeBatchCoordinator(batch.id, coordinator);
    if (batch.status !== editStatus) {
      await updateProgrammeBatchStatus(batch.id, editStatus, 'Updated from HOD batch setup');
    }
    setEditingBatchId(null);
  };

  const handleDeleteBatchItem = (b) => {
    triggerDeleteConfirm({
      title: 'Delete Batch?',
      itemName: b.name,
      description: 'This action cannot be undone. All data associated with this batch will be permanently removed.',
      onConfirm: () => deleteProgrammeBatch(b.id),
    });
  };

  const programmeBatches = batches.filter(
    (b) =>
      b.programmeId === programmeId ||
      b.programmeCode === selectedProgramme.code ||
      b.name.includes(selectedProgramme.code) ||
      b.programmeName === selectedProgramme.name
  );

  // Display the staff member's name while retaining email as the stable key
  // required by the programme-batch coordinator assignment endpoint.
  const coordinatorValue = (coordinator) => String(coordinator?.email || '');
  const coordinatorLabel = (coordinator) =>
    coordinator?.name || coordinator?.username || coordinator?.email || 'Unknown coordinator';
  const coordinatorOptions = programmeCoordinators.reduce((unique, coordinator) => {
    const value = coordinatorValue(coordinator);
    if (value && !unique.some((item) => coordinatorValue(item) === value)) unique.push(coordinator);
    return unique;
  }, []);
  const assignmentSignature = JSON.stringify(programmeBatches.map((batch) => [batch.id, batchCoordinatorSelections[batch.id] ?? '']));
  const assignmentsAreSaved = savedAssignmentSignature !== null && savedAssignmentSignature === assignmentSignature;

  useEffect(() => {
    setBatchCoordinatorSelections((current) => {
      const next = { ...current };
      let changed = false;
      programmeBatches.forEach((batch) => {
        const assignedCoordinator = coordinatorOptions.find(
          (coordinator) =>
            (batch.coordinatorId != null && String(coordinator.id) === String(batch.coordinatorId)) ||
            (batch.coordinatorEmail && coordinator.email === batch.coordinatorEmail) ||
            (batch.coordinatorName && (coordinator.name === batch.coordinatorName || coordinator.username === batch.coordinatorName))
        );
        const storedCoordinatorValue = next[batch.id];

        if (storedCoordinatorValue === undefined) {
          // The programme-batches API may return only a coordinator name/email
          // (with coordinatorId null). Keep that existing assignment visible.
          next[batch.id] = assignedCoordinator
            ? coordinatorValue(assignedCoordinator)
            : batch.coordinatorName || batch.coordinator || batch.coordinatorEmail
            ? `existing:${batch.coordinatorEmail || batch.coordinatorName || batch.coordinator}`
            : '';
          changed = true;
        } else if (storedCoordinatorValue.startsWith('existing:') && assignedCoordinator) {
          // The coordinator list can arrive after the batch list. Replace the
          // temporary display option with the real selector option so its name
          // is shown once, and the value remains editable/savable.
          next[batch.id] = coordinatorValue(assignedCoordinator);
          changed = true;
        }
      });
      return changed ? next : current;
    });
  }, [programmeBatches, coordinatorOptions]);

  // Step 4: Outcomes State
  const [outcomeTab, setOutcomeTab] = useState('PO');
  const [outcomesBatchId, setOutcomesBatchId] = useState('');
  const selectedOutcomesBatch = programmeBatches.find((batch) => batch.id === outcomesBatchId) || null;
  const [savedOutcomes, setSavedOutcomes] = useState({ batchId: null, signature: null });
  const [outcomesSaveState, setOutcomesSaveState] = useState('idle');

  const [availableBatchSources, setAvailableBatchSources] = useState([]);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isExcelImportModalOpen, setIsExcelImportModalOpen] = useState(false);
  const [excelImportScope, setExcelImportScope] = useState('ALL');
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = useState(false);
  const [isImportMenuOpen, setIsImportMenuOpen] = useState(false);
  const [selectedSourceBatchId, setSelectedSourceBatchId] = useState('');
  const [importLoading, setImportLoading] = useState(false);
  const [importBanner, setImportBanner] = useState(null);

  // ── Per-step completion flags ──────────────────────────────────────────────
  const progProgress = hodWorkflowProgress || {};
  const stepDone = STEPS.map((s, idx) => {
    if (Array.isArray(progProgress?.stepStatus)) {
      return !!progProgress.stepStatus[idx];
    }
    if (Array.isArray(progProgress?.completedSteps)) {
      return progProgress.completedSteps.includes(s.number);
    }
    return !!progProgress?.[s.number] || !!progProgress?.[s.path];
  });
  const completedCount = stepDone.filter(Boolean).length;
  const progressPct = Math.round((completedCount / STEPS.length) * 100);

  const rawStepParam = searchParams.get('step');
  const parsedStep = parseInt(rawStepParam, 10);
  const hasValidParam = parsedStep >= 1 && parsedStep <= STEPS.length;

  const [currentStep, setCurrentStep] = useState(
    standaloneCoordinatorAllocation ? 3 : (hasValidParam ? parsedStep : 1)
  );

  useEffect(() => {
    if (standaloneCoordinatorAllocation) {
      if (currentStep !== 3) setCurrentStep(3);
      return;
    }
    const s = parseInt(searchParams.get('step'), 10);
    if (!s || isNaN(s) || s < 1 || s > STEPS.length) {
      // Progress is display-only. A refresh must never redirect the HOD to
      // the first incomplete/current backend step.
      setSearchParams({ step: 1 }, { replace: true });
      setCurrentStep(1);
    } else if (s !== currentStep) {
      setCurrentStep(s);
    }
  }, [searchParams, currentStep, setSearchParams, standaloneCoordinatorAllocation]);

  // A workflow refresh has no preloaded screen data. Load the progress record
  // once so the correct initial step can be determined, then load only the
  // resources rendered by that step below.
  useEffect(() => {
    loadHodSetupProgress(selectedDepartmentId).catch(() => {});
  }, [loadHodSetupProgress, selectedDepartmentId]);

  // Batches are scoped by the master programme selected in the sidebar and
  // the signed-in HOD. Load once per scope on workflow entry and reuse the
  // returned list as the user moves through the workflow steps.
  useEffect(() => {
    if (!programmeId || !user?.email) return;
    const requestScope = `${programmeId}:${user.email}`;
    if (loadedBatchScopeRef.current === requestScope) return;
    loadedBatchScopeRef.current = requestScope;
    loadProgrammeBatches(programmeId, user.email).catch(() => {});
  }, [loadProgrammeBatches, programmeId, user?.email]);

  useEffect(() => {
    let cancelled = false;

    const loadCurrentStep = async () => {
      // Fetch master programmes once for each department selection. Further
      // workflow step changes reuse the already scoped shared list.
      const programmes = loadedMasterProgrammeDepartmentRef.current === selectedDepartmentId
        ? masterProgrammes
        : await loadMasterProgrammes(selectedDepartmentId);
      if (cancelled) return;

      loadedMasterProgrammeDepartmentRef.current = selectedDepartmentId;

      const hasSelectedProgramme = programmes.some((programme) => programme.id === programmeId);
      const targetProgrammeId = hasSelectedProgramme ? programmeId : programmes[0]?.id;
      if (targetProgrammeId && targetProgrammeId !== programmeId) {
        setProgrammeId(targetProgrammeId);
        // Wait for the selected programme state before requesting the active
        // tab's programme-scoped endpoint.
        return;
      }
      if (!targetProgrammeId) return;

      if (currentStep === 2 || currentStep === 3) {
        await loadProgrammeCoordinators();
      } else if (currentStep === 4) {
      } else if (currentStep === 5) {
        // Review renders the summary of batches and outcomes, so these are
        // already loaded; outcomes are this step's only extra dependency.
        await loadProgrammeOutcomes(targetProgrammeId, { includeTargets: false });
      }
    };

    loadCurrentStep().catch(() => {});
    return () => { cancelled = true; };
  }, [
    currentStep,
    loadProgrammeBatches,
    loadProgrammeCoordinators,
    assignProgrammeBatchCoordinator,
    loadProgrammeBatchOutcomes,
    loadProgrammeOutcomes,
    loadMasterProgrammes,
    programmeId,
    setProgrammeId,
    selectedDepartmentId,
  ]);

  useEffect(() => {
    if (currentStep !== 4 || programmeBatches.length === 0) {
      if (currentStep === 4 && programmeBatches.length === 0) setOutcomesBatchId('');
      return;
    }
    if (!programmeBatches.some((batch) => batch.id === outcomesBatchId)) {
      setOutcomesBatchId(programmeBatches[0].id);
    }
  }, [currentStep, outcomesBatchId, programmeBatches]);

  useEffect(() => {
    if (currentStep !== 4) return;
    let cancelled = false;
    if (!programmeId || !outcomesBatchId) {
      loadProgrammeBatchOutcomes(null, null)
        .then(() => {
          if (cancelled) return;
          setSavedOutcomes({ batchId: '', signature: outcomeSignature([], [], []) });
          setOutcomesSaveState('idle');
        })
        .catch(() => {});
      return () => { cancelled = true; };
    }
    loadProgrammeBatchOutcomes(programmeId, outcomesBatchId)
      .then(({ pos = [], psos = [], peos = [] } = {}) => {
        if (cancelled) return;
        setSavedOutcomes({ batchId: outcomesBatchId, signature: outcomeSignature(pos, psos, peos) });
        setOutcomesSaveState('idle');
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [currentStep, loadProgrammeBatchOutcomes, outcomesBatchId, programmeId]);

  useEffect(() => {
    if (currentStep !== 4 || !outcomesBatchId) {
      setAvailableBatchSources([]);
      return;
    }
    loadAvailableOutcomeSourceBatches(outcomesBatchId)
      .then((sources) => {
        setAvailableBatchSources(sources || []);
        if (sources && sources.length > 0) {
          const defaultSrc = sources.find((s) => s.isDirectPredecessor) || sources[0];
          setSelectedSourceBatchId(defaultSrc.batchId);
        }
      })
      .catch(() => setAvailableBatchSources([]));
  }, [currentStep, loadAvailableOutcomeSourceBatches, outcomesBatchId]);

  const handleOpenImportPreviousModal = () => {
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

  const handleConfirmImportPrevious = async () => {
    if (!outcomesBatchId || !selectedSourceBatchId) return;
    try {
      setImportLoading(true);
      await importBatchOutcomesFromSource(outcomesBatchId, selectedSourceBatchId);
      const srcObj = availableBatchSources.find((s) => s.batchId === selectedSourceBatchId);
      setIsImportModalOpen(false);
      setImportBanner({
        type: 'success',
        message: `Successfully imported outcomes from ${srcObj?.name || 'previous batch'} into current batch!`,
      });
      setOutcomesSaveState('idle');
      if (programmeId && outcomesBatchId) {
        await loadProgrammeBatchOutcomes(programmeId, outcomesBatchId);
      }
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

  const goToStep = (n) => {
    setCurrentStep(n);
    setSearchParams({ step: n });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const durationYears = selectedProgramme?.durationYears || 4;

  const handleStartYearChange = (val) => {
    const v = val.replace(/\D/g, '').slice(0, 4);
    setStartYearInput(v);
    if (v.length === 4) {
      const n = parseInt(v, 10);
      setBatchValidationError(n <= 2020 ? 'Start year must be greater than 2020.' : '');
      if (n > 2020) setEndYearInput(String(n + durationYears));
    } else { setBatchValidationError(''); }
  };
  const handleEndYearChange = (val) => {
    const v = val.replace(/\D/g, '').slice(0, 4);
    setEndYearInput(v);
    if (v.length === 4 && startYearInput.length === 4) {
      const s = parseInt(startYearInput, 10);
      const en = parseInt(v, 10);
      if (s > 2020 && en !== s + durationYears) {
        setBatchValidationError(`End year must be ${s + durationYears} for this ${durationYears}-year programme.`);
      } else {
        setBatchValidationError('');
      }
    }
  };

  const handleCreateBatch = async (e) => {
    e.preventDefault();
    const s = parseInt(startYearInput, 10), en = parseInt(endYearInput, 10);
    if (!s || s <= 2020 || !en || en <= s || !selectedProgramme?.id) return;
    if (en !== s + durationYears) {
      setBatchValidationError(`End year must be ${s + durationYears} for this ${durationYears}-year programme.`);
      return;
    }

    const programmeLabel = selectedProgramme.code?.trim() || selectedProgramme.id;
    const coordinator = coordinatorOptions.find(
      (item) => coordinatorValue(item) === newBatchCoordinatorValue
    );
    try {
      const batch = await createProgrammeBatch({
        masterProgrammeId: selectedProgramme.id,
        name: `${programmeLabel} ${s}-${en}`,
        startYear: s,
        endYear: en,
        durationYears,
        yearLevel: 'First Year',
        status: 'ACTIVE',
      });
      if (!batch?.id) throw new Error('The programme batch was not created.');
      if (coordinator) await assignProgrammeBatchCoordinator(batch.id, coordinator);
      setBatchId(batch.id);
      setNewBatchCoordinatorValue('');
    } catch (error) {
      console.error('Failed to create programme batch or assign its coordinator:', error);
      setBatchValidationError(error?.response?.data?.message || error?.message || 'Unable to create the programme batch. Please try again.');
    }
  };

  const handleBulkSaveCoordinatorAssignments = async () => {
    if (assignmentSaveState === 'saving' || assignmentsAreSaved) return;
    const assignments = programmeBatches
      .map((batch) => {
        const coordinator = coordinatorOptions.find(
          (person) => coordinatorValue(person) === String(batchCoordinatorSelections[batch.id])
        );
        return coordinator ? { batch, coordinator } : null;
      })
      .filter(Boolean);

    if (assignments.length === 0) {
      setAssignmentSaveState('empty');
      return;
    }

    setAssignmentSaveState('saving');
    try {
      await Promise.all(assignments.map(({ batch, coordinator }) => (
        assignProgrammeBatchCoordinator(batch.id, coordinator)
      )));
      setSavedAssignmentSignature(assignmentSignature);
      setAssignmentSaveState('saved');
      // A successful assignment request is still a successful save even if
      // the optional refresh has a transient failure.
      loadProgrammeBatches(selectedProgramme.id, user?.email).catch(() => {});
    } catch (error) {
      console.error('Failed to save programme coordinator assignments:', error);
      setAssignmentSaveState('error');
    }
  };

  // ── PO HANDLERS ─────────────────────────────────────────────────────────────
  const handleAddPO = () => {
    const newPo = {
      code: '',
      statement: '',
      target: 2.5,
      competencies: [],
    };
    updateProgrammePOs(programmeId, [...activePOs, newPo]);
  };
  const handleUpdatePOCode = (i, v) => {
    updateProgrammePOs(programmeId, activePOs.map((p, idx) => (idx === i ? { ...p, code: v } : p)));
  };
  const handleUpdatePOField = (i, field, value) => {
    updateProgrammePOs(programmeId, activePOs.map((p, idx) => (
      idx === i ? { ...p, [field]: value } : p
    )));
  };
  const handleUpdatePOStatement = (i, v) => {
    updateProgrammePOs(programmeId, activePOs.map((p, idx) => (
      idx === i ? { ...p, statement: v, description: v } : p
    )));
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
        return { ...p, competencies: [...comps, {
          code: `${p.code || ''}.${comps.length + 1}`,
          statement: '',
        }] };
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
  const handleUpdatePOCompetencyField = (pi, ci, field, value) => {
    updateProgrammePOs(
      programmeId,
      activePOs.map((p, i) => {
        if (i !== pi) return p;
        const comps = [...(p.competencies || [])];
        comps[ci] = { ...comps[ci], [field]: value };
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
  const normalisedPSOs = activePSOs.map((pso) => ({
    ...pso,
    // The supplied PSO response has no competency field, so do not generate
    // UI-only competency data that was not returned by the backend.
    competencies: pso.competencies || [],
  }));

  const handleAddPSO = () => {
    const newPso = {
      code: '',
      statement: '',
      target: 2.5,
      competencies: [],
    };
    updateProgrammePSOs(programmeId, [...normalisedPSOs, newPso]);
  };
  const handleUpdatePSOCode = (i, v) => {
    updateProgrammePSOs(programmeId, normalisedPSOs.map((p, idx) => (idx === i ? { ...p, code: v } : p)));
  };
  const handleUpdatePSOField = (i, field, value) => {
    updateProgrammePSOs(programmeId, normalisedPSOs.map((p, idx) => (
      idx === i ? { ...p, [field]: value } : p
    )));
  };
  const handleUpdatePSOStatement = (i, v) => {
    updateProgrammePSOs(programmeId, normalisedPSOs.map((p, idx) => (
      idx === i ? { ...p, statement: v, description: v } : p
    )));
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
        return { ...p, competencies: [...comps, {
          code: `${p.code || ''}.${comps.length + 1}`,
          statement: '',
        }] };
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
  const handleUpdatePSOCompetencyField = (pi, ci, field, value) => {
    updateProgrammePSOs(
      programmeId,
      normalisedPSOs.map((p, i) => {
        if (i !== pi) return p;
        const comps = [...(p.competencies || [])];
        comps[ci] = { ...comps[ci], [field]: value };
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
    updateProgrammePEOs(programmeId, [...activePEOs, {
      code: '',
      name: '',
      description: '',
      statement: '',
    }]);
  };
  const handleUpdatePEOStatement = (i, v) => {
    updateProgrammePEOs(programmeId, activePEOs.map((p, idx) => (
      idx === i ? { ...p, statement: v, name: v, description: v } : p
    )));
  };
  const handleUpdatePEOField = (i, field, value) => {
    updateProgrammePEOs(programmeId, activePEOs.map((p, idx) => (
      idx === i ? { ...p, [field]: value } : p
    )));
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

  const currentOutcomeSignature = outcomeSignature(activePOs, normalisedPSOs, activePEOs);
  const outcomesAreSaved =
    savedOutcomes.batchId === outcomesBatchId &&
    savedOutcomes.signature === currentOutcomeSignature;

  const handleSaveBatchOutcomes = async () => {
    if (!outcomesBatchId) {
      alert('Select a Programme Batch before saving PO, PSO, and PEO outcomes.');
      return false;
    }

    setOutcomesSaveState('saving');
    try {
      const saved = await saveProgrammeBatchOutcomeDefinitions(selectedProgramme.id, outcomesBatchId, {
        pos: activePOs,
        psos: normalisedPSOs,
        peos: activePEOs,
      });
      const pos = saved?.pos ?? activePOs;
      const psos = saved?.psos ?? normalisedPSOs;
      const peos = saved?.peos ?? activePEOs;
      setSavedOutcomes({ batchId: outcomesBatchId, signature: outcomeSignature(pos, psos, peos) });
      setOutcomesSaveState('saved');
      return true;
    } catch (error) {
      console.error('Failed to save Programme Batch outcomes:', error);
      setOutcomesSaveState('error');
      alert(getErrorMessage(error, 'Unable to save programme outcomes.'));
      return false;
    }
  };

  const currentStepMeta = STEPS[currentStep - 1] || STEPS[0];

  const handleSaveAndNext = async () => {
    if (currentStep === 2 && editingBatchId) {
      const editingBatch = programmeBatches.find((b) => b.id === editingBatchId);
      if (editingBatch) {
        await handleSaveEditBatch(editingBatch);
      }
    }
    if (currentStep === 3) {
      if (!assignmentsAreSaved) {
        await handleBulkSaveCoordinatorAssignments();
      }
    }
    if (currentStep === 4) {
      const saved = outcomesAreSaved || await handleSaveBatchOutcomes();
      if (!saved) return;
    }
    await markHodWorkflowStepComplete(selectedProgramme.id, currentStep);
    if (currentStep < STEPS.length) {
      goToStep(currentStep + 1);
    }
  };

  const handlePrevStep = () => {
    if (currentStep > 1) {
      goToStep(currentStep - 1);
    }
  };

  const handleFinish = async () => {
    await markHodWorkflowStepComplete(selectedProgramme.id, STEPS.length);
    navigate('/hod/dashboard');
  };

  const activeBatchObj = batches.find((b) => b.id === batchId) || batches[0];

  return (
    <div className="animated-page hod-setup-container">
      {/* ── HEADER ──────────────────────────────────────────────────────────── */}
      {standaloneCoordinatorAllocation && (
        <div className="hod-setup-header">
          <div>
            <h2 className="hod-setup-header-title">
              Programme Coordinator Allocation
            </h2>
            <p className="hod-setup-header-subtitle">
              Assign Programme Coordinators to each batch in the selected master programme.
            </p>
          </div>

          <div className="hod-setup-header-controls">
            <div style={{ position: 'relative' }}>
              <select
                aria-label="Master programme selector"
                value={programmeId}
                onChange={(event) => setProgrammeId(event.target.value)}
                className="hod-setup-select-prog"
              >
                {masterProgrammes.map((programme) => (
                  <option key={programme.id} value={programme.id}>
                    {programme.code} — {programme.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={13} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--brand-primary)', pointerEvents: 'none' }} />
            </div>
            <button
              type="button"
              onClick={handleBulkSaveCoordinatorAssignments}
              disabled={assignmentSaveState === 'saving' || assignmentsAreSaved || programmeBatches.length === 0}
              className="btn btn-primary"
              style={{ height: '38px', padding: '0 18px', fontSize: '12.5px', fontWeight: '800', opacity: assignmentSaveState === 'saving' || assignmentsAreSaved || programmeBatches.length === 0 ? 0.6 : 1, cursor: assignmentSaveState === 'saving' || assignmentsAreSaved || programmeBatches.length === 0 ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap' }}
            >
              <Save size={14} /> {assignmentSaveState === 'saving' ? 'Saving Assignments…' : assignmentsAreSaved ? 'Saved' : 'Save Assignments'}
            </button>
          </div>
        </div>
      )}

      {!standaloneCoordinatorAllocation && (
        <div className="hod-setup-header hod-setup-header--workflow">
          <div className="hod-setup-header-left">
            <h2 className="hod-setup-header-title">
              {currentStepMeta.title}
            </h2>
          </div>

          {/* Target Programme Selector & Exit */}
          <div className="hod-setup-header-controls hod-setup-header-controls--fixed">
            <div style={{ position: 'relative' }}>
              <select
                value={programmeId}
                onChange={(e) => {
                  const nextProgId = e.target.value;
                  setProgrammeId(nextProgId);
                }}
                className="hod-setup-select-prog"
              >
                {masterProgrammes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={13} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--brand-primary)', pointerEvents: 'none' }} />
            </div>

            <button
              onClick={() => navigate('/hod/dashboard')}
              className="hod-setup-btn-exit"
            >
              <X size={14} /> Exit
            </button>
          </div>
        </div>
      )}

      {/* ── STEP STEPPER (icon circles) ───────────────────────────────────────── */}
      {!standaloneCoordinatorAllocation && (
        <div className="hod-setup-stepper-card">
          <div style={{ position: 'relative' }}>
            {/* connector line */}
            <div
              className="hod-setup-stepper-connector"
              style={{
                left: `${100 / (STEPS.length * 2)}%`,
                right: `${100 / (STEPS.length * 2)}%`,
              }}
            />
            <div
              className="hod-setup-stepper-grid"
              style={{
                gridTemplateColumns: `repeat(${STEPS.length}, 1fr)`,
              }}
            >
              {STEPS.map((s) => {
                const done   = stepDone[s.number - 1];
                const active = currentStep === s.number;
                const Icon   = s.icon;
                return (
                  <button
                    key={s.number}
                    type="button"
                    onClick={() => goToStep(s.number)}
                    className="hod-setup-step-btn"
                    style={{
                      opacity: active || done ? 1 : 0.55,
                    }}
                  >
                    <div
                      className="hod-setup-step-icon"
                      style={{
                        background: done ? '#f0fdf4' : active ? s.bg : '#f8fafc',
                        border: `2px solid ${done ? '#86efac' : active ? s.color : '#e2e8f0'}`,
                        color: done ? '#16a34a' : active ? s.color : 'var(--text-muted)',
                        boxShadow: active ? `0 4px 12px ${s.color}33` : 'none',
                      }}
                    >
                      {done ? <Check size={14} style={{ color: '#16a34a' }} /> : <Icon size={14} />}
                    </div>
                    <div
                      className="hod-setup-step-title"
                      style={{
                        fontWeight: active ? '800' : done ? '700' : '600',
                        color: done ? '#16a34a' : active ? 'var(--text-primary)' : 'var(--text-muted)',
                      }}
                    >
                      {s.title}
                    </div>
                    <div className="hod-setup-step-desc">
                      {s.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── STEP CONTENT WITH ISOLATED ERROR BOUNDARY ────────────────────────── */}
      <ErrorBoundary
        fallbackTitle={`Step ${currentStep} Error (${STEPS[currentStep - 1]?.title || 'Setup Step'})`}
        fallbackMessage={`An error occurred while loading this setup step. You can retry or switch to another step.`}
      >
      {/* ── STEP 1: COURSE OWNERSHIP ───────────────────────────────────────── */}
      {currentStep === 1 && (
        <div className="hod-setup-card">
          <div className="hod-setup-card-header">
            <h3 className="hod-setup-card-title">
              Step 1: Programme-Batch Courses
            </h3>
            <p className="hod-setup-card-desc">
              Courses are no longer maintained as master courses by the HOD.
            </p>
          </div>
          <div className="hod-setup-info-box">
            The Programme Coordinator adds and manages each course directly within its selected programme batch, including code, name, credits, type, semester, and Course Coordinator. Continue with Batch Setup to create or manage batches.
          </div>
        </div>
      )}

      {/* ── STEP 2: BATCH SETUP ───────────────────────────────────────────── */}
      {currentStep === 2 && (
        <div className="hod-setup-card">
          <div className="hod-setup-card-header">
            <h3 className="hod-setup-card-title">
              Step 2: Active Student Batch Setup
            </h3>
            <p className="hod-setup-card-desc">
              Initialize 4-year student batches for {selectedProgramme.name} ({durationYears} Years duration).
            </p>
          </div>

          <form onSubmit={handleCreateBatch} className="hod-setup-batch-form">
            <div className="hod-setup-batch-form-title">Create New Student Batch</div>
            <div className="hod-setup-batch-form-grid">
              <div>
                <label className="hod-form-label">Start Academic Year *</label>
                <input type="text" placeholder="2025" value={startYearInput} onChange={(e) => handleStartYearChange(e.target.value)} className="hod-form-input" />
              </div>
              <div>
                <label className="hod-form-label">Graduation Year *</label>
                <input type="text" placeholder="2029" value={endYearInput} onChange={(e) => handleEndYearChange(e.target.value)} className="hod-form-input" />
              </div>
              <div>
                <label className="hod-form-label">Programme Coordinator</label>
                <select value={newBatchCoordinatorValue} onChange={(event) => setNewBatchCoordinatorValue(event.target.value)} className="hod-form-input" style={{ cursor: 'pointer', fontSize: '12px' }}>
                  <option value="">Assign later in Step 3</option>
                  {coordinatorOptions.map((coordinator) => (
                    <option key={coordinatorValue(coordinator)} value={coordinatorValue(coordinator)}>
                      {coordinatorLabel(coordinator)} — {coordinator.email}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" className="btn btn-primary" style={{ height: '38px', padding: '0 18px', fontSize: '13px', fontWeight: '800' }}>
                <Plus size={15} /> Add Batch
              </button>
            </div>
            {batchValidationError && <div className="hod-setup-batch-form-error">{batchValidationError}</div>}
          </form>

          <table className="audit-data-table" style={{ marginBottom: '24px' }}>
            <thead>
              <tr style={{ background: '#f8fafc' }}>
                <th>Batch Name</th>
                <th style={{ width: '140px' }}>Start AY</th>
                <th style={{ width: '140px' }}>End AY</th>
                <th style={{ width: '220px' }}>Programme Coordinator</th>
                <th style={{ width: '130px', textAlign: 'center' }}>Status</th>
                <th style={{ width: '110px', textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {programmeBatches.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', fontSize: '12.5px' }}>
                    No active batches found for {selectedProgramme.name}. Create one above to get started.
                  </td>
                </tr>
              )}
              {programmeBatches.map((b) => {
                const isEditing = editingBatchId === b.id;
                return (
                  <tr key={b.id}>
                    <td>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editBatchName}
                          onChange={(e) => setEditBatchName(e.target.value)}
                          className="hod-form-input"
                          style={{ height: '34px', fontSize: '12px' }}
                        />
                      ) : (
                        <span style={{ fontWeight: '700', color: 'var(--text-primary)' }}>{b.name}</span>
                      )}
                    </td>
                    <td>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editStartYear}
                          onChange={(e) => setEditStartYear(e.target.value)}
                          className="hod-form-input"
                          style={{ height: '34px', fontSize: '12px' }}
                        />
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>{b.startYear}</span>
                      )}
                    </td>
                    <td>
                      {isEditing ? (
                        <input
                          type="text"
                          value={editEndYear}
                          onChange={(e) => setEditEndYear(e.target.value)}
                          className="hod-form-input"
                          style={{ height: '34px', fontSize: '12px' }}
                        />
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>{b.endYear}</span>
                      )}
                    </td>
                    <td>
                      {isEditing ? (
                        <select
                          value={editCoordinatorValue}
                          onChange={(event) => setEditCoordinatorValue(event.target.value)}
                          className="hod-form-input"
                          style={{ height: '34px', fontSize: '11.5px' }}
                        >
                          <option value="">Unassigned</option>
                          {coordinatorOptions.map((coordinator) => (
                            <option key={coordinatorValue(coordinator)} value={coordinatorValue(coordinator)}>
                              {coordinatorLabel(coordinator)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span style={{ color: b.coordinatorName || b.coordinatorEmail ? 'var(--text-primary)' : 'var(--text-muted)', fontSize: '12px', fontWeight: '600' }}>
                          {b.coordinatorName || b.coordinator || b.coordinatorEmail || 'Unassigned'}
                        </span>
                      )}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      {isEditing ? (
                        <select
                          value={editStatus}
                          onChange={(e) => setEditStatus(e.target.value)}
                          className="hod-form-input"
                          style={{ height: '34px', fontSize: '11.5px', padding: '0 6px' }}
                        >
                          <option value="ACTIVE">ACTIVE</option>
                          <option value="INACTIVE">INACTIVE</option>
                          <option value="GRADUATED">GRADUATED</option>
                        </select>
                      ) : (
                        <span className={`hod-setup-batch-status-badge ${b.status === 'ACTIVE' ? 'hod-setup-batch-status-badge--active' : 'hod-setup-batch-status-badge--default'}`}>
                          {b.status}
                        </span>
                      )}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      {isEditing ? (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => handleSaveEditBatch(b)}
                            className="hod-btn-icon-save"
                            title="Save Batch"
                          >
                            <Check size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingBatchId(null)}
                            className="hod-btn-icon-cancel"
                            title="Cancel"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => handleStartEditBatch(b)}
                            className="hod-btn-icon-edit"
                            title="Edit Batch"
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBatchItem(b)}
                            className="hod-btn-icon-delete"
                            title="Delete Batch"
                          >
                            <Trash2 size={13} />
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
      )}

      {/* ── STEP 3: PROGRAMME COORDINATOR ALLOCATION ───────────────────────── */}
      {currentStep === 3 && (
        <div className="hod-setup-card">
          {!standaloneCoordinatorAllocation && (
            <div className="hod-setup-card-header hod-setup-card-header--row">
              <div>
                <h3 className="hod-setup-card-title">
                  Step 3: Programme Coordinator Allocation
                </h3>
                <p className="hod-setup-card-desc">
                  Assign a Programme Coordinator to each Programme Batch under {selectedProgramme.name}.
                </p>
              </div>
              <button
                type="button"
                onClick={handleBulkSaveCoordinatorAssignments}
                disabled={assignmentSaveState === 'saving' || assignmentsAreSaved || programmeBatches.length === 0}
                className="btn btn-primary"
                style={{ height: '38px', padding: '0 18px', fontSize: '12.5px', fontWeight: '800', opacity: assignmentSaveState === 'saving' || assignmentsAreSaved || programmeBatches.length === 0 ? 0.6 : 1, cursor: assignmentSaveState === 'saving' || assignmentsAreSaved || programmeBatches.length === 0 ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap' }}
              >
                <Save size={14} /> {assignmentSaveState === 'saving' ? 'Saving Assignments…' : assignmentsAreSaved ? 'Saved' : 'Save Assignments'}
              </button>
            </div>
          )}

          <div className="hod-setup-alloc-table-card">
            <table className="audit-data-table">
              <thead>
                <tr>
                  <th style={{ width: '150px' }}>Programme Code</th>
                  <th style={{ width: '220px' }}>Programme Name</th>
                  <th style={{ width: '300px' }}>Programme Batch</th>
                  <th style={{ width: '270px' }}>Programme Coordinator</th>
                </tr>
              </thead>
              <tbody>
                {programmeBatches.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)', fontSize: '12.5px' }}>
                      No Programme Batches found for {selectedProgramme.name}. Create a batch in Step 2 before assigning a coordinator.
                    </td>
                  </tr>
                ) : programmeBatches.map((batch) => (
                  <tr key={batch.id}>
                    <td style={{ fontWeight: '700', color: 'var(--brand-primary)' }}>{selectedProgramme.code}</td>
                    <td style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{selectedProgramme.name}</td>
                    <td>
                      <span className="hod-setup-alloc-batch-badge">
                        {batch.name}
                      </span>
                    </td>
                    <td>
                      {(() => {
                        const selectedValue = batchCoordinatorSelections[batch.id] ?? '';
                        const hasSavedCoordinatorOnly = selectedValue.startsWith('existing:');
                        const savedCoordinatorLabel = batch.coordinatorName || batch.coordinator || batch.coordinatorEmail;
                        return (
                          <select
                            value={selectedValue}
                            onChange={(event) => {
                              setAssignmentSaveState('idle');
                              setBatchCoordinatorSelections((current) => ({ ...current, [batch.id]: event.target.value }));
                            }}
                            className="hod-setup-alloc-select"
                          >
                            <option value="">Select Programme Coordinator</option>
                            {hasSavedCoordinatorOnly && (
                              <option value={selectedValue}>{savedCoordinatorLabel}</option>
                            )}
                            {coordinatorOptions.map((coordinator) => (
                              <option key={coordinatorValue(coordinator)} value={coordinatorValue(coordinator)}>
                                {coordinatorLabel(coordinator)}
                              </option>
                            ))}
                          </select>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {assignmentSaveState === 'saved' && (
            <div className="hod-setup-alloc-toast-saved">
              <CheckCircle2 size={16} style={{ color: '#16a34a', flexShrink: 0 }} />
              <span className="hod-setup-alloc-toast-saved-text">Programme Coordinator assignments saved successfully.</span>
            </div>
          )}
          {assignmentSaveState === 'empty' && (
            <div className="hod-setup-alloc-toast-empty">Select at least one Programme Coordinator before saving.</div>
          )}
          {assignmentSaveState === 'error' && (
            <div className="hod-setup-alloc-toast-error">Unable to save the assignments. Please try again.</div>
          )}
        </div>
      )}

      {/* ── STEP 4: PO / PSO / PEO OUTCOME FRAMEWORK ───────────────────────── */}
      {currentStep === 4 && (
        <div className="hod-setup-card">
          {/* Header & Sub-tabs */}
          <div className="hod-setup-card-header">
            <div className="hod-setup-card-header--row">
              <div>
                <h3 className="hod-setup-card-title">
                  Step 4: Outcome Framework Configuration (PO / PSO / PEO)
                </h3>
                <p className="hod-setup-card-desc">
                  Define outcome statements and competency breakdowns for a specific Programme Batch under {selectedProgramme.name}.
                </p>
              </div>
              <div className="hod-outcomes-actions">
                <div style={{ position: 'relative' }}>
                  <select
                    value={outcomesBatchId}
                    onChange={(event) => setOutcomesBatchId(event.target.value)}
                    disabled={programmeBatches.length === 0}
                    style={{ height: '38px', minWidth: '200px', padding: '0 32px 0 12px', fontSize: '12.5px', fontWeight: '700', color: '#0369a1', border: '1.5px solid #bae6fd', borderRadius: '8px', background: '#f0f9ff', cursor: programmeBatches.length === 0 ? 'not-allowed' : 'pointer', outline: 'none', appearance: 'none', fontFamily: 'inherit' }}
                  >
                    <option value="">Select Programme Batch</option>
                    {programmeBatches.map((batch) => (
                      <option key={batch.id} value={batch.id}>{batch.name}</option>
                    ))}
                  </select>
                  <ChevronDown size={13} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: '#0284c7', pointerEvents: 'none' }} />
                </div>

                <button
                  type="button"
                  onClick={handleOpenImportPreviousModal}
                  disabled={!outcomesBatchId || availableBatchSources.length === 0 || outcomesSaveState === 'saving' || importLoading}
                  title={availableBatchSources.length === 0 ? "No previous batches with outcomes found" : "Import POs, PSOs & PEOs from a previous batch"}
                  className={`hod-outcomes-btn-import ${availableBatchSources.length > 0 ? 'hod-outcomes-btn-import--active' : ''}`}
                  style={{ height: '38px' }}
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
                    disabled={!outcomesBatchId}
                    title="Download Excel templates (.xlsx)"
                    className="hod-outcomes-btn-dropdown-trigger"
                    style={{ height: '38px' }}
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
                            await downloadOutcomeTemplate(outcomesBatchId, 'ALL');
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
                            await downloadOutcomeTemplate(outcomesBatchId, 'PO');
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
                            await downloadOutcomeTemplate(outcomesBatchId, 'PSO');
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
                    disabled={!outcomesBatchId}
                    title="Import POs, PSOs & Competencies from Excel workbook"
                    className="hod-outcomes-btn-excel-trigger"
                    style={{ height: '38px' }}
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
                  type="button"
                  onClick={handleSaveBatchOutcomes}
                  disabled={!selectedOutcomesBatch || outcomesSaveState === 'saving' || outcomesAreSaved}
                  className="btn btn-primary"
                  style={{ height: '38px', padding: '0 18px', fontSize: '12.5px', fontWeight: '800', whiteSpace: 'nowrap', opacity: !selectedOutcomesBatch || outcomesSaveState === 'saving' || outcomesAreSaved ? 0.6 : 1, cursor: !selectedOutcomesBatch || outcomesSaveState === 'saving' || outcomesAreSaved ? 'not-allowed' : 'pointer' }}
                >
                  <Save size={14} /> {outcomesSaveState === 'saving' ? 'Saving…' : outcomesAreSaved ? 'Saved' : 'Save Outcomes'}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '16px', flexWrap: 'wrap', marginTop: '18px' }}>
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
                    onClick={() => setOutcomeTab(tab)}
                    className={`hod-outcomes-tab-btn ${outcomeTab === tab ? 'hod-outcomes-tab-btn--active' : ''}`}
                  >
                    {label}
                  </button>
                ))}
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

          {!selectedOutcomesBatch && (
            <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '12px 14px', marginBottom: '16px', color: '#92400e', fontSize: '12.5px', fontWeight: '600' }}>
              {programmeBatches.length === 0
                ? 'Create a Programme Batch in Step 2 before defining PO, PSO, and PEO.'
                : 'Select a Programme Batch to load and manage its PO, PSO, and PEO definitions.'}
            </div>
          )}

          {/* TAB: PO */}
          {outcomeTab === 'PO' && (
            <div className="hod-outcomes-list">
              {activePOs.map((po, idx) => (
                <div key={idx} className="hod-outcome-card hod-outcome-card--po">
                  <div className={`hod-outcome-header-row ${po.competencies?.length ? 'hod-outcome-header-row--has-comp' : ''}`} style={{ flexWrap: 'nowrap' }}>
                    <input
                      type="text"
                      placeholder="Code"
                      value={po.code || ''}
                      onChange={(e) => handleUpdatePOCode(idx, e.target.value)}
                      className="hod-outcome-code-input hod-outcome-code-input--po"
                      style={{ width: '82px', flexShrink: 0 }}
                    />
                    <input
                      type="text"
                      placeholder="Outcome name"
                      value={po.statement || ''}
                      onChange={(e) => handleUpdatePOStatement(idx, e.target.value)}
                      className="hod-outcome-statement-input"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddPOCompetency(idx)}
                      className="hod-outcome-btn-add-comp"
                    >
                      <Plus size={13} /> Competency
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePO(idx)}
                      className="hod-outcome-btn-delete"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>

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
                                  value={comp.statement || ''}
                                  onChange={(e) => handleUpdatePOCompetency(idx, ci, e.target.value)}
                                  className="hod-outcome-comp-input"
                                />
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <button
                                  type="button"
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

              <button
                type="button"
                onClick={handleAddPO}
                className="hod-outcome-btn-add hod-outcome-btn-add--po"
              >
                <Plus size={15} /> Add Programme Outcome (PO{activePOs.length + 1})
              </button>
            </div>
          )}

          {/* TAB: PSO */}
          {outcomeTab === 'PSO' && (
            <div className="hod-outcomes-list">
              {normalisedPSOs.map((pso, idx) => (
                <div key={idx} className="hod-outcome-card hod-outcome-card--pso">
                  <div className={`hod-outcome-header-row ${pso.competencies.length ? 'hod-outcome-header-row--has-comp' : ''}`} style={{ flexWrap: 'nowrap' }}>
                    <input
                      type="text"
                      placeholder="Code"
                      value={pso.code || ''}
                      onChange={(e) => handleUpdatePSOCode(idx, e.target.value)}
                      className="hod-outcome-code-input hod-outcome-code-input--pso"
                      style={{ width: '82px', flexShrink: 0 }}
                    />
                    <input
                      type="text"
                      placeholder="Outcome name"
                      value={pso.statement || ''}
                      onChange={(e) => handleUpdatePSOStatement(idx, e.target.value)}
                      className="hod-outcome-statement-input"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddPSOCompetency(idx)}
                      className="hod-outcome-btn-add-comp"
                    >
                      <Plus size={13} /> Competency
                    </button>
                    <button
                      type="button"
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
                                  value={comp.statement || ''}
                                  onChange={(e) => handleUpdatePSOCompetency(idx, ci, e.target.value)}
                                  className="hod-outcome-comp-input"
                                />
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <button
                                  type="button"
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
                type="button"
                onClick={handleAddPSO}
                className="hod-outcome-btn-add hod-outcome-btn-add--pso"
              >
                <Plus size={15} /> Add Programme Specific Outcome (PSO{normalisedPSOs.length + 1})
              </button>
            </div>
          )}

          {/* TAB: PEO */}
          {outcomeTab === 'PEO' && (
            <div className="hod-outcomes-list hod-outcomes-list--peo">
              {activePEOs.map((peo, idx) => (
                <div key={idx} className="hod-outcome-card hod-outcome-card--peo">
                  <span className="hod-outcome-peo-code">{peo.code || ''}</span>
                  <input
                    type="text"
                    placeholder="Objective statement"
                    value={peo.statement ?? peo.description ?? peo.name ?? ''}
                    onChange={(e) => handleUpdatePEOStatement(idx, e.target.value)}
                    className="hod-outcome-statement-input"
                  />
                  <button
                    type="button"
                    onClick={() => handleDeletePEO(idx)}
                    className="hod-outcome-btn-delete"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={handleAddPEO}
                className="hod-outcome-btn-add hod-outcome-btn-add--peo"
              >
                <Plus size={15} /> Add Programme Educational Objective (PEO{activePEOs.length + 1})
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── STEP 5: REVIEW & CONFIRM (RELEVANT INFO FROM PREVIOUS TABS) ────── */}
      {currentStep === 5 && (
        <div className="hod-setup-card">
          <div className="hod-setup-card-header">
            <h3 className="hod-setup-card-title">
              Step 5: Review &amp; Confirm Setup
            </h3>
            <p className="hod-setup-card-desc">
              Summary of all configurations from previous setup tabs for {selectedProgramme.name}.
            </p>
          </div>

          <div className="hod-setup-review-grid">
            {/* Step 1 Summary */}
            <div className="hod-setup-review-card">
              <div className="hod-setup-review-step-label">Step 1: Course Ownership</div>
              <div className="hod-setup-review-card-title">{selectedProgramme.name} ({selectedProgramme.code})</div>
              <div className="hod-setup-review-card-detail hod-setup-review-card-detail--primary">
                Managed directly by the Programme Coordinator for each batch.
              </div>
            </div>

            {/* Step 2 Summary */}
            <div className="hod-setup-review-card">
              <div className="hod-setup-review-step-label">Step 2: Active Student Batch</div>
              <div className="hod-setup-review-card-title">{activeBatchObj?.name || '—'}</div>
              <div className="hod-setup-review-card-detail hod-setup-review-card-detail--green">
                Lifecycle Status: <span className="hod-setup-review-badge">{activeBatchObj?.status || '—'}</span>
              </div>
            </div>

            {/* Step 3 Summary */}
            <div className="hod-setup-review-card">
              <div className="hod-setup-review-step-label">Step 3: Coordinator Allocation</div>
              <div className="hod-setup-review-card-title">{programmeBatches.filter((batch) => batch.coordinatorId || batchCoordinatorSelections[batch.id]).length} of {programmeBatches.length} batches assigned</div>
              <div className="hod-setup-review-card-detail hod-setup-review-card-detail--green">
                Assignment Status: <span className="hod-setup-review-badge">Ready for review</span>
              </div>
            </div>

            {/* Step 4 Summary */}
            <div className="hod-setup-review-card">
              <div className="hod-setup-review-step-label">Step 4: Outcome Framework</div>
              <div className="hod-setup-review-card-title">{activePOs.length} POs · {normalisedPSOs.length} PSOs · {activePEOs.length} PEOs</div>
              <div className="hod-setup-review-card-detail hod-setup-review-card-detail--green">
                Competencies: <span className="hod-setup-review-badge">✓ Verified &amp; Mapped</span>
              </div>
            </div>
          </div>
        </div>
      )}
      </ErrorBoundary>

      {/* ── STEPPER BOTTOM FOOTER NAV ─────────────────────────────────────── */}
      {!standaloneCoordinatorAllocation && (
        <div className="hod-setup-footer-nav">
          {/* Extreme Left: Previous */}
          <div className="hod-setup-footer-nav-left">
            {currentStep > 1 && (
              <button
                type="button"
                onClick={handlePrevStep}
                className="hod-setup-footer-btn-prev"
              >
                <ArrowLeft size={14} /> Previous Step
              </button>
            )}
          </div>

          {/* Middle: Step dots & steps remaining */}
          <div className="hod-setup-footer-nav-center">
            <div className="hod-setup-footer-dots">
              {STEPS.map((s) => (
                <div
                  key={s.number}
                  onClick={() => goToStep(s.number)}
                  className="hod-setup-footer-dot"
                  style={{
                    width: currentStep === s.number ? '20px' : '6px',
                    background: stepDone[s.number - 1] ? '#16a34a' : currentStep === s.number ? 'var(--brand-primary)' : '#e2e8f0',
                  }}
                />
              ))}
            </div>

            {completedCount === STEPS.length ? (
              <span className="hod-setup-footer-status-complete">
                <Check size={11} /> All complete
              </span>
            ) : (
              <span className="hod-setup-footer-status-remaining">
                {STEPS.length - completedCount} step{STEPS.length - completedCount !== 1 ? 's' : ''} remaining
              </span>
            )}
          </div>

          {/* Extreme Right: Save & Continue / Finish */}
          <div className="hod-setup-footer-nav-right">
            {currentStep < STEPS.length ? (
              <button
                type="button"
                onClick={handleSaveAndNext}
                className="hod-setup-footer-btn-next"
              >
                Save &amp; Continue <ArrowRight size={14} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="hod-setup-footer-btn-finish"
              >
                <CheckCircle2 size={15} /> Finish Setup &amp; Go to Dashboard
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── EXCEL BULK IMPORT MODAL ────────────────────────────────────────── */}
      <OutcomeExcelImportModal
        isOpen={isExcelImportModalOpen}
        onClose={() => setIsExcelImportModalOpen(false)}
        batchId={outcomesBatchId}
        batchName={programmeBatches.find((b) => b.id === outcomesBatchId)?.name || outcomesBatchId}
        programmeId={programmeId}
        programmeName={selectedProgramme?.name}
        initialScope={excelImportScope}
        onImportSuccess={async (result, scope) => {
          const successMsg = scope === 'PO'
            ? `Successfully imported ${result.totalPOsImported || 0} POs and ${result.totalCompetenciesImported || 0} PO competencies (PSOs preserved)!`
            : scope === 'PSO'
            ? `Successfully imported ${result.totalPSOsImported || 0} PSOs and ${result.totalCompetenciesImported || 0} PSO competencies (POs preserved)!`
            : `Successfully imported ${result.totalPOsImported || 0} POs and ${result.totalPSOsImported || 0} PSOs with ${result.totalCompetenciesImported || 0} competencies from Excel!`;

          setImportBanner({
            type: 'success',
            message: successMsg,
          });
          if (programmeId && outcomesBatchId) {
            await loadProgrammeBatchOutcomes(programmeId, outcomesBatchId);
          }
          setTimeout(() => setImportBanner(null), 6000);
        }}
      />

      {/* ── IMPORT OUTCOMES FROM PREVIOUS BATCH MODAL ─────────────────────── */}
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
                  {programmeBatches.find((b) => b.id === outcomesBatchId)?.name || outcomesBatchId}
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
                onClick={handleConfirmImportPrevious}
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
