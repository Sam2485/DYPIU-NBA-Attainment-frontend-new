import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Target, FileSpreadsheet, Plus, Trash2, Save, CheckCircle2, Clock, XCircle, UserCheck, ShieldCheck, Send, Lock, Download, AlertCircle, AlertTriangle, X, ChevronDown } from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import { useAuth } from '../../context/AuthContext';
import RowButtons from '../../components/common/RowButtons';
import SectionSaveFooter from '../../components/layout/SectionSaveFooter';
import DeleteConfirmModal from '../../components/common/DeleteConfirmModal';
import RequestRevisionCard from '../../components/common/RequestRevisionCard';
import { getErrorMessage } from '../../utils/errorMessage';

const EMPTY_TARGETS = {};
const outcomeSignature = (outcomes = []) => JSON.stringify(outcomes.map((outcome) => ({
  code: String(outcome.code ?? '').trim(),
  statement: String(outcome.statement ?? '').trim(),
  targetLevel: Number(outcome.targetLevel ?? outcome.target ?? 2),
  bloomsLevel: outcome.bloomsLevel ?? 'UNDERSTAND',
})));

const isCompleteCourseOutcome = (outcome) => {
  const target = outcome?.targetLevel ?? outcome?.target;
  const targetNumber = Number(target);
  return Boolean(String(outcome?.code ?? '').trim())
    && Boolean(String(outcome?.statement ?? '').trim())
    && target !== null
    && target !== undefined
    && String(target).trim() !== ''
    && Number.isFinite(targetNumber)
    && targetNumber >= 1
    && targetNumber <= 3;
};

export default function OutcomesManagement({ hideFooter = false, hideHeader = false, readOnly = false, reviewCourseId = null, suppressPendingMessage = false, saveRef = null }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isStandalone = searchParams.get('mode') === 'standalone' || (typeof window !== 'undefined' && window.location.pathname.endsWith('/outcomes'));

  const { role, user } = useAuth();
  const {
    programmeId,
    selectedProgramme,
    courses = [],
    availableCourses = [],
    setCourseId = () => {},
    courseId,
    selectedCourse,
    selectedCourseOffering,
    courseOfferingId,
    batchId,
    courseOfferings = [],
    selectCourseOffering = () => {},
    loadAssignedCourseOfferings = () => Promise.resolve([]),
    activePOs = [],
    activePSOs = [],
    activePEOs = [],
    activeCOs = [],
    updateProgrammePOs = () => {},
    updateProgrammePSOs = () => {},
    updateProgrammePEOs = () => {},
    loadCourseOutcomes = () => Promise.resolve([]),
    loadAvailableCoSources = () => Promise.resolve([]),
    importCourseOutcomesFromSource = () => Promise.resolve([]),
    updateCourseCOs = () => {},
    coTargets = {},
    updateCourseCoTargets = () => {},
    courseVerificationStore = {},
    updateCourseVerificationStatus = () => {},
    submitCourseVerification = () => Promise.resolve(null),
    loadProgrammeBatchCourseApprovalStatus = () => Promise.resolve(null),
  } = useAcademic();

  const courseScope = selectedCourseOffering ?? selectedCourse;
  const targetCourseId = reviewCourseId || courseOfferingId || courseScope?.id || courseId || null;
  const safeCoTargets = coTargets ?? EMPTY_TARGETS;
  const workspaceCoStatus = courseVerificationStore[targetCourseId]?.coStatus;
  const directCoStatus = activeCOs[0]?.status ?? 'DRAFT';
  const currentCoVerificationStatus = workspaceCoStatus && workspaceCoStatus !== 'DRAFT'
    ? workspaceCoStatus
    : directCoStatus;
  const isCourseCoordinator = role === 'FACULTY' || role === 'COURSE_COORDINATOR';
  const assignedOfferings = useMemo(
    () => {
      const matched = courseOfferings.filter((offering) => !batchId || String(offering.batchId ?? offering.programmeBatchId) === String(batchId));
      return matched.length > 0 ? matched : courseOfferings;
    },
    [batchId, courseOfferings],
  );

  useEffect(() => {
    // The canonical programme-batch-course API is the source of truth for a
    // Course Coordinator's assigned courses on both workflow and standalone
    // outcome screens.
    if (!isCourseCoordinator || !user?.email || !batchId) return;
    loadAssignedCourseOfferings(user, batchId).then((offerings) => {
      const selectedStillAssigned = (offerings ?? []).some(
        (offering) => String(offering.id) === String(courseOfferingId)
      );
      if (!selectedStillAssigned && offerings?.[0]) selectCourseOffering(offerings[0]);
    }).catch(() => {});
  }, [batchId, courseOfferingId, isCourseCoordinator, loadAssignedCourseOfferings, selectCourseOffering, user]);

  // The workflow loads this data from its Step 1 container. The sidebar's
  // standalone Add COs screen renders this component directly, so it must
  // load the exact same Programme-Batch-Course-scoped outcomes itself.
  useEffect(() => {
    if (targetCourseId) {
      loadCourseOutcomes(targetCourseId).catch(() => {});
    }
  }, [loadCourseOutcomes, targetCourseId]);

  useEffect(() => {
    if (targetCourseId) loadProgrammeBatchCourseApprovalStatus(targetCourseId).catch(() => {});
  }, [loadProgrammeBatchCourseApprovalStatus, targetCourseId]);

  const [localCoTargets, setLocalCoTargets] = useState({});
  const [savedOutcomeSignature, setSavedOutcomeSignature] = useState(null);
  const [isSavingOutcomes, setIsSavingOutcomes] = useState(false);
  const [isSubmittingForReview, setIsSubmittingForReview] = useState(false);
  const [isSubmittedForReview, setIsSubmittedForReview] = useState(false);

  useEffect(() => {
    if (targetCourseId && safeCoTargets[targetCourseId]) {
      setLocalCoTargets(safeCoTargets[targetCourseId]);
    }
  }, [targetCourseId, safeCoTargets]);

  const handleSaveCoTargets = () => {
    if (targetCourseId) {
      updateCourseCoTargets(targetCourseId, localCoTargets);
      alert(`CO Target Levels (1.00 - 3.00 scale) for ${courseScope?.courseCode || courseScope?.code || 'the selected offering'} saved successfully!`);
    }
  };

  const [availableCoSources, setAvailableCoSources] = useState([]);
  const [isImportCoModalOpen, setIsImportCoModalOpen] = useState(false);
  const [selectedSourceOfferingId, setSelectedSourceOfferingId] = useState('');
  const [includeMappings, setIncludeMappings] = useState(true);
  const [importCoLoading, setImportCoLoading] = useState(false);
  const [importCoBanner, setImportCoBanner] = useState(null);

  useEffect(() => {
    if (!targetCourseId) {
      setAvailableCoSources([]);
      return;
    }
    loadAvailableCoSources(targetCourseId)
      .then((sources) => {
        setAvailableCoSources(sources || []);
        if (sources && sources.length > 0) {
          const defaultSrc = sources.find((s) => s.sameProgramme) || sources[0];
          setSelectedSourceOfferingId(defaultSrc.offeringId);
        }
      })
      .catch(() => setAvailableCoSources([]));
  }, [loadAvailableCoSources, targetCourseId]);

  const handleOpenImportCoModal = () => {
    if (!availableCoSources || availableCoSources.length === 0) {
      setImportCoBanner({
        type: 'error',
        message: 'No previous batch offerings with defined Course Outcomes found for this course code.',
      });
      setTimeout(() => setImportCoBanner(null), 5000);
      return;
    }
    setIsImportCoModalOpen(true);
  };

  const handleConfirmImportCo = async () => {
    if (!targetCourseId || !selectedSourceOfferingId) return;
    try {
      setImportCoLoading(true);
      await importCourseOutcomesFromSource(targetCourseId, selectedSourceOfferingId, includeMappings);
      await loadCourseOutcomes(targetCourseId);
      const srcObj = availableCoSources.find((s) => s.offeringId === selectedSourceOfferingId);
      setIsImportCoModalOpen(false);
      setImportCoBanner({
        type: 'success',
        message: `Successfully imported Course Outcomes${includeMappings ? ' and mappings' : ''} from ${srcObj?.batchName || 'previous batch'}!`,
      });
      setTimeout(() => setImportCoBanner(null), 6000);
    } catch (err) {
      console.error('Failed to import course outcomes:', err);
      setImportCoBanner({
        type: 'error',
        message: err?.response?.data?.message || err?.message || 'Failed to import Course Outcomes from previous batch.',
      });
      setTimeout(() => setImportCoBanner(null), 6000);
    } finally {
      setImportCoLoading(false);
    }
  };

  const [entryMode, setEntryMode] = useState('table');

  const [activeOutcomeTab, setActiveOutcomeTab] = useState('cos');

  useEffect(() => {
    if (activeOutcomeTab !== 'cos') {
      setActiveOutcomeTab('cos');
    }
  }, [role, activeOutcomeTab]);

  // Multiple Teachers for Course
  const courseTeachers = courseScope?.faculty || 'Course Coordinator';

  // ── PEOs (Programme Educational Objectives - No Verification Required) ──────
  const [peoList, setPeoList] = useState(() => activePEOs || []);

  useEffect(() => {
    setPeoList(activePEOs || []);
  }, [programmeId, activePEOs]);

  const handleAddPEO = () => {
    const newNum = peoList.length + 1;
    const updated = [...peoList, { code: `PEO${newNum}`, statement: `New Programme Educational Objective ${newNum}...` }];
    setPeoList(updated);
    updateProgrammePEOs(programmeId, updated);
  };

  const handleUpdatePEOStatement = (index, newStatement) => {
    const updated = peoList.map((p, i) => (i === index ? { ...p, statement: newStatement } : p));
    setPeoList(updated);
    updateProgrammePEOs(programmeId, updated);
  };

  const handleDeletePEO = (index) => {
    const updated = peoList.filter((_, i) => i !== index);
    setPeoList(updated);
    updateProgrammePEOs(programmeId, updated);
  };

  // ── POs with Director Verification Status ────────────────────────────────────
  const [poList, setPoList] = useState(() => {
    return activePOs.map((po) => ({
      ...po,
      status: po.status || 'DRAFT',
      submittedBy: po.submittedBy || '',
      submittedAt: po.submittedAt || '',
    }));
  });

  // ── PSOs with Director Verification Status ───────────────────────────────────
  const [psoList, setPsoList] = useState(() => {
    return activePSOs.map((pso) => ({
      ...pso,
      status: pso.status || 'DRAFT',
      submittedBy: pso.submittedBy || '',
      submittedAt: pso.submittedAt || '',
    }));
  });

  // ── Course Outcomes ──────────────────────────────────────────────────────────
  const [coList, setCoList] = useState(() => {
    return activeCOs.map((co) => ({
      ...co,
      status: co.status || (currentCoVerificationStatus === 'APPROVED' ? 'APPROVED' : 'DRAFT'),
      submittedBy: co.submittedBy || user?.name || 'Course Coordinator',
      submittedAt: co.submittedAt || '',
    }));
  });

  useEffect(() => {
    setPoList(
      activePOs.map((po) => ({
        ...po,
        status: po.status || 'DRAFT',
        submittedBy: po.submittedBy || '',
        submittedAt: po.submittedAt || '',
      }))
    );
  }, [programmeId, activePOs]);

  useEffect(() => {
    setPsoList(
      activePSOs.map((pso) => ({
        ...pso,
        status: pso.status || 'DRAFT',
        submittedBy: pso.submittedBy || '',
        submittedAt: pso.submittedAt || '',
      }))
    );
  }, [programmeId, activePSOs]);

  const lastTargetCourseIdRef = useRef(targetCourseId);

  useEffect(() => {
    const courseChanged = lastTargetCourseIdRef.current !== targetCourseId;
    if (courseChanged) {
      lastTargetCourseIdRef.current = targetCourseId;
    } else if (savedOutcomeSignature !== null && outcomeSignature(coList) !== savedOutcomeSignature) {
      // Preserve active un-saved edits while background re-fetch completes for the current course
      return;
    }

    const targetData = courseVerificationStore[targetCourseId] || {};
    const globalStatus = targetData.coStatus || currentCoVerificationStatus || 'DRAFT';
    const courseTargets = safeCoTargets[targetCourseId] || {};

    setCoList(
      activeCOs.map((co) => {
        const computedStatus =
          globalStatus === 'APPROVED' || globalStatus === 'VERIFIED'
            ? 'APPROVED'
            : globalStatus === 'REJECTED' || globalStatus === 'REVISION_REQUESTED'
            ? 'REJECTED'
            : globalStatus === 'SUBMITTED' || globalStatus === 'PENDING_APPROVAL' || globalStatus === 'WAITING_FOR_APPROVAL'
            ? 'SUBMITTED'
            : co.status || 'DRAFT';

        const tVal =
          co.targetLevel !== undefined
            ? co.targetLevel
            : courseTargets[co.code] !== undefined
            ? courseTargets[co.code]
            : co.target !== undefined
            ? co.target
            : 2;

        return {
          ...co,
          targetLevel: tVal,
          target: tVal,
          status: computedStatus,
          submittedBy: co.submittedBy || user?.name || 'Course Coordinator',
          submittedAt: co.submittedAt || '2026-08-04',
        };
      })
    );
    setSavedOutcomeSignature(outcomeSignature(activeCOs));
  }, [targetCourseId, selectedCourse, activeCOs, currentCoVerificationStatus, courseVerificationStore, safeCoTargets]);

  // ── PO Handlers (Programme Coordinator Proposes -> Director Verifies) ─────────
  const handleAddPO = () => {
    const newPoNum = poList.length + 1;
    const newPo = {
      code: `PO${newPoNum}`,
      statement: `New proposed Programme Outcome ${newPoNum} Statement...`,
      status: role === 'DIRECTOR' || role === 'IQAC' ? 'VERIFIED' : 'WAITING_FOR_DIRECTOR_VERIFICATION',
      submittedBy: user?.name || 'Programme Coordinator',
      submittedAt: new Date().toISOString().split('T')[0],
      competencies: [
        { id: `comp-${newPoNum}-1`, order: 1, statement: `Demonstrate competence statement 1 for PO${newPoNum}` },
      ],
    };
    const updated = [...poList, newPo];
    setPoList(updated);
    updateProgrammePOs(programmeId, updated);
  };

  const handleUpdatePOCode = (index, newCode) => {
    const updated = poList.map((p, i) =>
      i === index
        ? { ...p, code: newCode, status: role === 'PROGRAMME_COORDINATOR' ? 'WAITING_FOR_DIRECTOR_VERIFICATION' : p.status }
        : p
    );
    setPoList(updated);
    updateProgrammePOs(programmeId, updated);
  };

  const handleUpdatePOStatement = (index, newStatement) => {
    const updated = poList.map((p, i) =>
      i === index
        ? { ...p, statement: newStatement, status: role === 'PROGRAMME_COORDINATOR' ? 'WAITING_FOR_DIRECTOR_VERIFICATION' : p.status }
        : p
    );
    setPoList(updated);
    updateProgrammePOs(programmeId, updated);
  };

  const handleVerifyPO = (index) => {
    const updated = poList.map((p, i) => (i === index ? { ...p, status: 'VERIFIED' } : p));
    setPoList(updated);
    updateProgrammePOs(programmeId, updated);
    alert(`PO ${poList[index].code} VERIFIED by Director!`);
  };

  const handleRejectPO = (index) => {
    const updated = poList.map((p, i) => (i === index ? { ...p, status: 'REJECTED' } : p));
    setPoList(updated);
    updateProgrammePOs(programmeId, updated);
    alert(`PO ${poList[index].code} rejected and sent back to Coordinator for revision.`);
  };

  const handleDeletePO = (index) => {
    const updated = poList.filter((_, i) => i !== index);
    setPoList(updated);
    updateProgrammePOs(programmeId, updated);
  };

  const handleAddPOCompetency = (poIndex) => {
    const updated = poList.map((p, i) => {
      if (i === poIndex) {
        const comps = p.competencies || [];
        const nextOrder = comps.length + 1;
        const newComp = {
          id: `comp-${p.code}-${nextOrder}`,
          order: nextOrder,
          statement: `Demonstrate competency statement ${nextOrder} for ${p.code}`,
        };
        return {
          ...p,
          competencies: [...comps, newComp],
          status: role === 'PROGRAMME_COORDINATOR' ? 'WAITING_FOR_DIRECTOR_VERIFICATION' : p.status,
        };
      }
      return p;
    });
    setPoList(updated);
    updateProgrammePOs(programmeId, updated);
  };

  const handleUpdatePOCompetencyStatement = (poIndex, compIndex, statement) => {
    const updated = poList.map((p, i) => {
      if (i === poIndex) {
        const comps = [...(p.competencies || [])];
        comps[compIndex] = { ...comps[compIndex], statement };
        return {
          ...p,
          competencies: comps,
          status: role === 'PROGRAMME_COORDINATOR' ? 'WAITING_FOR_DIRECTOR_VERIFICATION' : p.status,
        };
      }
      return p;
    });
    setPoList(updated);
    updateProgrammePOs(programmeId, updated);
  };

  const handleDeletePOCompetency = (poIndex, compIndex) => {
    const updated = poList.map((p, i) => {
      if (i === poIndex) {
        const comps = (p.competencies || []).filter((_, ci) => ci !== compIndex);
        return { ...p, competencies: comps.map((c, idx) => ({ ...c, order: idx + 1 })) };
      }
      return p;
    });
    setPoList(updated);
    updateProgrammePOs(programmeId, updated);
  };

  // ── PSO Handlers (Programme Coordinator Proposes -> Director Verifies) ────────
  const handleAddPSO = () => {
    const newPsoNum = psoList.length + 1;
    const newPso = {
      code: `PSO${newPsoNum}`,
      statement: `New proposed Programme Specific Outcome ${newPsoNum} Statement...`,
      status: role === 'DIRECTOR' || role === 'IQAC' ? 'VERIFIED' : 'WAITING_FOR_DIRECTOR_VERIFICATION',
      submittedBy: user?.name || 'Programme Coordinator',
      submittedAt: new Date().toISOString().split('T')[0],
      competencies: [
        { id: `psocomp-${newPsoNum}-1`, order: 1, statement: `Demonstrate competence statement for PSO${newPsoNum}` },
      ],
    };
    const updated = [...psoList, newPso];
    setPsoList(updated);
    updateProgrammePSOs(programmeId, updated);
  };

  const handleUpdatePSOCode = (index, newCode) => {
    const updated = psoList.map((p, i) =>
      i === index
        ? { ...p, code: newCode, status: role === 'PROGRAMME_COORDINATOR' ? 'WAITING_FOR_DIRECTOR_VERIFICATION' : p.status }
        : p
    );
    setPsoList(updated);
    updateProgrammePSOs(programmeId, updated);
  };

  const handleUpdatePSOStatement = (index, newStatement) => {
    const updated = psoList.map((p, i) =>
      i === index
        ? { ...p, statement: newStatement, status: role === 'PROGRAMME_COORDINATOR' ? 'WAITING_FOR_DIRECTOR_VERIFICATION' : p.status }
        : p
    );
    setPsoList(updated);
    updateProgrammePSOs(programmeId, updated);
  };

  const handleVerifyPSO = (index) => {
    const updated = psoList.map((p, i) => (i === index ? { ...p, status: 'VERIFIED' } : p));
    setPsoList(updated);
    updateProgrammePSOs(programmeId, updated);
    alert(`PSO ${psoList[index].code} VERIFIED by Director!`);
  };

  const handleRejectPSO = (index) => {
    const updated = psoList.map((p, i) => (i === index ? { ...p, status: 'REJECTED' } : p));
    setPsoList(updated);
    updateProgrammePSOs(programmeId, updated);
    alert(`PSO ${psoList[index].code} rejected and sent back to Coordinator for revision.`);
  };

  const handleDeletePSO = (index) => {
    const updated = psoList.filter((_, i) => i !== index);
    setPsoList(updated);
    updateProgrammePSOs(programmeId, updated);
  };

  const handleAddPSOCompetency = (psoIndex) => {
    const updated = psoList.map((p, i) => {
      if (i === psoIndex) {
        const comps = p.competencies || [];
        const nextOrder = comps.length + 1;
        const newComp = {
          id: `psocomp-${p.code}-${nextOrder}`,
          order: nextOrder,
          statement: `Demonstrate PSO competency statement ${nextOrder} for ${p.code}`,
        };
        return {
          ...p,
          competencies: [...comps, newComp],
          status: role === 'PROGRAMME_COORDINATOR' ? 'WAITING_FOR_DIRECTOR_VERIFICATION' : p.status,
        };
      }
      return p;
    });
    setPsoList(updated);
    updateProgrammePSOs(programmeId, updated);
  };

  const handleUpdatePSOCompetencyStatement = (psoIndex, compIndex, statement) => {
    const updated = psoList.map((p, i) => {
      if (i === psoIndex) {
        const comps = [...(p.competencies || [])];
        comps[compIndex] = { ...comps[compIndex], statement };
        return {
          ...p,
          competencies: comps,
          status: role === 'PROGRAMME_COORDINATOR' ? 'WAITING_FOR_DIRECTOR_VERIFICATION' : p.status,
        };
      }
      return p;
    });
    setPsoList(updated);
    updateProgrammePSOs(programmeId, updated);
  };

  const handleDeletePSOCompetency = (psoIndex, compIndex) => {
    const updated = psoList.map((p, i) => {
      if (i === psoIndex) {
        const comps = (p.competencies || []).filter((_, ci) => ci !== compIndex);
        return { ...p, competencies: comps.map((c, idx) => ({ ...c, order: idx + 1 })) };
      }
      return p;
    });
    setPsoList(updated);
    updateProgrammePSOs(programmeId, updated);
  };

  // ── CO Handlers (Faculty Proposes -> Programme Coordinator Approves) ──────────
  const handleAddCO = () => {
    if (coList.length >= 6) {
      alert('A course can have a maximum of 6 Course Outcomes (CO1 to CO6).');
      return;
    }
    const currentCourseCode = (
      courseScope?.courseCode ||
      courseScope?.code ||
      selectedCourseOffering?.courseCode ||
      selectedCourseOffering?.code ||
      selectedCourse?.code ||
      ''
    ).trim();

    let nextIndex = coList.length + 1;
    if (currentCourseCode) {
      const prefix = `${currentCourseCode}.`;
      const indices = coList
        .map((c) => {
          const codeStr = String(c?.code || '').trim();
          if (codeStr.startsWith(prefix)) {
            const num = parseInt(codeStr.slice(prefix.length), 10);
            return isNaN(num) ? null : num;
          }
          return null;
        })
        .filter((n) => n !== null);
      if (indices.length > 0) {
        nextIndex = Math.max(...indices) + 1;
      }
    }

    const defaultCode = currentCourseCode ? `${currentCourseCode}.${nextIndex}` : `CO${nextIndex}`;

    const newCo = {
      code: defaultCode,
      statement: '',
      targetLevel: 2,
      target: 2,
      status: role === 'PROGRAMME_COORDINATOR' || role === 'DIRECTOR' || role === 'IQAC' ? 'APPROVED' : 'DRAFT',
      submittedBy: user?.name || 'Course Coordinator',
      submittedAt: new Date().toISOString().split('T')[0],
    };
    setCoList((current) => [...current, newCo]);
  };

  const handleUpdateCOCode = (index, newCode) => {
    const updated = coList.map((c, i) => (i === index ? { ...c, code: newCode } : c));
    setCoList(updated);
  };

  const handleUpdateCOTarget = (index, val) => {
    const num = parseFloat(val);
    const validVal = isNaN(num) ? val : Math.min(3.0, Math.max(1.0, num));
    const updated = coList.map((c, i) =>
      i === index ? { ...c, targetLevel: validVal, target: validVal } : c
    );
    setCoList(updated);
  };

  const handleUpdateCOStatement = (index, newStatement) => {
    const updated = coList.map((c, i) => (i === index ? { ...c, statement: newStatement } : c));
    setCoList(updated);
  };

  const handleApproveCO = (index) => {
    const updated = coList.map((c, i) => (i === index ? { ...c, status: 'APPROVED', approvedBy: user?.name || 'Programme Coordinator', approvedAt: new Date().toISOString().split('T')[0] } : c));
    setCoList(updated);
    const allApproved = updated.every((c) => c.status === 'APPROVED');
    if (allApproved) {
      updateCourseVerificationStatus(targetCourseId, 'coStatus', 'APPROVED');
    }
    alert(`CO ${coList[index].code} APPROVED by Programme Coordinator!`);
  };

  const handleRejectCO = (index) => {
    const updated = coList.map((c, i) => (i === index ? { ...c, status: 'REJECTED' } : c));
    setCoList(updated);
    updateCourseVerificationStatus(targetCourseId, 'coStatus', 'PENDING_APPROVAL');
    alert(`CO ${coList[index].code} rejected and sent back to Faculty for revision.`);
  };

  const [deletingCOIndex, setDeletingCOIndex] = useState(null);
  const [showCODeleteModal, setShowCODeleteModal] = useState(false);

  const handleOpenDeleteCO = (index) => {
    setDeletingCOIndex(index);
    setShowCODeleteModal(true);
  };

  const handleConfirmDeleteCO = () => {
    if (deletingCOIndex !== null) {
      const updated = coList.filter((_, i) => i !== deletingCOIndex);
      setCoList(updated);
      setShowCODeleteModal(false);
      setDeletingCOIndex(null);
    }
  };

  const handleSaveOutcomes = async ({ silent = false } = {}) => {
    if (!targetCourseId) {
      alert('Select an assigned programme-batch course before saving outcomes.');
      return;
    }
    const payload = coList.map((co) => ({
        ...(co.courseOutcomeId ?? co.id ? { courseOutcomeId: co.courseOutcomeId ?? co.id } : {}),
        code: String(co.code ?? '').trim(),
        statement: String(co.statement ?? '').trim(),
        targetLevel: Number(co.targetLevel ?? co.target ?? 2),
        bloomsLevel: co.bloomsLevel ?? 'UNDERSTAND',
      }));
    if (payload.length > 6) {
      alert('A course can have a maximum of 6 Course Outcomes.');
      return false;
    }
    if (coList.some((co) => !isCompleteCourseOutcome(co))) {
      alert('Enter a code, outcome statement, and target level (1.0–3.0) for every Course Outcome before saving.');
      return false;
    }
    try {
      setIsSavingOutcomes(true);
      await updateCourseCOs(payload, targetCourseId);
      setSavedOutcomeSignature(outcomeSignature(coList));
      if (!silent) alert('Course Outcomes saved successfully.');
      return true;
    } catch (error) {
      console.error('Failed to save Course Outcomes:', error);
      alert(getErrorMessage(error, 'Unable to save Course Outcomes. Please try again.'));
      return false;
    } finally {
      setIsSavingOutcomes(false);
    }
  };

  const handleSubmitForReview = async () => {
    if (isSubmittingForReview || isSavingOutcomes) return;
    if (!targetCourseId) {
      alert('Select an assigned programme-batch course before submitting outcomes.');
      return;
    }
    if (!coList.length) {
      alert('Add at least one Course Outcome before submitting for review.');
      return;
    }
    try {
      setIsSubmittingForReview(true);
      // The approval must always follow a successful save of the exact
      // values currently visible in the form.
      const saved = await handleSaveOutcomes({ silent: true });
      if (!saved) return;
      await submitCourseVerification({
        courseOfferingId: targetCourseId,
        // POST /approvals/submit accepts CO_DEFINITION for the Course Outcomes
        // and Targets review request. The local courseOfferingId is deliberately
        // omitted by ApprovalContext before the request is sent.
        type: 'CO_DEFINITION',
        resourceId: targetCourseId,
        programmeBatchCourseId: targetCourseId,
        title: `CO Submission for ${courseScope?.courseCode || courseScope?.code || 'Course'}`,
      });
      // Fetch latest Course Outcomes and approval workspace from backend to load the correct status
      await Promise.allSettled([
        loadCourseOutcomes(targetCourseId),
        loadProgrammeBatchCourseApprovalStatus(targetCourseId),
      ]);
      setCoList((current) => current.map((co) => ({ ...co, status: 'SUBMITTED' })));
      setIsSubmittedForReview(true);
      alert('Course Outcomes submitted for review.');
    } catch (error) {
      console.error('Failed to submit Course Outcomes for review:', error);
      alert(getErrorMessage(error, 'Unable to submit Course Outcomes for review. Please try again.'));
    } finally {
      setIsSubmittingForReview(false);
    }
  };

  const handleSaveChanges = (entityName) => {
    alert(`Changes to ${entityName} are ready to save.`);
  };

  // Pending Counts
  const pendingPoCount = poList.filter((p) => p.status === 'WAITING_FOR_DIRECTOR_VERIFICATION').length;
  const pendingPsoCount = psoList.filter((p) => p.status === 'WAITING_FOR_DIRECTOR_VERIFICATION').length;
  const pendingCoCount = coList.filter((c) => c.status === 'WAITING_FOR_APPROVAL' || c.status === 'SUBMITTED').length;

  const targetData = courseVerificationStore[targetCourseId] || {};
  const isCoApproved = readOnly || currentCoVerificationStatus === 'APPROVED' || currentCoVerificationStatus === 'VERIFIED' || targetData.coStatus === 'APPROVED' || targetData.coStatus === 'VERIFIED';
  const outcomesDirty = savedOutcomeSignature === null || outcomeSignature(coList) !== savedOutcomeSignature;
  const outcomesComplete = coList.length === 0 || coList.every(isCompleteCourseOutcome);
  const outcomesPendingReview = isSubmittedForReview
    || currentCoVerificationStatus === 'SUBMITTED'
    || currentCoVerificationStatus === 'PENDING'
    || currentCoVerificationStatus === 'PENDING_APPROVAL'
    || targetData.status === 'SUBMITTED_FOR_VERIFICATION'
    || targetData.status === 'PENDING';
  const isCoReviewLocked = isCoApproved || (isCourseCoordinator && outcomesPendingReview);

  useEffect(() => {
    if (saveRef) {
      saveRef.current = async () => {
        if (outcomesDirty && targetCourseId && !isCoReviewLocked && outcomesComplete) {
          return await handleSaveOutcomes({ silent: true });
        }
        return true;
      };
    }
    return () => {
      if (saveRef) saveRef.current = null;
    };
  }, [handleSaveOutcomes, isCoReviewLocked, outcomesComplete, outcomesDirty, saveRef, targetCourseId]);

  return (
    <div className="animated-page">
      {/* ── HEADER BANNER ─────────────────────────────────────────────────── */}
      {!hideHeader && <div className="banner-dark-gradient" style={{ marginBottom: '20px' }}>
          <div className="banner-content-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '20px', color: '#0f172a', fontWeight: '800' }}>
              Add COs
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginLeft: 'auto' }}>
            {isStandalone && isCourseCoordinator && !reviewCourseId && <select
              value={selectedCourseOffering?.id ?? targetCourseId ?? ''}
              onChange={(event) => {
                const offering = assignedOfferings.find((item) => String(item.id) === event.target.value);
                if (offering) selectCourseOffering(offering);
              }}
              disabled={assignedOfferings.length === 0}
              style={{ height: '38px', minWidth: '260px', padding: '0 10px', border: '1px solid var(--border-glass)', borderRadius: '8px', color: 'var(--text-primary)', background: 'var(--surface-input)', fontWeight: '700', fontFamily: 'inherit' }}
            >
              {assignedOfferings.length === 0 ? <option value="">No courses assigned yet</option> : assignedOfferings.map((offering) => <option key={offering.id} value={offering.id}>{offering.courseCode ?? offering.code ?? 'Course'} — {offering.courseName ?? offering.name ?? 'Programme-Batch Course'} · Sem {offering.semester ?? '—'}</option>)}
            </select>}
            {!isCoReviewLocked ? (
              <>
                <button
                  type="button"
                  onClick={handleOpenImportCoModal}
                  disabled={!targetCourseId || availableCoSources.length === 0 || isSavingOutcomes || importCoLoading}
                  title={availableCoSources.length === 0 ? "No previous offerings with Course Outcomes found for this course code" : "Import Course Outcomes from a previous batch offering"}
                  style={{
                    height: '38px',
                    padding: '0 14px',
                    fontSize: '12.5px',
                    fontWeight: '700',
                    background: '#f8fafc',
                    color: availableCoSources.length > 0 ? '#4338ca' : '#94a3b8',
                    border: availableCoSources.length > 0 ? '1px solid #c7d2fe' : '1px solid #e2e8f0',
                    borderRadius: '8px',
                    cursor: availableCoSources.length === 0 || importCoLoading ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontFamily: 'inherit',
                  }}
                >
                  <Download size={14} /> Import from Previous Batch
                  {availableCoSources.length > 0 && (
                    <span style={{ background: '#e0e7ff', color: '#4338ca', fontSize: '10px', padding: '1px 6px', borderRadius: '10px', fontWeight: '800' }}>
                      {availableCoSources.length}
                    </span>
                  )}
                </button>
                <button
                  className="btn btn-primary"
                  onClick={handleSaveOutcomes}
                  disabled={isSavingOutcomes || isSubmittingForReview || !outcomesComplete}
                  title={!outcomesComplete ? 'Complete the code, statement, and target for every CO before saving.' : undefined}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', height: '38px', opacity: (isSavingOutcomes || isSubmittingForReview || !outcomesComplete) ? 0.6 : 1, cursor: (isSavingOutcomes || isSubmittingForReview || !outcomesComplete) ? 'not-allowed' : 'pointer' }}
                >
                  <Save size={15} /> {isSavingOutcomes ? 'Saving…' : outcomesDirty ? 'Save Outcomes' : 'Saved'}
                </button>
                <button
                  className="btn btn-primary"
                  onClick={handleSubmitForReview}
                  disabled={isSubmittingForReview || isSavingOutcomes || !outcomesComplete}
                  title={!outcomesComplete ? 'Complete the code, statement, and target for every CO before submitting.' : undefined}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', height: '38px', background: 'var(--surface-card)', color: 'var(--brand-primary)', border: '1px solid var(--border-glass)', opacity: (isSubmittingForReview || isSavingOutcomes || !outcomesComplete) ? 0.6 : 1, cursor: (isSubmittingForReview || isSavingOutcomes || !outcomesComplete) ? 'not-allowed' : 'pointer' }}
                >
                  <Send size={15} /> {isSubmittingForReview ? 'Submitting…' : outcomesPendingReview ? 'Submitted' : 'Submit for Review'}
                </button>
              </>
            ) : (
              <span style={{ height: '38px', padding: '0 14px', fontSize: '12px', fontWeight: '700', background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Lock size={13} /> {isCoApproved ? 'Outcomes Locked' : 'Submitted — Pending Review'}
              </span>
            )}
          </div>
        </div>
      </div>}

      {/* ── NO COURSES ASSIGNED ALERT BANNER ───────────────────────────────── */}
      {isCourseCoordinator && assignedOfferings.length === 0 && (
        <div style={{
          margin: '0 0 20px 0',
          padding: '16px 20px',
          borderRadius: '12px',
          background: '#fffbeb',
          border: '1px solid #fde68a',
          borderLeft: '5px solid #d97706',
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
          boxShadow: '0 2px 4px rgba(245, 158, 11, 0.08)',
        }}>
          <AlertTriangle size={24} style={{ color: '#d97706', flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: '800', fontSize: '14px', color: '#92400e' }}>
              No courses assigned yet
            </div>
            <div style={{ fontSize: '13px', color: '#b45309', marginTop: '3px', lineHeight: '1.4' }}>
              You currently have no course offerings allocated to you or course allocations are awaiting HOD approval. Once your course coordinator assignments are approved by the HOD, your assigned courses will appear here automatically.
            </div>
          </div>
        </div>
      )}

      {/* Director Pending Verifications Banner */}
      {(role === 'DIRECTOR' || role === 'IQAC') && (pendingPoCount > 0 || pendingPsoCount > 0) && (
        <div
          className="card"
          style={{
            background: '#fefce8',
            border: '1.5px solid #fef08a',
            borderLeft: '5px solid #ca8a04',
            padding: '16px 20px',
            marginBottom: '20px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <ShieldCheck size={24} style={{ color: '#ca8a04' }} />
              <div>
                <strong style={{ fontSize: '14px', color: '#854d0e' }}>
                  {pendingPoCount + pendingPsoCount} Programme Outcome Submissions Waiting for Director Verification
                </strong>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#a16207' }}>
                  Programme Coordinator has proposed new PO/PSO definitions. Review and click Verify below.
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {pendingPoCount > 0 && (
                <button
                  className="btn btn-primary"
                  style={{ fontSize: '12px', padding: '6px 12px' }}
                  onClick={() => setActiveOutcomeTab('pos')}
                >
                  Verify POs ({pendingPoCount})
                </button>
              )}
              {pendingPsoCount > 0 && (
                <button
                  className="btn btn-primary"
                  style={{ fontSize: '12px', padding: '6px 12px' }}
                  onClick={() => setActiveOutcomeTab('psos')}
                >
                  Verify PSOs ({pendingPsoCount})
                </button>
              )}
            </div>
          </div>
        </div>
      )}





      {/* TAB 0: Programme Educational Objectives (PEOs - Statements Only, No Verification Needed) */}
      {activeOutcomeTab === 'peos' && role !== 'FACULTY' && (
        <div>
          {/* STICKY Action Header Bar */}
          <div
            style={{
              position: 'sticky',
              top: '0px',
              zIndex: 30,
              background: 'var(--surface-header)',
              backdropFilter: 'var(--glass-blur)',
              WebkitBackdropFilter: 'var(--glass-webkit-blur)',
              padding: '12px 18px',
              margin: '0 0 16px 0',
              borderRadius: 'var(--radius-xl)',
              boxShadow: 'var(--shadow-card)',
              border: '1px solid var(--border-glass)',
              display: 'flex',
              justify: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', color: '#0f172a' }}>
                PEOs for {selectedProgramme?.name} ({selectedProgramme?.code})
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '11.5px', color: '#64748b' }}>
                Programme Educational Objectives statements (Managed by Programme Coordinator).
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn btn-primary" onClick={() => handleSaveChanges('PEO Statements')}>
                <Save size={14} /> Save Changes
              </button>
            </div>
          </div>

          <div className="card">
            <div style={{ overflowX: 'auto', width: '100%' }}>
              <table className="audit-data-table">
                <thead>
                  <tr>
                    <th style={{ width: '50px', textAlign: 'center' }}>#</th>
                    <th style={{ width: '130px' }}>PEO Code</th>
                    <th>Programme Educational Objective Statement</th>
                    <th style={{ width: '80px', textAlign: 'center' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {peoList.map((peo, index) => (
                    <tr key={index}>
                      <td style={{ textAlign: 'center', fontWeight: '700', color: '#64748b' }}>{index + 1}</td>
                      <td style={{ fontWeight: '800', color: '#4f46e5' }}>{peo.code}</td>
                      <td>
                        <input
                          type="text"
                          className="form-control"
                          value={peo.statement}
                          onChange={(e) => handleUpdatePEOStatement(index, e.target.value)}
                        />
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button className="btn btn-danger" style={{ padding: '4px 6px' }} onClick={() => handleDeletePEO(index)}>
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <RowButtons
                onAdd={handleAddPEO}
                onDel={() => handleDeletePEO(peoList.length - 1)}
                canDel={peoList.length > 1}
                addLabel="+ Add PEO Row"
                deleteLabel="- Delete Last PEO Row"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: Programme Outcomes (Programme Coordinator Adds -> Director Verifies) */}
      {activeOutcomeTab === 'pos' && role !== 'FACULTY' && (
        <div>
          {/* STICKY Action Header Bar */}
          <div
            style={{
              position: 'sticky',
              top: '0px',
              zIndex: 30,
              background: 'var(--surface-header)',
              backdropFilter: 'var(--glass-blur)',
              WebkitBackdropFilter: 'var(--glass-webkit-blur)',
              padding: '12px 18px',
              margin: '0 0 16px 0',
              borderRadius: 'var(--radius-xl)',
              boxShadow: 'var(--shadow-card)',
              border: '1px solid var(--border-glass)',
              display: 'flex',
              justify: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', color: '#0f172a' }}>
                POs & Competencies for {selectedProgramme?.name} ({selectedProgramme?.code})
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '11.5px', color: '#64748b' }}>
                Programme Coordinators can add/edit POs. Submissions require Director verification.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn btn-success" onClick={handleAddPO}>
                <Plus size={15} /> + Propose New PO
              </button>
              <button className="btn btn-primary" onClick={() => handleSaveChanges('PO & Competencies')}>
                <Save size={14} /> Save Changes
              </button>
            </div>
          </div>

          {poList.map((po, index) => {
            const isVerified = po.status === 'VERIFIED';
            const isPendingVerification = po.status === 'WAITING_FOR_DIRECTOR_VERIFICATION';
            const comps = po.competencies || [];

            return (
              <div key={index} className="card" style={{ padding: '18px', borderLeft: isVerified ? '4px solid #10b981' : '4px solid #f59e0b', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '14px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '280px' }}>
                    <input
                      type="text"
                      className="form-control"
                      style={{ width: '90px', fontWeight: '800', textAlign: 'center', color: isVerified ? '#10b981' : '#d97706' }}
                      value={po.code}
                      onChange={(e) => handleUpdatePOCode(index, e.target.value)}
                    />
                    <input
                      type="text"
                      className="form-control"
                      style={{ flex: 1, minWidth: '200px', fontWeight: '600' }}
                      value={po.statement}
                      onChange={(e) => handleUpdatePOStatement(index, e.target.value)}
                    />
                  </div>

                  {/* Director Verification Status & Action Controls */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {isVerified ? (
                      <span className="badge badge-success" style={{ gap: '4px' }}>
                        <CheckCircle2 size={13} /> Verified by Director
                      </span>
                    ) : isPendingVerification ? (
                      <span className="badge badge-pending" style={{ gap: '4px', background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }}>
                        <Clock size={13} /> Waiting for Director Verification
                      </span>
                    ) : (
                      <span className="badge" style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5', gap: '4px' }}>
                        <XCircle size={13} /> Needs Director Revision
                      </span>
                    )}

                    {(role === 'DIRECTOR' || role === 'IQAC') && !isVerified && (
                      <button
                        className="btn btn-success"
                        style={{ padding: '5px 10px', fontSize: '11.5px' }}
                        onClick={() => handleVerifyPO(index)}
                      >
                        <ShieldCheck size={14} /> Verify PO
                      </button>
                    )}

                    {(role === 'DIRECTOR' || role === 'IQAC') && isPendingVerification && (
                      <button
                        className="btn btn-danger"
                        style={{ padding: '5px 10px', fontSize: '11.5px' }}
                        onClick={() => handleRejectPO(index)}
                      >
                        <XCircle size={14} /> Reject
                      </button>
                    )}

                    <button
                      className="btn btn-secondary"
                      style={{ fontSize: '11px', padding: '6px 10px' }}
                      onClick={() => handleAddPOCompetency(index)}
                    >
                      <Plus size={13} /> Add Competency
                    </button>
                    <button
                      className="btn btn-danger"
                      style={{ padding: '6px 8px' }}
                      onClick={() => handleDeletePO(index)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div style={{ marginLeft: '12px', borderLeft: '2px solid #e2e8f0', paddingLeft: '14px', overflowX: 'auto', width: '100%' }}>
                  <h4 style={{ margin: '0 0 8px', fontSize: '11.5px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    PO Competencies ({comps.length})
                  </h4>

                  <table className="audit-data-table">
                    <thead>
                      <tr>
                        <th style={{ width: '60px', textAlign: 'center' }}>Order</th>
                        <th>Competency Statement</th>
                        <th style={{ width: '70px', textAlign: 'center' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comps.map((comp, compIdx) => (
                        <tr key={comp.id || compIdx}>
                          <td style={{ textAlign: 'center', fontWeight: '700', color: '#64748b' }}>
                            {compIdx + 1}
                          </td>
                          <td>
                            <input
                              type="text"
                              className="form-control"
                              style={{ width: '100%', padding: '5px 8px', fontSize: '12px' }}
                              value={comp.statement}
                              onChange={(e) => handleUpdatePOCompetencyStatement(index, compIdx, e.target.value)}
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              className="btn btn-danger"
                              style={{ padding: '4px 6px' }}
                              onClick={() => handleDeletePOCompetency(index, compIdx)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <RowButtons
                    onAdd={() => handleAddPOCompetency(index)}
                    onDel={() => handleDeletePOCompetency(index, comps.length - 1)}
                    canDel={comps.length > 1}
                    addLabel="+ Add Competency Row"
                    deleteLabel="- Delete Last Competency Row"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: Programme Specific Outcomes (Programme Coordinator Adds -> Director Verifies) */}
      {activeOutcomeTab === 'psos' && role !== 'FACULTY' && (
        <div>
          {/* STICKY Action Header Bar */}
          <div
            style={{
              position: 'sticky',
              top: '0px',
              zIndex: 30,
              background: 'var(--surface-header)',
              backdropFilter: 'var(--glass-blur)',
              WebkitBackdropFilter: 'var(--glass-webkit-blur)',
              padding: '12px 18px',
              margin: '0 0 16px 0',
              borderRadius: 'var(--radius-xl)',
              boxShadow: 'var(--shadow-card)',
              border: '1px solid var(--border-glass)',
              display: 'flex',
              justify: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', color: '#0f172a' }}>
                PSOs & Competencies for {selectedProgramme?.name} ({selectedProgramme?.code})
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '11.5px', color: '#64748b' }}>
                Programme Coordinators can add/edit PSOs. Submissions require Director verification.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn btn-success" onClick={handleAddPSO}>
                <Plus size={15} /> + Propose New PSO
              </button>
              <button className="btn btn-primary" onClick={() => handleSaveChanges('PSO & Competencies')}>
                <Save size={14} /> Save Changes
              </button>
            </div>
          </div>

          {psoList.map((pso, index) => {
            const isVerified = pso.status === 'VERIFIED';
            const isPendingVerification = pso.status === 'WAITING_FOR_DIRECTOR_VERIFICATION';
            const comps = pso.competencies || [];

            return (
              <div key={index} className="card" style={{ padding: '18px', borderLeft: isVerified ? '4px solid #10b981' : '4px solid #f59e0b', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '14px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '280px' }}>
                    <input
                      type="text"
                      className="form-control"
                      style={{ width: '90px', fontWeight: '800', textAlign: 'center', color: isVerified ? '#10b981' : '#d97706' }}
                      value={pso.code}
                      onChange={(e) => handleUpdatePSOCode(index, e.target.value)}
                    />
                    <input
                      type="text"
                      className="form-control"
                      style={{ flex: 1, minWidth: '200px', fontWeight: '600' }}
                      value={pso.statement}
                      onChange={(e) => handleUpdatePSOStatement(index, e.target.value)}
                    />
                  </div>

                  {/* Director Verification Status & Action Controls */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {isVerified ? (
                      <span className="badge badge-success" style={{ gap: '4px' }}>
                        <CheckCircle2 size={13} /> Verified by Director
                      </span>
                    ) : isPendingVerification ? (
                      <span className="badge badge-pending" style={{ gap: '4px', background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }}>
                        <Clock size={13} /> Waiting for Director Verification
                      </span>
                    ) : (
                      <span className="badge" style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5', gap: '4px' }}>
                        <XCircle size={13} /> Needs Director Revision
                      </span>
                    )}

                    {(role === 'DIRECTOR' || role === 'IQAC') && !isVerified && (
                      <button
                        className="btn btn-success"
                        style={{ padding: '5px 10px', fontSize: '11.5px' }}
                        onClick={() => handleVerifyPSO(index)}
                      >
                        <ShieldCheck size={14} /> Verify PSO
                      </button>
                    )}

                    {(role === 'DIRECTOR' || role === 'IQAC') && isPendingVerification && (
                      <button
                        className="btn btn-danger"
                        style={{ padding: '5px 10px', fontSize: '11.5px' }}
                        onClick={() => handleRejectPSO(index)}
                      >
                        <XCircle size={14} /> Reject
                      </button>
                    )}

                    <button
                      className="btn btn-secondary"
                      style={{ fontSize: '11px', padding: '6px 10px' }}
                      onClick={() => handleAddPSOCompetency(index)}
                    >
                      <Plus size={13} /> Add Competency
                    </button>
                    <button
                      className="btn btn-danger"
                      style={{ padding: '6px 8px' }}
                      onClick={() => handleDeletePSO(index)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div style={{ marginLeft: '12px', borderLeft: '2px solid #e2e8f0', paddingLeft: '14px', overflowX: 'auto', width: '100%' }}>
                  <h4 style={{ margin: '0 0 8px', fontSize: '11.5px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    PSO Competencies ({comps.length})
                  </h4>

                  <table className="audit-data-table">
                    <thead>
                      <tr>
                        <th style={{ width: '60px', textAlign: 'center' }}>Order</th>
                        <th>Competency Statement</th>
                        <th style={{ width: '70px', textAlign: 'center' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comps.map((comp, compIdx) => (
                        <tr key={comp.id || compIdx}>
                          <td style={{ textAlign: 'center', fontWeight: '700', color: '#64748b' }}>
                            {compIdx + 1}
                          </td>
                          <td>
                            <input
                              type="text"
                              className="form-control"
                              style={{ width: '100%', padding: '5px 8px', fontSize: '12px' }}
                              value={comp.statement}
                              onChange={(e) => handleUpdatePSOCompetencyStatement(index, compIdx, e.target.value)}
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              className="btn btn-danger"
                              style={{ padding: '4px 6px' }}
                              onClick={() => handleDeletePSOCompetency(index, compIdx)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <RowButtons
                    onAdd={() => handleAddPSOCompetency(index)}
                    onDel={() => handleDeletePSOCompetency(index, comps.length - 1)}
                    canDel={comps.length > 1}
                    addLabel="+ Add Competency Row"
                    deleteLabel="- Delete Last Competency Row"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: Course Outcomes (Faculty Submission & Programme Coordinator Approval) */}
      {activeOutcomeTab === 'cos' && (
        <div>

          {/* Programme Coordinator Status & Rejection Remarks Banner */}
          {(() => {
            const targetData = courseVerificationStore[targetCourseId] || {};
            const status = currentCoVerificationStatus || 'DRAFT';
            const remarks = targetData.coRemarks || activeCOs[0]?.revisionReason || '';
            const verifier = targetData.coReviewer || activeCOs[0]?.reviewedBy || targetData.verifiedBy || 'Programme Coordinator';

            const isApproved = status === 'APPROVED' || status === 'VERIFIED';
            const isRejected = status === 'REJECTED' || status === 'REVISION_REQUESTED';

            if (isApproved) {
              return (
                <div style={{ background: '#f0fdf4', border: '1.5px solid #a7f3d0', padding: '14px 18px', marginBottom: '18px', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <CheckCircle2 size={20} style={{ color: '#10b981', flexShrink: 0 }} />
                  <div>
                    <strong style={{ fontSize: '13.5px', color: '#15803d', fontWeight: '800' }}>
                      ✓ ALL COURSE OUTCOMES VERIFIED &amp; APPROVED BY PROGRAMME COORDINATOR
                    </strong>
                    <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#166534' }}>
                      Course outcome statements for {selectedCourse?.code} — {selectedCourse?.name} have been verified and approved by <strong>{verifier}</strong>.
                    </p>
                  </div>
                </div>
              );
            }

            if (isRejected) {
              return (
                <RequestRevisionCard
                  title="Course Outcomes Revision Requested"
                  requestedBy={verifier}
                  remarks={remarks || 'Please review and update Course Outcome statements as per coordinator notes.'}
                  actionText="Modify the statements below and click 'Save COs' to re-submit for Programme Coordinator approval."
                />
              );
            }

            if (!suppressPendingMessage && (isSubmittedForReview || ['PENDING', 'SUBMITTED', 'PENDING_APPROVAL', 'SUBMITTED_FOR_VERIFICATION'].includes(status))) {
              return <div style={{ background: '#fffbeb', border: '1.5px solid #fde68a', padding: '14px 18px', marginBottom: '18px', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '12px' }}><Clock size={20} style={{ color: '#d97706', flexShrink: 0 }} /><div><strong style={{ fontSize: '13.5px', color: '#92400e', fontWeight: '800' }}>Submitted — Pending Programme Coordinator Review</strong><p style={{ margin: '2px 0 0', fontSize: '12px', color: '#b45309' }}>Course Outcomes and Targets are awaiting review by the Programme Coordinator.</p></div></div>;
            }

            return null;
          })()}

          {/* Import Notification Banner */}
          {importCoBanner && (
            <div style={{
              padding: '12px 16px',
              marginBottom: '16px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '13px',
              fontWeight: '600',
              background: importCoBanner.type === 'error' ? '#fef2f2' : '#f0fdf4',
              color: importCoBanner.type === 'error' ? '#991b1b' : '#166534',
              border: `1px solid ${importCoBanner.type === 'error' ? '#fecaca' : '#bbf7d0'}`,
            }}>
              {importCoBanner.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
              <span>{importCoBanner.message}</span>
            </div>
          )}

          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '14px', marginBottom: '14px', borderBottom: '1px solid #f1f5f9', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', color: '#0f172a', fontWeight: '800' }}>
                  Course Outcomes (COs)
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
                  {courseScope?.courseCode || courseScope?.code || 'Course'} &nbsp;·&nbsp; {courseScope?.courseName || courseScope?.name || 'Programme-Batch Course'}
                </p>
              </div>
              {!isCoReviewLocked && (
                <button
                  type="button"
                  onClick={handleOpenImportCoModal}
                  disabled={!targetCourseId || availableCoSources.length === 0 || isSavingOutcomes || importCoLoading}
                  title={availableCoSources.length === 0 ? "No previous offerings with Course Outcomes found for this course code" : "Import Course Outcomes from a previous batch offering"}
                  style={{
                    height: '34px',
                    padding: '0 12px',
                    fontSize: '12px',
                    fontWeight: '700',
                    background: '#f8fafc',
                    color: availableCoSources.length > 0 ? '#4338ca' : '#94a3b8',
                    border: availableCoSources.length > 0 ? '1px solid #c7d2fe' : '1px solid #e2e8f0',
                    borderRadius: '8px',
                    cursor: availableCoSources.length === 0 || importCoLoading ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontFamily: 'inherit',
                  }}
                >
                  <Download size={13} /> Import from Previous Batch
                  {availableCoSources.length > 0 && (
                    <span style={{ background: '#e0e7ff', color: '#4338ca', fontSize: '10px', padding: '1px 6px', borderRadius: '10px', fontWeight: '800' }}>
                      {availableCoSources.length}
                    </span>
                  )}
                </button>
              )}
            </div>

            <div style={{ overflowX: 'auto', width: '100%' }}>
              <table className="audit-data-table">
                <thead>
                  <tr>
                    <th style={{ width: '50px', textAlign: 'center' }}>#</th>
                    <th style={{ width: '90px', minWidth: '90px', maxWidth: '100px', textAlign: 'center' }}>CO Code</th>
                    <th style={{ width: '100%' }}>Course Outcome Statement</th>
                    <th style={{ width: '110px', textAlign: 'center' }}>Target</th>
                    {!readOnly && <th style={{ width: '150px', textAlign: 'center' }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {coList.length === 0 ? (
                    <tr>
                      <td colSpan={readOnly ? 4 : 5} style={{ textAlign: 'center', padding: '32px 16px', color: '#64748b' }}>
                        <p style={{ margin: '0 0 10px 0', fontSize: '13px' }}>
                          No Course Outcomes defined for this course yet.
                        </p>
                        {!isCoReviewLocked && (
                          <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ fontSize: '12px', padding: '6px 14px' }}
                              onClick={handleAddCO}
                            >
                              <Plus size={14} /> Add First Course Outcome
                            </button>
                            {availableCoSources.length > 0 && (
                              <button
                                type="button"
                                onClick={handleOpenImportCoModal}
                                style={{
                                  height: '32px',
                                  padding: '0 14px',
                                  fontSize: '12px',
                                  fontWeight: '700',
                                  background: '#e0e7ff',
                                  color: '#4338ca',
                                  border: '1px solid #c7d2fe',
                                  borderRadius: '8px',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                }}
                              >
                                <Download size={13} /> Import from Previous Batch ({availableCoSources.length})
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : (
                    coList.map((co, index) => {
                      const targetData = courseVerificationStore[targetCourseId] || {};
                      const globalStatus = targetData.coStatus || currentCoVerificationStatus || 'DRAFT';

                      const isApproved = co.status === 'APPROVED' || co.status === 'VERIFIED' || globalStatus === 'APPROVED' || globalStatus === 'VERIFIED';
                      const isRejected = co.status === 'REJECTED' || co.status === 'REVISION_REQUESTED' || globalStatus === 'REJECTED' || globalStatus === 'REVISION_REQUESTED';
                      const isSubmitted = ['PENDING', 'SUBMITTED', 'PENDING_APPROVAL', 'WAITING_FOR_APPROVAL', 'SUBMITTED_FOR_VERIFICATION'].includes(co.status)
                        || ['PENDING', 'SUBMITTED', 'PENDING_APPROVAL', 'WAITING_FOR_APPROVAL', 'SUBMITTED_FOR_VERIFICATION'].includes(globalStatus);
                      const isDraft = !isApproved && !isRejected && !isSubmitted;
                      const isLockedForEditing = readOnly || isApproved || isSubmitted || outcomesPendingReview;

                      const targetVal = co.targetLevel !== undefined && co.targetLevel !== '' ? co.targetLevel : (co.target !== undefined && co.target !== '' ? co.target : 2);

                      return (
                        <tr key={index}>
                          <td style={{ textAlign: 'center', fontWeight: '700', color: '#64748b' }}>{index + 1}</td>
                          <td style={{ width: '110px', minWidth: '100px', maxWidth: '125px' }}>
                            <input
                              type="text"
                              className="form-control"
                              disabled={isLockedForEditing}
                              style={{
                                fontWeight: '800',
                                textAlign: 'center',
                                width: '100%',
                                minWidth: '85px',
                                color: isApproved ? '#10b981' : '#d97706',
                                background: isLockedForEditing ? 'var(--surface-input)' : 'var(--surface-card)',
                                cursor: isLockedForEditing ? 'not-allowed' : 'text',
                              }}
                              value={co.code}
                              onChange={(e) => handleUpdateCOCode(index, e.target.value)}
                            />
                          </td>
                          <td style={{ width: '100%' }}>
                            <input
                              type="text"
                              className="form-control"
                              disabled={isLockedForEditing}
                              value={co.statement}
                              onChange={(e) => handleUpdateCOStatement(index, e.target.value)}
                              style={{
                                fontSize: '13px',
                                width: '100%',
                                minWidth: '500px',
                                boxSizing: 'border-box',
                                padding: '8px 12px',
                                background: isLockedForEditing ? 'var(--surface-input)' : 'var(--surface-card)',
                                cursor: isLockedForEditing ? 'not-allowed' : 'text',
                                color: isLockedForEditing ? '#334155' : '#0f172a',
                              }}
                            />
                          </td>
                          <td style={{ textAlign: 'center', width: '110px' }}>
                            <input
                              type="number"
                              step="0.1"
                              min="1.0"
                              max="3.0"
                              disabled={isLockedForEditing}
                              className="form-control"
                              style={{
                                width: '70px',
                                textAlign: 'center',
                                fontWeight: '800',
                                fontSize: '13px',
                                color: '#0f172a',
                                padding: '6px 8px',
                                margin: '0 auto',
                                background: isLockedForEditing ? 'var(--surface-input)' : 'var(--surface-card)',
                                cursor: isLockedForEditing ? 'not-allowed' : 'text',
                              }}
                              value={targetVal}
                              onChange={(e) => handleUpdateCOTarget(index, e.target.value)}
                              title="Target attainment benchmark (1.0 to 3.0 scale)"
                            />
                          </td>
                          {!readOnly && <td style={{ textAlign: 'center' }}>
                            {isApproved ? (
                              <span style={{ fontSize: '11.5px', color: '#16a34a', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                <CheckCircle2 size={12} /> Locked
                              </span>
                            ) : (
                              <div style={{ display: 'flex', gap: '4px', justifyContent: 'center', alignItems: 'center' }}>
                                {(role === 'PROGRAMME_COORDINATOR' || role === 'DIRECTOR' || role === 'IQAC') && (
                                  <>
                                    {!isApproved && (
                                      <button
                                        className="btn btn-success"
                                        style={{ padding: '4px 8px', fontSize: '11px' }}
                                        onClick={() => handleApproveCO(index)}
                                        title="Approve CO"
                                      >
                                        <CheckCircle2 size={13} /> Approve
                                      </button>
                                    )}
                                    {isSubmitted && (
                                      <button
                                        className="btn btn-danger"
                                        style={{ padding: '4px 8px', fontSize: '11px' }}
                                        onClick={() => handleRejectCO(index)}
                                        title="Reject CO"
                                      >
                                        <XCircle size={13} /> Reject
                                      </button>
                                    )}
                                  </>
                                )}
                                {!isSubmitted && !outcomesPendingReview && <button
                                  type="button"
                                  style={{ width: '28px', height: '28px', borderRadius: '6px', border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', cursor: 'pointer', display: 'grid', placeItems: 'center' }}
                                  onClick={() => handleOpenDeleteCO(index)}
                                  title="Delete Course Outcome"
                                >
                                  <Trash2 size={13} />
                                </button>}
                              </div>
                            )}
                          </td>}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              {!isCoReviewLocked && coList.length < 6 && (
                <RowButtons
                  onAdd={handleAddCO}
                  canDel={false}
                  addLabel="+ Add CO Row"
                />
              )}
              {!isCoReviewLocked && coList.length >= 6 && (
                <p style={{ margin: '10px 0 0', color: '#64748b', fontSize: '12px', fontWeight: '600' }}>
                  Maximum limit of 6 Course Outcomes (CO1–CO6) reached for this course.
                </p>
              )}
              {!isCoReviewLocked && coList.length > 0 && !outcomesComplete && (
                <p style={{ margin: '10px 0 0', color: '#b45309', fontSize: '12px', fontWeight: '700' }}>
                  Complete the code, course outcome statement, and target (1.0–3.0) for every row to save or submit.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Save, Previous & Save & Next Footer (Hidden in Standalone Nav Mode) */}
      {!isStandalone && !hideFooter && (
        <SectionSaveFooter
          label="Outcome Management"
          prevPath="/dashboard"
          nextPath="/co-mapping"
          nextLabel="Save COs & Proceed to Step 2: CO–PO/PSO Mapping →"
          onSave={handleSaveOutcomes}
          saving={isSavingOutcomes}
          saved={!outcomesDirty}
          locked={isCoReviewLocked}
        />
      )}
      {/* ── IMPORT CO MODAL ─────────────────────────────────────────────────── */}
      {isImportCoModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(3px)',
          display: 'grid',
          placeItems: 'center',
          zIndex: 1050,
          padding: '16px',
        }}>
          <div style={{
            background: 'var(--surface-card)',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '540px',
            boxShadow: 'var(--shadow-xl)',
            overflow: 'hidden',
            border: '1px solid var(--border-glass)',
            backdropFilter: 'var(--glass-blur)',
            WebkitBackdropFilter: 'var(--glass-webkit-blur)',
          }}>
            <div style={{
              padding: '18px 24px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--surface-header)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: '#e0e7ff', color: '#4338ca', display: 'grid', placeItems: 'center' }}>
                  <Download size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: 'var(--text-primary)' }}>
                    Import Course Outcomes
                  </h3>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>
                    Copy outcomes from a previous batch offering of this course
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsImportCoModalOpen(false)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#94a3b8', padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '24px' }}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#475569', marginBottom: '6px' }}>
                  Target Course Offering
                </label>
                <div style={{ height: '38px', padding: '0 12px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#f8fafc', color: '#0f172a', fontWeight: '700', fontSize: '13px', display: 'flex', alignItems: 'center' }}>
                  {courseScope?.courseCode || courseScope?.code || 'Course'} — {courseScope?.courseName || courseScope?.name || 'Offering'}
                </div>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#475569', marginBottom: '6px' }}>
                  Select Previous Offering to Import From
                </label>
                <div style={{ position: 'relative' }}>
                  <select
                    value={selectedSourceOfferingId}
                    onChange={(e) => setSelectedSourceOfferingId(e.target.value)}
                    style={{
                      height: '38px',
                      width: '100%',
                      padding: '0 30px 0 12px',
                      border: '1px solid var(--border-glass)',
                      borderRadius: '8px',
                      background: 'var(--surface-input)',
                      color: 'var(--text-primary)',
                      fontWeight: '600',
                      fontSize: '13px',
                      cursor: 'pointer',
                      appearance: 'none',
                    }}
                  >
                    {availableCoSources.map((s) => (
                      <option key={s.offeringId} value={s.offeringId}>
                        {s.batchName || s.batchId} · Sem {s.semester ?? '—'} ({s.coCount} Course Outcomes) {s.sameProgramme ? '★ Same Programme' : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
                </div>
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: '600', color: '#1e293b' }}>
                  <input
                    type="checkbox"
                    checked={includeMappings}
                    onChange={(e) => setIncludeMappings(e.target.checked)}
                    style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: '#4f46e5' }}
                  />
                  <span>Also import CO–PO and CO–PSO mapping matrix</span>
                </label>
                <p style={{ margin: '4px 0 0 24px', fontSize: '11.5px', color: '#64748b' }}>
                  Copies corresponding correlation levels (1, 2, 3) mapped to identical outcome codes.
                </p>
              </div>

              <div style={{ padding: '12px 14px', borderRadius: '8px', background: '#fffbeb', border: '1px solid #fef3c7', color: '#92400e', fontSize: '12px', lineHeight: '1.5', display: 'flex', gap: '8px' }}>
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px', color: '#d97706' }} />
                <div>
                  <strong>Notice:</strong> This action will copy all Course Outcome statements, target attainment levels, and Bloom&apos;s taxonomies with status <strong>DRAFT</strong>. Any existing unsaved drafts will be replaced.
                </div>
              </div>
            </div>

            <div style={{ padding: '16px 24px', background: '#f8fafc', borderTop: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setIsImportCoModalOpen(false)}
                disabled={importCoLoading}
                style={{ height: '38px', padding: '0 16px', fontSize: '13px', fontWeight: '700', background: 'var(--surface-card)', color: 'var(--text-secondary)', border: '1px solid var(--border-glass)', borderRadius: '8px', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmImportCo}
                disabled={importCoLoading || !selectedSourceOfferingId}
                style={{ height: '38px', padding: '0 18px', fontSize: '13px', fontWeight: '800', background: '#4f46e5', color: '#ffffff', border: 'none', borderRadius: '8px', cursor: importCoLoading ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Download size={14} />
                {importCoLoading ? 'Importing…' : 'Confirm Import'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal for Course Outcomes */}
      <DeleteConfirmModal
        isOpen={showCODeleteModal && deletingCOIndex !== null}
        title="Delete Course Outcome?"
        itemName={deletingCOIndex !== null ? `${coList[deletingCOIndex]?.code}: ${coList[deletingCOIndex]?.statement?.slice(0, 50)}...` : ''}
        description="This action cannot be undone. All mapping and attainment calculations linked to this Course Outcome will be permanently removed."
        confirmText="Delete CO"
        onConfirm={handleConfirmDeleteCO}
        onClose={() => setShowCODeleteModal(false)}
      />
    </div>
  );
}
