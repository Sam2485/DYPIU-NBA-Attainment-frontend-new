import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Layers,
  Calendar,
  Printer,
  ChevronDown,
  AlertCircle,
  ShieldCheck,
  FileCheck2,
  CheckCircle2,
  Building2,
  X,
  Award,
  Upload,
} from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import { useAuth } from '../../context/AuthContext';
import CourseATR from '../atr/CourseATR';
import ProgrammeATR from '../atr/ProgrammeATR';
import COAttainmentEngine from '../coAttainment/COAttainmentEngine';
import { reportsApi } from '../../api/reports';
import { attainmentApi } from '../../api/attainment';
import { academicApi } from '../../api/academic';
import { approvalsApi } from '../../api/approvals';
import { downloadReportBlob, openReportPdf } from '../../utils/reportDownload';
import { GlassCard, Button, Badge } from '../../components/ui';

const unwrapReportData = (response) => response?.data?.data ?? response?.data ?? response;
const normalizeReportSchool = (school) => ({
  ...school,
  id: school?.id ?? school?.schoolId ?? '',
  schoolId: school?.schoolId ?? school?.id ?? '',
});
const normalizeReportProgramme = (programme) => ({
  ...programme,
  // Depending on the report-filter endpoint, the primary key may be named
  // `id` or `masterProgrammeId`. The hierarchy needs one canonical ID.
  id: programme?.id ?? programme?.masterProgrammeId ?? null,
  masterProgrammeId: programme?.masterProgrammeId ?? programme?.id ?? null,
  code: programme?.code ?? programme?.degreeAwarded ?? '—',
});
const normalizeReportBatch = (batch) => ({
  ...batch,
  // Report-filter endpoints can return either `id` or
  // `programmeBatchId`. The selected value must always be the latter's
  // programme-batch identifier before we request its course offerings.
  id: batch?.id ?? batch?.programmeBatchId ?? null,
  programmeBatchId: batch?.programmeBatchId ?? batch?.id ?? null,
});
const normalizeOutcomeCode = (code) => String(code ?? '').trim().toUpperCase().replace(/\s+/g, '');
const normalizeOutcomeValues = (values) => Object.fromEntries(
  Object.entries(values || {}).map(([code, value]) => [normalizeOutcomeCode(code), value]).filter(([code]) => Boolean(code))
);
const codeOrder = (left, right) => String(left).localeCompare(String(right), undefined, { numeric: true });
const valueOrDash = (value) => value === null || value === undefined || value === '' ? '—' : Number.isFinite(Number(value)) ? Number(value).toFixed(2) : value;
const responseValue = (response, outcomeCode) => {
  const sources = [response?.poRatings, response?.psoRatings, response?.outcomeResponses, response?.poPsoResponses, response?.responses, response?.ratings, response?.poValues, response?.psoValues];
  for (const source of sources) {
    if (source?.[outcomeCode] !== undefined) return source[outcomeCode];
    const matchingKey = Object.keys(source || {}).find(
      (key) => normalizeOutcomeCode(key) === normalizeOutcomeCode(outcomeCode)
    );
    if (matchingKey !== undefined) return source[matchingKey];
  }
  return '—';
};
const scoreMap = (scores, codeKey) => Object.fromEntries(
  (Array.isArray(scores)
    ? scores.map((item) => [normalizeOutcomeCode(item?.[codeKey]), item?.indirectAttainment ?? item?.averageAttainment ?? item?.score])
    : Object.entries(scores || {}).map(([code, value]) => [normalizeOutcomeCode(code), value])
  ).filter(([code]) => Boolean(code))
);

const programmeReportCache = new Map();
const REPORT_CACHE_TTL = 60000;

export default function ReportsHub() {
  const { user, role } = useAuth();
  const {
    programmeId = null,
    setProgrammeId = () => {},
    masterProgrammes = [],
    courseId = null,
    setCourseId = () => {},
    selectedProgramme = null,
    selectedCourse = null,
    activePOs = [],
    activePSOs = [],
    activeCOs = [],
    availableCourses = [],
    courses = [],
    batches = [],
    batchId,
    academicYear = '',
    courseOfferings = [],
    selectedCourseOffering,
    courseOfferingId,
    loadAssignedCourseOfferings = () => Promise.resolve([]),
    loadCourseOfferings = () => Promise.resolve([]),
    selectCourseOffering = () => {},
  } = useAcademic();

  // Role Checks
  const isCourseCoordinator = role === 'FACULTY' || role === 'COURSE_COORDINATOR';
  const isProgrammeCoordinator = role === 'PROGRAMME_COORDINATOR' || role === 'SCHOOL_PROGRAMME_COORDINATOR';
  const isHod = role === 'HOD';
  const isIqac = role === 'IQAC' || role === 'ADMIN' || role === 'SUPER_ADMIN';
  const isDirector = (role === 'DIRECTOR' || role === 'SCHOOL_DIRECTOR') && !isIqac;
  const isHodOrDirector = isHod || isDirector || isIqac;
  const reportSelectionStorageKey = (selection) =>
    `nba_reports_selected_${selection}:${role}:${user?.email ?? user?.id ?? 'current-user'}`;
  const readReportSelection = (selection) => (
    typeof window === 'undefined' ? '' : sessionStorage.getItem(reportSelectionStorageKey(selection)) ?? ''
  );
  const [schools, setSchools] = useState([]);
  const [selectedSchoolId, setSelectedSchoolId] = useState(
    () => readReportSelection('school')
  );
  const [loadingSchools, setLoadingSchools] = useState(false);
  const [iqacProgrammes, setIqacProgrammes] = useState([]);
  const [iqacBatches, setIqacBatches] = useState([]);
  const [hodProgrammes, setHodProgrammes] = useState([]);
  const [hodBatches, setHodBatches] = useState([]);
  const [coordinatorBatches, setCoordinatorBatches] = useState([]);
  const [directorProgrammes, setDirectorProgrammes] = useState([]);
  const [directorBatches, setDirectorBatches] = useState([]);
  const hodProgrammeScopeRef = useRef(null);
  const directorProgrammeScopeRef = useRef(null);
  const loadedReportOfferingsBatchRef = useRef('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(reportSelectionStorageKey('school'), selectedSchoolId || '');
    }
  }, [selectedSchoolId, role, user?.email, user?.id]);

  useEffect(() => {
    if (programmeId || typeof window === 'undefined') return;
    const persistedProgrammeId = sessionStorage.getItem(reportSelectionStorageKey('master_programme'));
    if (persistedProgrammeId) setProgrammeId(persistedProgrammeId);
  }, [programmeId, role, setProgrammeId, user?.email, user?.id]);
  const assignedOfferings = useMemo(
    () => courseOfferings.filter((offering) => String(offering.batchId ?? offering.programmeBatchId) === String(batchId)),
    [batchId, courseOfferings],
  );

  useEffect(() => {
    if (!isCourseCoordinator || !batchId) return;
    let isCurrent = true;
    // The coordinator-scoped programme-batch-courses endpoint returns only
    // courses assigned to the signed-in Course Coordinator. The offering ID
    // (`id`) is kept as the report scope for every course-level request.
    loadAssignedCourseOfferings(user, batchId).then((offerings) => {
      if (!isCurrent) return;
      const selectedStillAssigned = (offerings ?? []).some(
        (offering) => String(offering.id) === String(courseOfferingId)
      );
      if (!selectedStillAssigned && offerings?.[0]) selectCourseOffering(offerings[0]);
    }).catch(() => {});
    return () => { isCurrent = false; };
  }, [batchId, courseOfferingId, isCourseCoordinator, loadAssignedCourseOfferings, selectCourseOffering, user]);

  // Role-based Programmes List
  const roleProgrammes = (() => {
    if (isIqac) {
      return iqacProgrammes;
    }
    if (isDirector) {
      // Director sees every programme in their school through the explicit
      // report-filter hierarchy, rather than data left over from another view.
      return directorProgrammes;
    }
    if (isHod) return hodProgrammes;
    if (isProgrammeCoordinator) {
      // The backend scopes this list to the signed-in coordinator. Keeping
      // that response intact avoids hiding a valid assigned programme due to
      // display-name matching or a legacy hard-coded fallback.
      return masterProgrammes;
    }
    // Course Coordinator does not select a programme in Reports; their
    // backend-scoped programme-batch-course offering is the report scope.
    return masterProgrammes;
  })();

  // Current Programme
  const currentProgId = roleProgrammes.some((p) => String(p.id) === String(programmeId))
    ? programmeId
    : roleProgrammes[0]?.id || '';

  const currentProgramme =
    roleProgrammes.find((p) => String(p.id) === String(currentProgId)) ||
    masterProgrammes.find((p) => String(p.id) === String(currentProgId)) ||
    roleProgrammes[0] ||
    selectedProgramme ||
    { id: '', code: '—', name: 'No master programme selected' };

  // All courses under currently selected programme
  const programmeCourses = courses.filter(
    (c) => !c.programmeId || c.programmeId === currentProgramme.id
  );

  // Available courses for the dropdown:
  // For Course Coordinator: faculty assigned courses under current programme
  // For PC / HOD / Director: all courses under selected programme
  const roleCourses = isCourseCoordinator
    ? (availableCourses.length > 0 ? availableCourses : programmeCourses)
    : (programmeCourses.length > 0 ? programmeCourses : courses.filter((c) => c.programmeId === currentProgramme.id));

  const allProgrammeCourses = roleCourses.length > 0 ? roleCourses : courses;

  const selectedProgrammeBatchCourse = selectedCourseOffering ? {
    ...selectedCourseOffering,
    code: selectedCourseOffering.courseCode ?? selectedCourseOffering.code,
    name: selectedCourseOffering.courseName ?? selectedCourseOffering.name,
  } : null;
  const currentCourseObj =
    (isCourseCoordinator ? selectedProgrammeBatchCourse : null) ||
    allProgrammeCourses.find((c) => c.id === courseId) ||
    allProgrammeCourses[0] ||
    { code: '—', name: 'No course selected', id: '' };

  // ── 1. MAIN TAB STATE: 'attainment-reports' | 'atr-reports' ────────────────
  const [activeMainTab, setActiveMainTab] = useState(() => (
    readReportSelection('main_tab') === 'atr-reports' ? 'atr-reports' : 'attainment-reports'
  ));

  // ── 2. ATTAINMENT VIEW MODE: 'course-attainment' | 'programme-attainment' ────
  // Course Coordinator sees only 'course-attainment'
  const [attainmentViewMode, setAttainmentViewMode] = useState(() => (
    readReportSelection('attainment_view') === 'programme-attainment' ? 'programme-attainment' : 'course-attainment'
  ));

  // ── 3. ATR SUB-TAB: 'course-atr' | 'programme-atr' ──────────────────────────
  const [atrSubTab, setAtrSubTab] = useState(() => (
    readReportSelection('atr_sub_tab') === 'programme-atr' ? 'programme-atr' : 'course-atr'
  ));

  // ── 4. FILTERS STATE ────────────────────────────────────────────────────────
  const [selectedBatchId, setSelectedBatchId] = useState(
    () => readReportSelection('programme_batch')
  );
  const [selectedReportCourseOfferingId, setSelectedReportCourseOfferingId] = useState(
    () => readReportSelection('programme_batch_course')
  );
  const [batchReportType, setBatchReportType] = useState(() => {
    const savedType = readReportSelection('programme_report_type');
    return ['average-mapping', 'average-attainment-direct', 'average-attainment-indirect', 'overall-attainment'].includes(savedType)
      ? savedType
      : 'average-mapping';
  });
  const [programmeBatchReports, setProgrammeBatchReports] = useState({ mapping: null, direct: null, indirect: null, overall: null });
  const [indirectAssessments, setIndirectAssessments] = useState([]);
  const [consolidatedIndirectAttainment, setConsolidatedIndirectAttainment] = useState(null);
  const [programmeBatchReportsLoading, setProgrammeBatchReportsLoading] = useState(false);
  const [programmeBatchReportErrors, setProgrammeBatchReportErrors] = useState({ mapping: '', direct: '', indirect: '', overall: '' });
  const [officialReportAction, setOfficialReportAction] = useState('');
  const [officialReportError, setOfficialReportError] = useState('');
  const isProgrammeReportOpen = activeMainTab === 'attainment-reports'
    && !isCourseCoordinator
    && attainmentViewMode === 'programme-attainment';

  // Dynamic Lists
  const poList = (activePOs || []).map((p) => p?.code || p).filter(Boolean);
  const psoList = (activePSOs || []).map((p) => p?.code || p).filter(Boolean);
  const coList = activeCOs || [];

  // Batches
  const batchList = isHod
    ? hodBatches
    : isProgrammeCoordinator
    ? coordinatorBatches
    : isDirector
    ? directorBatches
    : isIqac
    ? iqacBatches
    : (batches || []);
  const selectedSchool = schools.find((s) => String(s.id) === String(selectedSchoolId)) || null;
  const effectiveBatchId = isCourseCoordinator ? batchId : selectedBatchId;
  const currentBatchObj = batchList.find((b) => b.id === effectiveBatchId) || null;
  const batchAcademicYear = currentBatchObj?.academicYear
    ?? (currentBatchObj?.startYear && currentBatchObj?.endYear
      ? `${currentBatchObj.startYear}-${currentBatchObj.endYear}`
      : null);
  // A persisted batch can belong to a previously selected programme or a
  // different user scope. Do not query programme reports until the current
  // role's batch API has confirmed that this ID is valid.
  const hasResolvedReportBatch = isCourseCoordinator || batchList.some(
    (batch) => String(batch.id) === String(effectiveBatchId)
  );
  const currentBatchName = currentBatchObj?.name || 'No programme batch selected';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const key = reportSelectionStorageKey('master_programme');
    // Persist only an explicit selection. A temporary first-option fallback
    // while programme data is loading must never overwrite a saved choice.
    if (programmeId) sessionStorage.setItem(key, programmeId);
  }, [programmeId, role, user?.email, user?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const key = reportSelectionStorageKey('programme_batch');
    if (selectedBatchId) sessionStorage.setItem(key, selectedBatchId);
    else sessionStorage.removeItem(key);
  }, [role, selectedBatchId, user?.email, user?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const key = reportSelectionStorageKey('programme_batch_course');
    if (selectedReportCourseOfferingId) sessionStorage.setItem(key, selectedReportCourseOfferingId);
    else sessionStorage.removeItem(key);
  }, [role, selectedReportCourseOfferingId, user?.email, user?.id]);

  useEffect(() => {
    if (typeof window !== 'undefined') sessionStorage.setItem(reportSelectionStorageKey('main_tab'), activeMainTab);
  }, [activeMainTab, role, user?.email, user?.id]);

  useEffect(() => {
    if (typeof window !== 'undefined') sessionStorage.setItem(reportSelectionStorageKey('attainment_view'), attainmentViewMode);
  }, [attainmentViewMode, role, user?.email, user?.id]);

  useEffect(() => {
    if (typeof window !== 'undefined') sessionStorage.setItem(reportSelectionStorageKey('atr_sub_tab'), atrSubTab);
  }, [atrSubTab, role, user?.email, user?.id]);

  useEffect(() => {
    if (typeof window !== 'undefined') sessionStorage.setItem(reportSelectionStorageKey('programme_report_type'), batchReportType);
  }, [batchReportType, role, user?.email, user?.id]);

  // HOD Reports follows the backend's explicit selection hierarchy rather
  // than relying on programme/batch lists populated by another screen.
  useEffect(() => {
    if (!isHod) return;
    const scope = user?.departmentId ?? '__authenticated-hod__';
    if (hodProgrammeScopeRef.current === scope) return;
    let cancelled = false;
    reportsApi.getMasterProgrammesByDepartment(user?.departmentId)
      .then((response) => {
        if (cancelled) return;
        const programmes = unwrapReportData(response) ?? [];
        const list = Array.isArray(programmes) ? programmes.map(normalizeReportProgramme) : [];
        // Mark the scope as loaded only after a live request succeeds. This
        // lets React's development effect replay replace a cancelled request.
        hodProgrammeScopeRef.current = scope;
        setHodProgrammes(list);
        const selectedStillAvailable = list.some((programme) => String(programme.id) === String(programmeId));
        if (!selectedStillAvailable) setProgrammeId(list[0]?.id ?? null);
      })
      .catch(() => {
        if (!cancelled) {
          hodProgrammeScopeRef.current = null;
          setHodProgrammes([]);
        }
      });
    return () => { cancelled = true; };
  }, [isHod, setProgrammeId, user?.departmentId]);

  // Director Reports uses the school-scoped hierarchy: Programme → Batch →
  // Course. The course offerings themselves are loaded below by batch ID.
  useEffect(() => {
    if (!isDirector) return;
    const scope = user?.schoolId ?? '__authenticated-director__';
    if (directorProgrammeScopeRef.current === scope) return;
    let cancelled = false;
    reportsApi.getMasterProgrammesBySchool(user?.schoolId)
      .then((response) => {
        if (cancelled) return;
        const programmes = unwrapReportData(response) ?? [];
        const list = Array.isArray(programmes) ? programmes.map(normalizeReportProgramme) : [];
        // Do not lock the scope before this request completes; an effect
        // cleanup can cancel the first development-mode invocation.
        directorProgrammeScopeRef.current = scope;
        setDirectorProgrammes(list);
        const selectedStillAvailable = list.some((programme) => String(programme.id) === String(programmeId));
        if (!selectedStillAvailable) setProgrammeId(list[0]?.id ?? null);
      })
      .catch(() => {
        if (!cancelled) {
          directorProgrammeScopeRef.current = null;
          setDirectorProgrammes([]);
        }
      });
    return () => { cancelled = true; };
  }, [isDirector, setProgrammeId, user?.schoolId]);

  // IQAC Reports: Oversees the entire university.
  // Loads Schools → Programmes for selected School → Batches → Courses.
  const programmeIdRef = useRef(programmeId);
  programmeIdRef.current = programmeId;

  useEffect(() => {
    if (!isIqac) return;
    let cancelled = false;
    setLoadingSchools(true);
    academicApi.getSchools()
      .then((response) => {
        if (cancelled) return;
        const data = unwrapReportData(response) ?? [];
        const list = (Array.isArray(data) ? data : []).map(normalizeReportSchool);
        setSchools(list);
        if (list.length > 0) {
          setSelectedSchoolId((prev) => {
            if (prev && list.some((s) => String(s.id) === String(prev))) return prev;
            return list[0]?.id ?? '';
          });
        }
      })
      .catch((err) => {
        console.error('Failed to load schools for IQAC report:', err);
      })
      .finally(() => {
        if (!cancelled) setLoadingSchools(false);
      });
    return () => { cancelled = true; };
  }, [isIqac]);

  useEffect(() => {
    if (!isIqac) return;
    let cancelled = false;
    const filter = selectedSchoolId ? { schoolId: selectedSchoolId } : {};
    academicApi.getProgrammes(filter)
      .then((response) => {
        if (cancelled) return;
        const programmes = unwrapReportData(response) ?? [];
        const list = Array.isArray(programmes) ? programmes.map(normalizeReportProgramme) : [];
        setIqacProgrammes(list);
        const currentSelectedId = programmeIdRef.current;
        const selectedStillAvailable = list.some((p) => String(p.id) === String(currentSelectedId));
        if (!selectedStillAvailable) {
          setProgrammeId(list[0]?.id ?? null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed to load programmes for IQAC report:', err);
          setIqacProgrammes([]);
        }
      });
    return () => { cancelled = true; };
  }, [isIqac, selectedSchoolId, setProgrammeId]);

  useEffect(() => {
    if (!isHod || !currentProgId) {
      if (isHod) setHodBatches([]);
      return;
    }
    let cancelled = false;
    reportsApi.getProgrammeBatchesByMasterProgramme(currentProgId)
      .then((response) => {
        if (cancelled) return;
        const programmeBatches = unwrapReportData(response) ?? [];
        const list = Array.isArray(programmeBatches) ? programmeBatches.map(normalizeReportBatch) : [];
        setHodBatches(list);
        const nextBatchId = list.some((batch) => String(batch.id) === String(selectedBatchId))
          ? selectedBatchId
          : (list[0]?.id ?? '');
        setSelectedBatchId(nextBatchId);
      })
      .catch(() => {
        if (!cancelled) setHodBatches([]);
      });
    return () => { cancelled = true; };
  }, [currentProgId, isHod]);

  useEffect(() => {
    if (!isDirector || !currentProgId) {
      if (isDirector) setDirectorBatches([]);
      return;
    }
    let cancelled = false;
    reportsApi.getProgrammeBatchesByMasterProgramme(currentProgId)
      .then((response) => {
        if (cancelled) return;
        const programmeBatches = unwrapReportData(response) ?? [];
        const list = Array.isArray(programmeBatches) ? programmeBatches.map(normalizeReportBatch) : [];
        setDirectorBatches(list);
        const nextBatchId = list.some((batch) => String(batch.id) === String(selectedBatchId))
          ? selectedBatchId
          : (list[0]?.id ?? '');
        setSelectedBatchId(nextBatchId);
      })
      .catch(() => {
        if (!cancelled) setDirectorBatches([]);
      });
    return () => { cancelled = true; };
  }, [currentProgId, isDirector]);

  useEffect(() => {
    if (!isIqac || !currentProgId) {
      if (isIqac) setIqacBatches([]);
      return;
    }
    let cancelled = false;
    reportsApi.getProgrammeBatchesByMasterProgramme(currentProgId)
      .then((response) => {
        if (cancelled) return;
        const programmeBatches = unwrapReportData(response) ?? [];
        const list = Array.isArray(programmeBatches) ? programmeBatches.map(normalizeReportBatch) : [];
        setIqacBatches(list);
        const nextBatchId = list.some((batch) => String(batch.id) === String(selectedBatchId))
          ? selectedBatchId
          : (list[0]?.id ?? '');
        setSelectedBatchId(nextBatchId);
      })
      .catch(() => {
        if (!cancelled) setIqacBatches([]);
      });
    return () => { cancelled = true; };
  }, [currentProgId, isIqac]);

  useEffect(() => {
    if (!isProgrammeCoordinator || !currentProgId) {
      if (isProgrammeCoordinator) setCoordinatorBatches([]);
      return;
    }
    let cancelled = false;
    // The coordinator token scopes this endpoint to only the programme
    // batches assigned to the signed-in Programme Coordinator.
    reportsApi.getProgrammeBatchesByMasterProgramme(currentProgId)
      .then((response) => {
        if (cancelled) return;
        const programmeBatches = unwrapReportData(response) ?? [];
        const list = Array.isArray(programmeBatches) ? programmeBatches.map(normalizeReportBatch) : [];
        setCoordinatorBatches(list);
        const nextBatchId = list.some((batch) => String(batch.id) === String(selectedBatchId))
          ? selectedBatchId
          : (list[0]?.id ?? '');
        setSelectedBatchId(nextBatchId);
      })
      .catch(() => {
        if (!cancelled) setCoordinatorBatches([]);
      });
    return () => { cancelled = true; };
  }, [currentProgId, isProgrammeCoordinator]);

  const reportCourseOfferings = useMemo(
    () => courseOfferings.filter((offering) =>
      // The API is requested with the selected programme-batch ID, and the
      // backend enforces the user's scope. Do not discard valid offerings
      // merely because this response does not include a masterProgrammeId.
      String(offering.batchId ?? offering.programmeBatchId) === String(effectiveBatchId)
    ),
    [courseOfferings, effectiveBatchId],
  );

  useEffect(() => {
    if (isCourseCoordinator || !effectiveBatchId || !hasResolvedReportBatch) return;
    const requestedBatchId = String(effectiveBatchId);
    if (loadedReportOfferingsBatchRef.current === requestedBatchId) return;
    loadedReportOfferingsBatchRef.current = requestedBatchId;
    loadCourseOfferings(effectiveBatchId).catch(() => {
      if (loadedReportOfferingsBatchRef.current === requestedBatchId) {
        loadedReportOfferingsBatchRef.current = '';
      }
    });
  }, [effectiveBatchId, hasResolvedReportBatch, isCourseCoordinator, loadCourseOfferings]);

  useEffect(() => {
    if (isCourseCoordinator || !reportCourseOfferings.length) return;
    const matchingOffering = reportCourseOfferings.find((offering) =>
      String(offering.id) === String(selectedReportCourseOfferingId)
    ) ?? reportCourseOfferings.find((offering) => String(offering.id) === String(courseId)) ?? reportCourseOfferings[0];
    if (matchingOffering && String(matchingOffering.id) !== String(selectedCourseOffering?.id)) {
      selectCourseOffering(matchingOffering);
    }
  }, [courseId, isCourseCoordinator, reportCourseOfferings, selectCourseOffering, selectedCourseOffering?.id, selectedReportCourseOfferingId]);

  useEffect(() => {
    if (isCourseCoordinator || !selectedCourseOffering?.id) return;
    const offeringBatchId = selectedCourseOffering.batchId ?? selectedCourseOffering.programmeBatchId;
    if (String(offeringBatchId) === String(effectiveBatchId)) {
      setSelectedReportCourseOfferingId(selectedCourseOffering.id);
    }
  }, [effectiveBatchId, isCourseCoordinator, selectedCourseOffering?.batchId, selectedCourseOffering?.id, selectedCourseOffering?.programmeBatchId]);

  useEffect(() => {
    if (!isProgrammeReportOpen || !currentProgId || !effectiveBatchId || !hasResolvedReportBatch) {
      setProgrammeBatchReports({ mapping: null, direct: null, indirect: null, overall: null });
      setIndirectAssessments([]);
      setConsolidatedIndirectAttainment(null);
      setProgrammeBatchReportErrors({ mapping: '', direct: '', indirect: '', overall: '' });
      setProgrammeBatchReportsLoading(false);
      return;
    }

    let cancelled = false;
    const cacheKey = `${effectiveBatchId}:${batchReportType}`;
    const cached = programmeReportCache.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp < REPORT_CACHE_TTL)) {
      setProgrammeBatchReports(cached.reports);
      setProgrammeBatchReportErrors(cached.errors);
      setIndirectAssessments(cached.indirectAssessments);
      setConsolidatedIndirectAttainment(cached.consolidatedIndirectAttainment);
      setProgrammeBatchReportsLoading(false);
      return;
    }

    setProgrammeBatchReportsLoading(true);
    setProgrammeBatchReports({ mapping: null, direct: null, indirect: null, overall: null });
    setIndirectAssessments([]);
    setConsolidatedIndirectAttainment(null);
    setProgrammeBatchReportErrors({ mapping: '', direct: '', indirect: '', overall: '' });

    const reportRequests = batchReportType === 'overall-attainment'
      ? [
          ['mapping', reportsApi.getAverageMapping],
          ['direct', reportsApi.getAverageDirectAttainment],
          ['indirect', reportsApi.getAverageIndirectAttainment],
          ['overall', reportsApi.getOverallAttainment],
        ]
      : batchReportType === 'average-attainment-direct'
      ? [['direct', reportsApi.getAverageDirectAttainment]]
      : batchReportType === 'average-attainment-indirect'
      ? [['indirect', reportsApi.getAverageIndirectAttainment]]
      : [['mapping', reportsApi.getAverageMapping]];

    const fetchAdditionalIndirect = batchReportType === 'average-attainment-indirect' || batchReportType === 'overall-attainment';

    const mainPromise = Promise.allSettled(reportRequests.map(([, request]) => request(effectiveBatchId)));
    const indirectPromise = fetchAdditionalIndirect
      ? Promise.allSettled([
          attainmentApi.getIndirectAssessments(effectiveBatchId),
          attainmentApi.getConsolidatedIndirectAttainment(effectiveBatchId),
        ])
      : Promise.resolve([]);

    Promise.all([mainPromise, indirectPromise])
      .then(([results, extraIndirectResults]) => {
        if (!cancelled) {
          const resultData = (result) => result.status === 'fulfilled' ? unwrapReportData(result.value) : null;
          const resultError = (result, fallback) => {
            if (result.status === 'fulfilled') {
              const data = unwrapReportData(result.value);
              // Some backend validation failures return HTTP 200 with
              // success:false. Treat those responses as real report errors.
              return data?.success === false ? (data.message || fallback) : '';
            }
            return result.reason?.response?.data?.message
              || result.reason?.customMessage
              || result.reason?.message
              || fallback;
          };
          const nextReports = { mapping: null, direct: null, indirect: null, overall: null };
          const nextErrors = { mapping: '', direct: '', indirect: '', overall: '' };
          reportRequests.forEach(([type], index) => {
            const result = results[index];
            nextReports[type] = resultData(result);
            nextErrors[type] = resultError(result, `Unable to load the ${type === 'mapping' ? 'average mapping' : type === 'direct' ? 'average direct attainment' : type === 'indirect' ? 'average indirect attainment' : 'overall attainment'} report.`);
          });
          setProgrammeBatchReports(nextReports);
          setProgrammeBatchReportErrors(nextErrors);

          let finalIndirectAssessments = [];
          let finalConsolidatedIndirectAttainment = null;
          if (fetchAdditionalIndirect && Array.isArray(extraIndirectResults) && extraIndirectResults.length === 2) {
            const [assessmentsRes, consolidatedRes] = extraIndirectResults;
            if (assessmentsRes.status === 'fulfilled') {
              const data = unwrapReportData(assessmentsRes.value);
              finalIndirectAssessments = Array.isArray(data) ? data : [];
              setIndirectAssessments(finalIndirectAssessments);
            }
            if (consolidatedRes.status === 'fulfilled') {
              const data = unwrapReportData(consolidatedRes.value);
              finalConsolidatedIndirectAttainment = data;
              setConsolidatedIndirectAttainment(data);
            }
          }

          programmeReportCache.set(cacheKey, {
            reports: nextReports,
            errors: nextErrors,
            indirectAssessments: finalIndirectAssessments,
            consolidatedIndirectAttainment: finalConsolidatedIndirectAttainment,
            timestamp: Date.now(),
          });
        }
      })
      .finally(() => {
        if (!cancelled) setProgrammeBatchReportsLoading(false);
      });

    return () => { cancelled = true; };
  }, [batchReportType, currentProgId, effectiveBatchId, hasResolvedReportBatch, isProgrammeReportOpen]);

  const buildProgrammeTable = (report, type) => {
    const courses = (Array.isArray(report?.courses) ? report.courses : []).map((course) => ({
      ...course,
      poValues: normalizeOutcomeValues(course?.poValues),
      psoValues: normalizeOutcomeValues(course?.psoValues),
    }));
    const poSummary = Array.isArray(report?.[type === 'mapping' ? 'poMappings' : 'poDirectAttainment'])
      ? report[type === 'mapping' ? 'poMappings' : 'poDirectAttainment']
      : [];
    const psoSummary = Array.isArray(report?.[type === 'mapping' ? 'psoMappings' : 'psoDirectAttainment'])
      ? report[type === 'mapping' ? 'psoMappings' : 'psoDirectAttainment']
      : [];
    const poCodes = [...new Set([...poSummary.map((item) => normalizeOutcomeCode(item.poCode)), ...courses.flatMap((course) => Object.keys(course.poValues || {}))].filter(Boolean))].sort(codeOrder);
    const psoCodes = [...new Set([...psoSummary.map((item) => normalizeOutcomeCode(item.psoCode)), ...courses.flatMap((course) => Object.keys(course.psoValues || {}))].filter(Boolean))].sort(codeOrder);
    const summaryValues = {
      ...(type === 'mapping' ? report?.averageMappingStrength : report?.averageDirectAttainment),
      ...Object.fromEntries([...poSummary, ...psoSummary].map((item) => [
        normalizeOutcomeCode(item.poCode || item.psoCode),
        item.overallAverage ?? item.programmeAverageMapping ?? item.programmeDirectAttainment,
      ])),
    };
    const groups = new Map();

    courses.forEach((course) => {
      const semester = course.semester ?? course.semesterNumber ?? course.sem ?? 'Unassigned';
      if (!groups.has(semester)) groups.set(semester, []);
      groups.get(semester).push(course);
    });

    const semesterValue = (semester) => {
      const number = Number(String(semester).match(/\d+/)?.[0]);
      return Number.isFinite(number) ? number : Number.MAX_SAFE_INTEGER;
    };

    return {
      poCodes,
      psoCodes,
      summaryValues,
      groups: [...groups.entries()]
        .sort(([left], [right]) => semesterValue(left) - semesterValue(right) || codeOrder(left, right))
        .map(([semester, rows]) => ({
          semester,
          label: /^\d+$/.test(String(semester)) ? `Sem ${semester}` : String(semester),
          courses: [...rows].sort((left, right) => codeOrder(left.courseCode, right.courseCode)),
        })),
    };
  };

  const mappingTable = useMemo(() => buildProgrammeTable(programmeBatchReports.mapping, 'mapping'), [programmeBatchReports.mapping]);
  const directTable = useMemo(() => buildProgrammeTable(programmeBatchReports.direct, 'direct'), [programmeBatchReports.direct]);
  const indirectStudents = useMemo(() => {
    const rows = programmeBatchReports.indirect?.studentResponses ?? [];
    return Array.isArray(rows) ? rows : [];
  }, [programmeBatchReports.indirect]);
  // The programme indirect-attainment report has one source of truth for its
  // displayed values: `averageIndirectAttainment`. `poIndirectAttainment` and
  // `psoIndirectAttainment` are reserved for a later statistics view. Split
  // the one map by code so PO values cannot be rendered again as PSOs (and
  // vice versa).
  const indirectAverageScores = useMemo(
    () => scoreMap(programmeBatchReports.indirect?.averageIndirectAttainment),
    [programmeBatchReports.indirect]
  );
  const exitSurveyScores = useMemo(() => {
    const fromConsolidated = consolidatedIndirectAttainment?.programmeEndSurveyScores;
    if (fromConsolidated && typeof fromConsolidated === 'object' && Object.keys(fromConsolidated).length > 0) {
      return normalizeOutcomeValues(fromConsolidated);
    }
    return normalizeOutcomeValues(indirectAverageScores);
  }, [consolidatedIndirectAttainment?.programmeEndSurveyScores, indirectAverageScores]);
  const consolidatedScores = useMemo(() => {
    const fromConsolidated = consolidatedIndirectAttainment?.consolidatedIndirectAttainment;
    if (fromConsolidated && typeof fromConsolidated === 'object' && Object.keys(fromConsolidated).length > 0) {
      return normalizeOutcomeValues(fromConsolidated);
    }
    return normalizeOutcomeValues(indirectAverageScores);
  }, [consolidatedIndirectAttainment?.consolidatedIndirectAttainment, indirectAverageScores]);
  const hasSurveyData = useMemo(() => {
    return Object.keys(exitSurveyScores).length > 0 || indirectStudents.length > 0;
  }, [exitSurveyScores, indirectStudents]);
  const indirectPoScores = useMemo(
    () => Object.fromEntries(Object.entries(consolidatedScores).filter(([code]) => /^PO\d+$/i.test(code))),
    [consolidatedScores]
  );
  const indirectPsoScores = useMemo(
    () => Object.fromEntries(Object.entries(consolidatedScores).filter(([code]) => /^PSO\d+$/i.test(code))),
    [consolidatedScores]
  );
  const indirectPoCodes = useMemo(() => [...new Set([
    ...Object.keys(exitSurveyScores).filter((k) => /^PO\d+$/i.test(k)),
    ...Object.keys(consolidatedScores).filter((k) => /^PO\d+$/i.test(k)),
    ...indirectAssessments.flatMap((a) => Object.keys(a.scores || {}).map(normalizeOutcomeCode).filter((k) => /^PO\d+$/i.test(k))),
    ...(activePOs || []).map((p) => normalizeOutcomeCode(p?.code || p)).filter((k) => /^PO\d+$/i.test(k)),
  ])].filter(Boolean).sort(codeOrder), [activePOs, consolidatedScores, exitSurveyScores, indirectAssessments]);
  const indirectPsoCodes = useMemo(() => [...new Set([
    ...Object.keys(exitSurveyScores).filter((k) => /^PSO\d+$/i.test(k)),
    ...Object.keys(consolidatedScores).filter((k) => /^PSO\d+$/i.test(k)),
    ...indirectAssessments.flatMap((a) => Object.keys(a.scores || {}).map(normalizeOutcomeCode).filter((k) => /^PSO\d+$/i.test(k))),
    ...(activePSOs || []).map((p) => normalizeOutcomeCode(p?.code || p)).filter((k) => /^PSO\d+$/i.test(k)),
  ])].filter(Boolean).sort(codeOrder), [activePSOs, consolidatedScores, exitSurveyScores, indirectAssessments]);
  const overallPoCodes = useMemo(() => {
    const fromBackend = Object.keys(normalizeOutcomeValues(programmeBatchReports.overall?.finalAttainments)).filter((k) => /^PO\d+$/i.test(k));
    return [...new Set([...mappingTable.poCodes, ...directTable.poCodes, ...indirectPoCodes, ...fromBackend])].sort(codeOrder);
  }, [directTable.poCodes, indirectPoCodes, mappingTable.poCodes, programmeBatchReports.overall]);
  const overallPsoCodes = useMemo(() => {
    const fromBackend = Object.keys(normalizeOutcomeValues(programmeBatchReports.overall?.finalAttainments)).filter((k) => /^PSO\d+$/i.test(k));
    return [...new Set([...mappingTable.psoCodes, ...directTable.psoCodes, ...indirectPsoCodes, ...fromBackend])].sort(codeOrder);
  }, [directTable.psoCodes, indirectPsoCodes, mappingTable.psoCodes, programmeBatchReports.overall]);
  const backendOverallMapping = useMemo(() => normalizeOutcomeValues(programmeBatchReports.overall?.averageMappingStrength), [programmeBatchReports.overall]);
  const backendOverallDirect = useMemo(() => normalizeOutcomeValues(programmeBatchReports.overall?.averageDirectAttainment), [programmeBatchReports.overall]);
  const backendOverallIndirect = useMemo(() => normalizeOutcomeValues(programmeBatchReports.overall?.averageIndirectAttainment), [programmeBatchReports.overall]);
  const backendOverallFinal = useMemo(() => normalizeOutcomeValues(programmeBatchReports.overall?.finalAttainments), [programmeBatchReports.overall]);
  const positiveAverage = (values) => {
    const nums = values.map((v) => Number(v)).filter((n) => Number.isFinite(n) && n > 0);
    if (nums.length === 0) return null;
    return (nums.reduce((sum, n) => sum + n, 0) / nums.length).toFixed(2);
  };
  const overallIndirectScalar = useMemo(() => {
    const fromList = positiveAverage([...indirectPoCodes.map((c) => consolidatedScores[c]), ...indirectPsoCodes.map((c) => consolidatedScores[c])]);
    if (fromList !== null) return fromList;
    const fromApi = Number(programmeBatchReports.indirect?.overallIndirectAttainment);
    return Number.isFinite(fromApi) && fromApi > 0 ? fromApi.toFixed(2) : null;
  }, [consolidatedScores, indirectPoCodes, indirectPsoCodes, programmeBatchReports.indirect]);
  const overallAttainmentValue = (directValue, indirectValue, backendFinal = undefined) => {
    if (backendFinal !== undefined && backendFinal !== null && backendFinal !== '') {
      const bf = Number(backendFinal);
      if (Number.isFinite(bf) && bf > 0) return bf.toFixed(2);
      if (Number.isFinite(bf) && bf === 0) return '—';
    }
    const d = directValue !== null && directValue !== undefined && directValue !== '' ? Number(directValue) : 0;
    const ind = indirectValue !== null && indirectValue !== undefined && indirectValue !== '' ? Number(indirectValue) : 0;
    const hasD = Number.isFinite(d) && d > 0;
    const hasInd = Number.isFinite(ind) && ind > 0;
    if (!hasD && !hasInd) return '—';
    return (((hasD ? d : 0) * 0.8) + ((hasInd ? ind : 0) * 0.2)).toFixed(2);
  };
  const overallProgrammeScalar = useMemo(() => {
    const fromApi = Number(programmeBatchReports.overall?.overallProgrammeAttainment);
    if (Number.isFinite(fromApi) && fromApi > 0) return fromApi.toFixed(2);
    const computed = [
      ...overallPoCodes.map((po) => overallAttainmentValue(backendOverallDirect[po] ?? directTable.summaryValues[po], backendOverallIndirect[po] ?? indirectPoScores[po], backendOverallFinal[po])),
      ...overallPsoCodes.map((pso) => overallAttainmentValue(backendOverallDirect[pso] ?? directTable.summaryValues[pso], backendOverallIndirect[pso] ?? indirectPsoScores[pso], backendOverallFinal[pso])),
    ].filter((v) => v !== '—');
    return positiveAverage(computed);
  }, [backendOverallDirect, backendOverallFinal, backendOverallIndirect, directTable.summaryValues, indirectPoScores, indirectPsoScores, overallPoCodes, overallPsoCodes, programmeBatchReports.overall]);

  const renderProgrammeRows = (table, totalLabel, reportError = '') => {
    const columnCount = 3 + table.poCodes.length + table.psoCodes.length;
    if (programmeBatchReportsLoading) {
      return <tr><td colSpan={columnCount} style={{ padding: '28px', textAlign: 'center', color: '#64748b' }}>Loading programme-batch report…</td></tr>;
    }
    if (reportError) {
      return <tr><td colSpan={columnCount} style={{ padding: '28px', textAlign: 'center', color: '#b91c1c' }}>{reportError}</td></tr>;
    }
    if (!table.groups.length) {
      return <tr><td colSpan={columnCount} style={{ padding: '28px', textAlign: 'center', color: '#64748b' }}>No course data is available for this programme batch.</td></tr>;
    }

    return <>
      {table.groups.map((group) => group.courses.map((course, courseIndex) => (
        <tr key={course.programmeBatchCourseId || `${group.semester}-${course.courseCode}`} style={{ borderTop: courseIndex === 0 ? '2px solid #cbd5e1' : 'none' }}>
          {courseIndex === 0 && <td rowSpan={group.courses.length} style={{ textAlign: 'center', verticalAlign: 'middle', fontWeight: '800', fontSize: '12.5px', color: '#334155', background: '#f8fafc', borderRight: '1.5px solid #e2e8f0', padding: '12px 14px' }}>{group.label}</td>}
          <td style={{ fontWeight: '800', color: '#4f46e5' }}>{course.courseCode || '—'}</td>
          <td style={{ fontSize: '12.5px', color: '#0f172a' }}>{course.courseName || '—'}</td>
          {table.poCodes.map((code) => <td key={code} style={{ textAlign: 'center', fontWeight: '700' }}>{valueOrDash(course.poValues?.[code])}</td>)}
          {table.psoCodes.map((code) => <td key={code} style={{ textAlign: 'center', fontWeight: '700', color: '#047857', background: '#f0fdf4' }}>{valueOrDash(course.psoValues?.[code])}</td>)}
        </tr>
      )))}
      <tr style={{ background: '#f1f5f9', fontWeight: '800' }}>
        <td colSpan={3} style={{ textAlign: 'right', paddingRight: '16px', color: '#0f172a' }}>{totalLabel}</td>
        {table.poCodes.map((code) => <td key={code} style={{ textAlign: 'center', color: '#4f46e5' }}>{valueOrDash(table.summaryValues[code])}</td>)}
        {table.psoCodes.map((code) => <td key={code} style={{ textAlign: 'center', color: '#047857', background: '#e6f4ea' }}>{valueOrDash(table.summaryValues[code])}</td>)}
      </tr>
    </>;
  };

  // Effective Attainment View Mode (Force Course Coordinator to 'course-attainment')
  const effectiveAttainmentViewMode = isCourseCoordinator ? 'course-attainment' : attainmentViewMode;

  const currentSectionLabel = useMemo(() => {
    switch (batchReportType) {
      case 'average-mapping': return 'Average Mapping';
      case 'average-attainment-direct': return 'Average Direct Attainment';
      case 'average-attainment-indirect': return 'Average Indirect Attainment';
      case 'overall-attainment': return 'Overall Programme Attainment';
      default: return 'Section';
    }
  }, [batchReportType]);

  const requestOfficialReport = (format, specificSection = null) => {
    const programmeBatchCourseId = selectedReportCourseOfferingId || courseOfferingId || selectedCourseOffering?.id || currentCourseObj?.id;
    const programmeBatchId = effectiveBatchId;
    if (activeMainTab === 'atr-reports') {
      if (atrSubTab === 'programme-atr') {
        if (!programmeBatchId) throw new Error('Select a programme batch before downloading the Programme ATR.');
        return format === 'pdf' ? reportsApi.downloadProgrammeAtrPdf(programmeBatchId) : reportsApi.downloadProgrammeAtrExcel(programmeBatchId);
      }
      if (!programmeBatchCourseId) throw new Error('Select a course offering before downloading the Course ATR.');
      return format === 'pdf' ? reportsApi.downloadCourseAtrPdf(programmeBatchCourseId) : reportsApi.downloadCourseAtrExcel(programmeBatchCourseId);
    }
    if (effectiveAttainmentViewMode === 'course-attainment') {
      if (!programmeBatchCourseId) throw new Error('Select a course offering before downloading the Course Attainment report.');
      return format === 'pdf' ? reportsApi.downloadCourseAttainmentPdf(programmeBatchCourseId) : reportsApi.downloadCourseAttainmentExcel(programmeBatchCourseId);
    }
    if (!programmeBatchId) throw new Error('Select a programme batch before downloading the Programme Attainment report.');
    if (format === 'excel-master') {
      return reportsApi.downloadProgrammeAttainmentMasterExcel(programmeBatchId, currentProgId);
    }
    const activeSectionKey = specificSection || batchReportType;
    const section = { 'average-mapping': 'AVERAGE_MAPPING', 'average-attainment-direct': 'AVERAGE_DIRECT', 'average-attainment-indirect': 'AVERAGE_INDIRECT', 'overall-attainment': 'OVERALL' }[activeSectionKey] || 'AVERAGE_MAPPING';
    return format === 'pdf' ? reportsApi.downloadProgrammeAttainmentSectionPdf(programmeBatchId, section) : reportsApi.downloadProgrammeAttainmentSectionExcel(programmeBatchId, section);
  };

  const handleOfficialDownload = async (format, specificSection = null) => {
    const actionKey = specificSection ? `excel-${specificSection}` : format;
    setOfficialReportAction(actionKey); setOfficialReportError('');
    try {
      const response = await requestOfficialReport(format, specificSection);
      if (format === 'pdf') {
        openReportPdf(response);
      } else {
        let fallbackName = 'official-obe-report.xlsx';
        if (format === 'excel-master') {
          fallbackName = `PROGRAMME_ATTAINMENT_MASTER_${currentProgramme?.code || 'PROG'}_${currentBatchName || 'BATCH'}.xlsx`;
        } else if (effectiveAttainmentViewMode === 'course-attainment') {
          fallbackName = `COURSE_ATTAINMENT_${currentCourseObj?.code || 'COURSE'}.xlsx`;
        } else if (effectiveAttainmentViewMode === 'programme-attainment') {
          const typeKey = specificSection || batchReportType;
          fallbackName = `PROGRAMME_ATTAINMENT_${typeKey.toUpperCase().replace(/-/g, '_')}_${currentProgramme?.code || 'PROG'}.xlsx`;
        }
        downloadReportBlob(response, fallbackName);
      }
    } catch (error) {
      setOfficialReportError(error?.response?.data?.message || error?.message || 'Unable to download the official report.');
    } finally { setOfficialReportAction(''); }
  };

  // IQAC Report Authentication & Certification Tracking
  const currentReportKey = useMemo(() => {
    if (activeMainTab === 'atr-reports') {
      if (atrSubTab === 'course-atr') {
        const id = selectedReportCourseOfferingId || courseOfferingId || selectedCourseOffering?.id || currentCourseObj?.id;
        return `course-atr:${id || 'none'}`;
      }
      return `programme-atr:${effectiveBatchId || 'none'}`;
    }
    if (effectiveAttainmentViewMode === 'course-attainment') {
      const id = selectedReportCourseOfferingId || courseOfferingId || selectedCourseOffering?.id || currentCourseObj?.id;
      return `course-attainment:${id || 'none'}`;
    }
    return `programme-attainment:${currentProgId || 'none'}:${effectiveBatchId || 'none'}`;
  }, [activeMainTab, atrSubTab, currentCourseObj?.id, currentProgId, effectiveAttainmentViewMode, effectiveBatchId, selectedCourseOffering?.id, selectedReportCourseOfferingId, courseOfferingId]);

  const currentReportTitle = useMemo(() => {
    if (activeMainTab === 'atr-reports') {
      if (atrSubTab === 'course-atr') {
        return `Course Action Taken Report (ATR) — ${currentCourseObj?.code || 'Course'}`;
      }
      return `Programme Action Taken Report (ATR) — ${currentProgramme?.code || 'Programme'} (${currentBatchName})`;
    }
    if (effectiveAttainmentViewMode === 'course-attainment') {
      return `Course Attainment Report — ${currentCourseObj?.code || 'Course'} (${currentCourseObj?.name || 'Course'})`;
    }
    return `Programme Attainment Report — ${currentProgramme?.name || 'Programme'} (${currentBatchName})`;
  }, [activeMainTab, atrSubTab, currentCourseObj, currentProgramme, currentBatchName, effectiveAttainmentViewMode]);

  const [authRecord, setAuthRecord] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authRemarks, setAuthRemarks] = useState(
    'Attainment metrics, assessment rubrics, and continuous improvement action plans audited and verified compliant with DYPIU OBE regulations & NBA Criterion 3 standards.'
  );
  const [authSuccessMsg, setAuthSuccessMsg] = useState('');
  const [authErrorMsg, setAuthErrorMsg] = useState('');
  const [authModalTab, setAuthModalTab] = useState('sign'); // 'sign' | 'verify'
  const [verifyingFile, setVerifyingFile] = useState(false);
  const [fileVerificationResult, setFileVerificationResult] = useState(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const stored = localStorage.getItem(`iqac_auth:${currentReportKey}`);
      if (stored) {
        setAuthRecord(JSON.parse(stored));
      } else {
        setAuthRecord(null);
      }
    } catch {
      setAuthRecord(null);
    }
    setAuthSuccessMsg('');
    setAuthErrorMsg('');
    setFileVerificationResult(null);
  }, [currentReportKey]);

  const handleAuthenticateReport = async () => {
    setAuthSubmitting(true);
    setAuthErrorMsg('');
    setAuthSuccessMsg('');

    try {
      const verifier = user?.name || user?.email || 'IQAC Quality Lead';
      const timestamp = new Date().toISOString();
      const randomSeq = Math.random().toString(36).substring(2, 8).toUpperCase();
      const certificateId = `DYPIU-IQAC-${new Date().getFullYear()}-${randomSeq}`;

      // If viewing ATR reports, update backend approval verification status
      if (activeMainTab === 'atr-reports') {
        const targetCourseId = selectedReportCourseOfferingId || courseOfferingId || selectedCourseOffering?.id || currentCourseObj?.id;
        if (atrSubTab === 'course-atr' && targetCourseId) {
          try {
            await approvalsApi.verifyStatus({
              key: targetCourseId,
              statusType: 'atrStatus',
              statusValue: 'APPROVED',
              remarksValue: authRemarks,
              verifierName: verifier,
            });
          } catch (backendErr) {
            console.warn('Backend approval verification notice:', backendErr);
          }
        } else if (atrSubTab === 'programme-atr' && effectiveBatchId) {
          try {
            await approvalsApi.verifyStatus({
              key: effectiveBatchId,
              statusType: 'programmeAtrStatus',
              statusValue: 'APPROVED',
              remarksValue: authRemarks,
              verifierName: verifier,
            });
          } catch (backendErr) {
            console.warn('Backend approval verification notice:', backendErr);
          }
        }
      }

      const newRecord = {
        reportKey: currentReportKey,
        reportTitle: currentReportTitle,
        certificateId,
        authenticatedBy: verifier,
        authenticatedByEmail: user?.email || '',
        authenticatedAt: timestamp,
        remarks: authRemarks,
        status: 'AUTHENTICATED',
        complianceStatus: 'Verified Compliant with NBA/NAAC Standards',
        schoolName: selectedSchool?.name || (isIqac ? 'Institutional Quality Assurance' : 'School of Engineering'),
        programmeName: currentProgramme?.name || '',
        batchName: currentBatchName,
        courseName: currentCourseObj?.code ? `${currentCourseObj.code} — ${currentCourseObj.name}` : undefined,
      };

      if (typeof window !== 'undefined') {
        localStorage.setItem(`iqac_auth:${currentReportKey}`, JSON.stringify(newRecord));
      }
      setAuthRecord(newRecord);
      setAuthSuccessMsg('Report successfully authenticated and certified with official IQAC accreditation seal!');
      setTimeout(() => {
        setShowAuthModal(false);
      }, 1400);
    } catch (err) {
      console.error('Failed to authenticate report:', err);
      setAuthErrorMsg(err?.response?.data?.message || err?.message || 'Failed to authenticate report. Please retry.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleVerifyFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setVerifyingFile(true);
    setFileVerificationResult(null);
    try {
      const artifactType = file.name.endsWith('.xlsx') || file.name.endsWith('.xls') ? 'EXCEL' : 'PDF';
      const cleanKey = currentReportKey.replace(/[^a-zA-Z0-9_-]/g, '_');
      const response = await reportsApi.verifyArtifact({
        reportId: cleanKey,
        artifactType,
        file,
      });
      const result = unwrapReportData(response);
      setFileVerificationResult({
        state: result?.valid === false ? 'failed' : 'valid',
        message: result?.message || (result?.valid === false ? 'Integrity verification failed (file hash mismatch).' : 'Cryptographic integrity verified! Document matches official system record.'),
      });
    } catch (err) {
      setFileVerificationResult({
        state: 'failed',
        message: err?.response?.data?.message || 'Verification could not be completed for this artifact.',
      });
    } finally {
      setVerifyingFile(false);
    }
  };

  return (
    <div className="animated-page" style={{ paddingBottom: '48px' }}>

      {/* ── TOP HEADER & ROLE-BASED SELECTOR BAR ─────────────────────────────── */}
      <div
        className="print:hidden"
        style={{
          background: 'var(--surface-card)',
          backdropFilter: 'var(--glass-blur)',
          WebkitBackdropFilter: 'var(--glass-blur)',
          border: '1px solid var(--border-glass)',
          borderRadius: 'var(--radius-xl)',
          padding: '20px 24px',
          marginBottom: '20px',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', marginBottom: '18px' }}>
          <div>
            <div style={{ fontSize: '10.5px', fontWeight: '800', color: 'var(--brand-primary)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '4px' }}>
              Academic Governance &nbsp;·&nbsp; Consolidated Reports
            </div>
            <h2 style={{ margin: 0, fontSize: '22px', color: 'var(--text-primary)', fontWeight: '800', letterSpacing: '-0.01em' }}>
              Reports Hub
            </h2>
            <p style={{ margin: '3px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
              Unified attainment and Action Taken Reports (ATR) for OBE NBA auditing.
            </p>
          </div>

          {/* Actions: Download & Print & IQAC Authenticate */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {isCourseCoordinator && (activeMainTab !== 'atr-reports' || atrSubTab === 'course-atr') && <select
              value={selectedCourseOffering?.id ?? ''}
              onChange={(event) => {
                const offering = assignedOfferings.find((item) => String(item.id) === event.target.value);
                if (offering) selectCourseOffering(offering);
              }}
              disabled={!batchId || assignedOfferings.length === 0}
              style={{ height: '38px', width: '220px', padding: '0 8px', border: '1.5px solid var(--border-subtle)', borderRadius: '8px', color: 'var(--brand-primary)', background: 'var(--surface-input)', fontSize: '12.5px', fontWeight: 700, fontFamily: 'inherit' }}
            >
              {assignedOfferings.length === 0 ? <option value="">No assigned courses</option> : assignedOfferings.map((offering) => <option key={offering.id} value={offering.id}>{offering.courseCode ?? offering.code ?? 'Course'} — {offering.courseName ?? offering.name ?? 'Programme-Batch Course'} · Sem {offering.semester ?? '—'}</option>)}
            </select>}

            {/* Authenticate Report Option for IQAC Role */}
            {isIqac && (
              <button
                type="button"
                onClick={() => {
                  setAuthSuccessMsg('');
                  setAuthErrorMsg('');
                  setShowAuthModal(true);
                }}
                style={{
                  height: '38px',
                  padding: '0 16px',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  background: authRecord
                    ? 'linear-gradient(135deg, #059669 0%, #047857 100%)'
                    : 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  fontFamily: 'inherit',
                  boxShadow: authRecord
                    ? '0 2px 6px rgba(5, 150, 105, 0.35)'
                    : '0 2px 6px rgba(79, 70, 229, 0.3)',
                  transition: 'all 0.15s ease',
                }}
              >
                <ShieldCheck size={16} />
                {authRecord ? '✓ Authenticated' : 'Authenticate Report'}
              </button>
            )}

            {effectiveAttainmentViewMode === 'programme-attainment' && (
              <button
                type="button"
                onClick={() => handleOfficialDownload('excel-master')}
                disabled={Boolean(officialReportAction)}
                title="Download complete Programme Attainment workbook containing all 4 sheets"
                style={{
                  height: '38px',
                  padding: '0 16px',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  background: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontFamily: 'inherit',
                  boxShadow: '0 2px 6px rgba(5, 150, 105, 0.25)',
                }}
              >
                <FileSpreadsheet size={15} /> {officialReportAction === 'excel-master' ? 'Downloading…' : 'Download Programme Attainment Excel'}
              </button>
            )}

            <button
              type="button"
              onClick={() => handleOfficialDownload('excel')}
              disabled={Boolean(officialReportAction)}
              title={effectiveAttainmentViewMode === 'programme-attainment' ? `Download individual ${currentSectionLabel} Excel` : 'Download Course Attainment Excel'}
              style={{
                height: '38px',
                padding: '0 16px',
                fontSize: '12.5px',
                fontWeight: '700',
                background: '#10b981',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontFamily: 'inherit',
                boxShadow: '0 2px 6px rgba(16, 185, 129, 0.25)',
              }}
            >
              <FileSpreadsheet size={15} /> {officialReportAction === 'excel' ? 'Downloading…' : (effectiveAttainmentViewMode === 'programme-attainment' ? `Download ${currentSectionLabel} Excel` : 'Download Excel')}
            </button>

            <button
              type="button"
              onClick={() => handleOfficialDownload('pdf')}
              disabled={Boolean(officialReportAction)}
              style={{
                height: '38px',
                padding: '0 16px',
                fontSize: '12.5px',
                fontWeight: '700',
                background: 'var(--surface-card)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '8px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontFamily: 'inherit',
              }}
            >
              <Printer size={15} /> {officialReportAction === 'pdf' ? 'Opening…' : 'Print Report'}
            </button>
          </div>
        </div>
        {officialReportError && <p style={{ margin: '0 0 12px', color: '#b91c1c', fontSize: '12px', fontWeight: 700 }}>{officialReportError}</p>}

        {/* Dynamic Filters Row */}
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '14px', paddingTop: '14px', borderTop: '1px solid var(--border-subtle)' }}>
          
          {/* 0. SCHOOL SELECTOR (For IQAC Role) */}
          {isIqac && (
            <div style={{ minWidth: '240px', flex: '1 1 240px', order: 0 }}>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>
                School
              </label>
              <div style={{ position: 'relative' }}>
                <select
                  value={selectedSchoolId}
                  onChange={(e) => {
                    const newSchoolId = e.target.value;
                    setSelectedSchoolId(newSchoolId);
                    setSelectedBatchId('');
                    setSelectedReportCourseOfferingId('');
                  }}
                  style={{
                    height: '38px',
                    width: '100%',
                    fontSize: '12.5px',
                    fontWeight: '700',
                    color: 'var(--text-primary)',
                    background: 'var(--surface-input)',
                    border: '1.5px solid var(--border-subtle)',
                    borderRadius: '8px',
                    padding: '0 30px 0 12px',
                    appearance: 'none',
                    cursor: 'pointer',
                    outline: 'none',
                    fontFamily: 'inherit',
                  }}
                >
                  <option value="">All Schools</option>
                  {schools.map((s) => (
                    <option key={s.id || s.schoolId} value={s.id || s.schoolId}>{s.name} {s.code ? `(${s.code})` : ''}</option>
                  ))}
                </select>
                <ChevronDown size={14} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
              </div>
            </div>
          )}

          {/* 1. PROGRAMME SELECTOR (For Programme Coordinator, HOD, Director, IQAC) */}
          {!isCourseCoordinator && !isProgrammeCoordinator && (
            <div style={{ minWidth: '240px', flex: '1 1 240px', order: isHod || isDirector || isIqac ? 1 : undefined }}>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>
                {isHod || isDirector || isIqac ? 'Programme' : 'School Programme'}
              </label>
              <div style={{ position: 'relative' }}>
                <select
                  value={currentProgramme.id}
                  onChange={(e) => {
                    const newProgId = e.target.value;
                    setProgrammeId(newProgId);
                    if (isHod || isDirector || isIqac) setSelectedBatchId('');
                    setSelectedReportCourseOfferingId('');
                    const matchingCourses = courses.filter((c) => !c.programmeId || c.programmeId === newProgId);
                    if (matchingCourses.length > 0) {
                      setCourseId(matchingCourses[0].id);
                    }
                  }}
                  style={{
                    height: '38px',
                    width: '100%',
                    fontSize: '12.5px',
                    fontWeight: '700',
                    color: 'var(--text-primary)',
                    background: 'var(--surface-input)',
                    border: '1.5px solid var(--border-subtle)',
                    borderRadius: '8px',
                    padding: '0 30px 0 12px',
                    appearance: 'none',
                    cursor: 'pointer',
                    outline: 'none',
                    fontFamily: 'inherit',
                  }}
                >
                  {roleProgrammes.length === 0 && <option value="">No master programmes available</option>}
                  {roleProgrammes.map((p) => (
                    <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                  ))}
                </select>
                <ChevronDown size={14} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
              </div>
            </div>
          )}

          {/* 2. COURSE SELECTOR (For All Roles) */}
          {!isCourseCoordinator && <div style={{ minWidth: '260px', flex: '1 1 260px', order: isProgrammeCoordinator ? 2 : isHod || isDirector || isIqac ? 3 : undefined }}>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>
              {isProgrammeCoordinator || isHod || isDirector || isIqac ? 'Course' : `Select Course (under ${currentProgramme.code})`}
            </label>
            <div style={{ position: 'relative' }}>
              <select
                value={isProgrammeCoordinator || isHod || isDirector || isIqac ? (selectedCourseOffering?.id ?? selectedReportCourseOfferingId) : (currentCourseObj.id || courseId || '')}
                onChange={(e) => {
                  const selectionId = e.target.value;
                  const matchingOffering = reportCourseOfferings.find((offering) => String(offering.id) === String(selectionId));
                  if (matchingOffering) {
                    setCourseId(matchingOffering.id);
                    setSelectedReportCourseOfferingId(matchingOffering.id);
                    selectCourseOffering(matchingOffering);
                  }
                }}
                style={{
                  height: '38px',
                  width: '100%',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  color: 'var(--brand-primary)',
                  background: 'var(--surface-input)',
                  border: '1.5px solid var(--border-subtle)',
                  borderRadius: '8px',
                  padding: '0 30px 0 12px',
                  appearance: 'none',
                  cursor: 'pointer',
                  outline: 'none',
                  fontFamily: 'inherit',
                }}
              >
                {isProgrammeCoordinator || isHod || isDirector || isIqac ? (
                  <>
                    {reportCourseOfferings.length === 0 && <option value="">No courses available for this programme batch</option>}
                    {reportCourseOfferings.map((offering) => (
                      <option key={offering.id} value={offering.id}>
                        {offering.courseCode ?? offering.code ?? 'Course'} — {offering.courseName ?? offering.name ?? 'Programme-Batch Course'}
                      </option>
                    ))}
                  </>
                ) : (
                  <>
                    {allProgrammeCourses.length === 0 && <option value="">No courses available</option>}
                    {allProgrammeCourses.map((c) => (
                      <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                    ))}
                  </>
                )}
              </select>
              <ChevronDown size={14} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
            </div>
          </div>}

          {/* 3. ACADEMIC BATCH SELECTOR (For All Roles) */}
          {!isCourseCoordinator && <div style={{ minWidth: '240px', flex: '1 1 240px', order: isProgrammeCoordinator ? 1 : isHod || isDirector || isIqac ? 2 : undefined }}>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '4px' }}>
              {isProgrammeCoordinator || isHod || isDirector || isIqac ? 'Batch' : 'Academic Batch'}
            </label>
            <div style={{ position: 'relative' }}>
              <select
                value={selectedBatchId}
                onChange={(e) => {
                  setSelectedBatchId(e.target.value);
                  setSelectedReportCourseOfferingId('');
                }}
                style={{
                  height: '38px',
                  width: '100%',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  color: 'var(--text-primary)',
                  background: 'var(--surface-input)',
                  border: '1.5px solid var(--border-subtle)',
                  borderRadius: '8px',
                  padding: '0 28px 0 12px',
                  appearance: 'none',
                  cursor: 'pointer',
                  outline: 'none',
                  fontFamily: 'inherit',
                }}
              >
                {batchList.length === 0 && <option value="">No programme batches available</option>}
                {batchList.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
              <ChevronDown size={14} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
            </div>
          </div>}
        </div>
      </div>

      {/* ── 1. MAIN TAB STRIP (Attainment Reports vs ATR Reports) ───────────── */}
      <div
        className="print:hidden"
        style={{
          display: 'flex',
          gap: '8px',
          background: 'var(--surface-tertiary)',
          border: '1px solid var(--border-glass)',
          padding: '5px',
          borderRadius: 'var(--radius-lg)',
          marginBottom: '20px',
          width: 'fit-content',
        }}
      >
        <button
          type="button"
          onClick={() => setActiveMainTab('attainment-reports')}
          style={{
            padding: '9px 20px',
            borderRadius: 'var(--radius-md)',
            border: activeMainTab === 'attainment-reports' ? '1px solid var(--border-subtle)' : '1px solid transparent',
            fontSize: '13.5px',
            fontWeight: '800',
            cursor: 'pointer',
            background: activeMainTab === 'attainment-reports' ? 'var(--surface-card)' : 'transparent',
            color: activeMainTab === 'attainment-reports' ? 'var(--brand-primary)' : 'var(--text-muted)',
            boxShadow: activeMainTab === 'attainment-reports' ? 'var(--shadow-card)' : 'none',
            fontFamily: 'inherit',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all 0.15s ease',
          }}
        >
          <FileSpreadsheet size={16} /> Attainment Reports
        </button>

        <button
          type="button"
          onClick={() => setActiveMainTab('atr-reports')}
          style={{
            padding: '9px 20px',
            borderRadius: 'var(--radius-md)',
            border: activeMainTab === 'atr-reports' ? '1px solid var(--border-subtle)' : '1px solid transparent',
            fontSize: '13.5px',
            fontWeight: '800',
            cursor: 'pointer',
            background: activeMainTab === 'atr-reports' ? 'var(--surface-card)' : 'transparent',
            color: activeMainTab === 'atr-reports' ? 'var(--brand-primary)' : 'var(--text-muted)',
            boxShadow: activeMainTab === 'atr-reports' ? 'var(--shadow-card)' : 'none',
            fontFamily: 'inherit',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all 0.15s ease',
          }}
        >
          <FileText size={16} /> ATR Reports
        </button>
      </div>

      {/* ── IQAC AUTHENTICATED & CERTIFIED BANNER ─────────────────────────────── */}
      {authRecord && (
        <div
          style={{
            background: 'linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)',
            border: '1.5px solid #10b981',
            borderRadius: '12px',
            padding: '16px 20px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
            boxShadow: '0 2px 8px rgba(16, 185, 129, 0.12)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '46px',
                height: '46px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: '#ffffff',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
                boxShadow: '0 4px 10px rgba(16, 185, 129, 0.35)',
              }}
            >
              <ShieldCheck size={26} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '13px', fontWeight: '800', color: '#065f46', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                  IQAC Authenticated & Audited Report
                </span>
                <Badge variant="success" dot>
                  Official Certification
                </Badge>
              </div>
              <div style={{ fontSize: '12px', color: '#334155', marginTop: '3px', fontWeight: '600' }}>
                Certificate ID: <span style={{ fontFamily: 'monospace', color: '#0f172a', fontWeight: '700' }}>{authRecord.certificateId}</span>
                &nbsp;·&nbsp;
                Authenticated by: <strong style={{ color: '#0f172a' }}>{authRecord.authenticatedBy}</strong>
                &nbsp;·&nbsp;
                <span>{new Date(authRecord.authenticatedAt).toLocaleString()}</span>
              </div>
              {authRecord.remarks && (
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px', fontStyle: 'italic', background: 'var(--surface-input)', padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--border-glass)' }}>
                  “{authRecord.remarks}”
                </div>
              )}
            </div>
          </div>
          {isIqac && (
            <Button
              variant="secondary"
              size="sm"
              className="print:hidden"
              onClick={() => {
                setAuthSuccessMsg('');
                setAuthErrorMsg('');
                setShowAuthModal(true);
              }}
              style={{
                color: '#047857',
                border: '1px solid #a7f3d0',
              }}
            >
              Manage Sign-off
            </Button>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 1: ATTAINMENT REPORTS TAB                                   */}
      {/* =================================================================== */}
      {activeMainTab === 'attainment-reports' && (
        <div style={{ display: 'grid', gap: '20px' }}>
          
          {/* Sub-Mode Toggle Bar (Course Attainment vs Programme Attainment) */}
          {/* Shown for Programme Coordinator, HOD, Director. Hidden for Course Coordinator. */}
          {!isCourseCoordinator && (
            <div
              className="print:hidden"
              style={{
                display: 'flex',
                gap: '8px',
                background: 'var(--surface-card)',
                backdropFilter: 'var(--glass-blur)',
                WebkitBackdropFilter: 'var(--glass-blur)',
                border: '1px solid var(--border-glass)',
                padding: '6px',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-card)',
                width: 'fit-content',
              }}
            >
              <button
                type="button"
                onClick={() => setAttainmentViewMode('course-attainment')}
                style={{
                  padding: '8px 18px',
                  borderRadius: 'var(--radius-sm)',
                  border: attainmentViewMode === 'course-attainment' ? '1px solid var(--border-subtle)' : '1px solid transparent',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  background: attainmentViewMode === 'course-attainment' ? 'var(--brand-subtle)' : 'transparent',
                  color: attainmentViewMode === 'course-attainment' ? 'var(--brand-primary)' : 'var(--text-muted)',
                  fontFamily: 'inherit',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.15s ease',
                }}
              >
                <Calendar size={14} /> Course Attainment
              </button>

              <button
                type="button"
                onClick={() => setAttainmentViewMode('programme-attainment')}
                style={{
                  padding: '8px 18px',
                  borderRadius: 'var(--radius-sm)',
                  border: attainmentViewMode === 'programme-attainment' ? '1px solid var(--border-subtle)' : '1px solid transparent',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  background: attainmentViewMode === 'programme-attainment' ? 'var(--brand-subtle)' : 'transparent',
                  color: attainmentViewMode === 'programme-attainment' ? 'var(--brand-primary)' : 'var(--text-muted)',
                  fontFamily: 'inherit',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.15s ease',
                }}
              >
                <Layers size={14} /> Programme Attainment
              </button>
            </div>
          )}

          {/* ───────────────────────────────────────────────────────────────── */}
          {/* MODE A: COURSE ATTAINMENT                                         */}
          {/* ───────────────────────────────────────────────────────────────── */}
          {effectiveAttainmentViewMode === 'course-attainment' && (
            <COAttainmentEngine hideFooter />
          )}

          {/* Legacy report mockup retained temporarily for reference only. */}
          {false && effectiveAttainmentViewMode === 'course-attainment' && (
            <div style={{ display: 'grid', gap: '20px' }}>
              
              {/* Header Info Bar */}
              <div style={{ background: 'var(--surface-card)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-xl)', backdropFilter: 'var(--glass-blur)', WebkitBackdropFilter: 'var(--glass-webkit-blur)', padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', color: '#0f172a', fontWeight: '800' }}>
                    Course Attainment Report — {currentBatchName}
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: '#64748b' }}>
                    {currentCourseObj.code} &nbsp;—&nbsp; {currentCourseObj.name} ({currentProgramme.code})
                  </p>
                </div>
                <span style={{ fontSize: '11.5px', fontWeight: '700', background: '#e0e7ff', color: '#3730a3', padding: '4px 10px', borderRadius: '6px' }}>
                  {currentBatchName.split('—')[0] || currentBatchName}
                </span>
              </div>

              {/* TABLE 1: CO to PO/PSO Mapping & Attainment Matrix */}
              <div style={{ background: 'var(--surface-card)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-xl)', backdropFilter: 'var(--glass-blur)', WebkitBackdropFilter: 'var(--glass-webkit-blur)', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                <div style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                    1. Table 1: Combined Mapping of CO to PO / PSO
                  </h4>
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table className="audit-data-table" style={{ margin: 0 }}>
                    <thead>
                      <tr>
                        <th style={{ width: '60px', textAlign: 'center' }}>#</th>
                        <th style={{ width: '100px', textAlign: 'center' }}>CO Code</th>
                        {poList.map((po) => (
                          <th key={po} style={{ width: '55px', textAlign: 'center' }}>{po}</th>
                        ))}
                        {psoList.map((pso) => (
                          <th key={pso} style={{ width: '60px', textAlign: 'center', background: '#ecfdf5', color: '#065f46' }}>{pso}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {coList.map((co, idx) => (
                        <tr key={co.code}>
                          <td style={{ textAlign: 'center', fontWeight: '700', color: '#64748b' }}>{idx + 1}</td>
                          <td style={{ textAlign: 'center', fontWeight: '800', color: '#4f46e5' }}>{co.code}</td>
                          {poList.map((po, pIdx) => {
                            const val = (pIdx + idx) % 3 === 0 ? 3 : (pIdx + idx) % 2 === 0 ? 2 : 1;
                            return (
                              <td key={po} style={{ textAlign: 'center', fontWeight: '700', color: '#334155' }}>
                                {val}
                              </td>
                            );
                          })}
                          {psoList.map((pso, pIdx) => {
                            const val = (pIdx + idx) % 2 === 0 ? 3 : 2;
                            return (
                              <td key={pso} style={{ textAlign: 'center', fontWeight: '700', color: '#047857', background: '#f0fdf4' }}>
                                {val}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                      <tr style={{ background: '#f1f5f9', fontWeight: '800' }}>
                        <td colSpan={2} style={{ textAlign: 'right', paddingRight: '16px', color: '#0f172a' }}>
                          Average Mapping Strength:
                        </td>
                        {poList.map((po) => (
                          <td key={po} style={{ textAlign: 'center', color: '#4f46e5' }}>2.17</td>
                        ))}
                        {psoList.map((pso) => (
                          <td key={pso} style={{ textAlign: 'center', color: '#047857', background: '#e6f4ea' }}>2.00</td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* TABLE 2: PO Attainment Values */}
              <div style={{ background: 'var(--surface-card)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-xl)', backdropFilter: 'var(--glass-blur)', WebkitBackdropFilter: 'var(--glass-webkit-blur)', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                <div style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                    2. Table 2: PO & PSO Attainment Values (Direct Attainment)
                  </h4>
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table className="audit-data-table" style={{ margin: 0 }}>
                    <thead>
                      <tr>
                        <th style={{ width: '140px' }}>Course Code</th>
                        {poList.map((po) => (
                          <th key={po} style={{ textAlign: 'center' }}>{po}</th>
                        ))}
                        {psoList.map((pso) => (
                          <th key={pso} style={{ textAlign: 'center', background: '#ecfdf5', color: '#065f46' }}>{pso}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style={{ fontWeight: '800', color: '#4f46e5' }}>{currentCourseObj.code}</td>
                        {poList.map((po, idx) => {
                          const val = Number((1.75 + (idx % 4) * 0.15).toFixed(2));
                          return (
                            <td key={po} style={{ textAlign: 'center', fontWeight: '800', color: val >= 2.0 ? '#16a34a' : '#d97706' }}>
                              {val}
                            </td>
                          );
                        })}
                        {psoList.map((pso, idx) => {
                          const val = Number((1.80 + (idx % 2) * 0.20).toFixed(2));
                          return (
                            <td key={pso} style={{ textAlign: 'center', fontWeight: '800', color: val >= 2.0 ? '#16a34a' : '#d97706', background: '#f0fdf4' }}>
                              {val}
                            </td>
                          );
                        })}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* TABLE 3: CO Attainment (Direct + Indirect) */}
              <div style={{ background: 'var(--surface-card)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-xl)', backdropFilter: 'var(--glass-blur)', WebkitBackdropFilter: 'var(--glass-webkit-blur)', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                <div style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                    3. Table 3: CO Attainment Breakdown (Direct + Indirect)
                  </h4>
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table className="audit-data-table" style={{ margin: 0 }}>
                    <thead>
                      <tr>
                        <th style={{ width: '180px' }}>Assessment Type</th>
                        <th style={{ width: '220px' }}>Metric</th>
                        {coList.map((co) => (
                          <th key={co.code} style={{ textAlign: 'center' }}>{co.code}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style={{ fontWeight: '700', color: '#334155' }}>Direct Examination</td>
                        <td style={{ fontSize: '12px', color: '#64748b' }}>% Students ≥ Threshold (60%)</td>
                        {coList.map((co) => <td key={co.code} style={{ textAlign: 'center', fontWeight: '700' }}>65.0%</td>)}
                      </tr>
                      <tr>
                        <td style={{ fontWeight: '700', color: '#334155' }}>Direct Examination</td>
                        <td style={{ fontSize: '12px', color: '#64748b' }}>Direct Attainment Level (0–3)</td>
                        {coList.map((co) => <td key={co.code} style={{ textAlign: 'center', fontWeight: '800', color: '#4f46e5' }}>2.80</td>)}
                      </tr>
                      <tr style={{ background: '#fafafa' }}>
                        <td style={{ fontWeight: '700', color: '#334155' }}>Indirect Survey</td>
                        <td style={{ fontSize: '12px', color: '#64748b' }}>% Positive Feedback Rating</td>
                        {coList.map((co) => <td key={co.code} style={{ textAlign: 'center', fontWeight: '700' }}>82.0%</td>)}
                      </tr>
                      <tr style={{ background: '#fafafa' }}>
                        <td style={{ fontWeight: '700', color: '#334155' }}>Indirect Survey</td>
                        <td style={{ fontSize: '12px', color: '#64748b' }}>Indirect Attainment Level (0–3)</td>
                        {coList.map((co) => <td key={co.code} style={{ textAlign: 'center', fontWeight: '800', color: '#059669' }}>2.50</td>)}
                      </tr>
                      <tr style={{ background: '#eef2ff', fontWeight: '800' }}>
                        <td style={{ color: '#3730a3' }}>Combined CO Attainment</td>
                        <td style={{ fontSize: '12px', color: '#4338ca' }}>(80% Direct + 20% Indirect)</td>
                        {coList.map((co) => <td key={co.code} style={{ textAlign: 'center', color: '#4338ca', fontSize: '13.5px' }}>2.74</td>)}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ───────────────────────────────────────────────────────────────── */}
          {/* MODE B: PROGRAMME ATTAINMENT (By Batch)                          */}
          {/* ───────────────────────────────────────────────────────────────── */}
          {!isCourseCoordinator && effectiveAttainmentViewMode === 'programme-attainment' && (
            <div style={{ display: 'grid', gap: '20px' }}>
              
              {/* Batch Report Type Selector Pills */}
              <div style={{ background: 'var(--surface-card)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-xl)', backdropFilter: 'var(--glass-blur)', WebkitBackdropFilter: 'var(--glass-webkit-blur)', padding: '16px 20px', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginBottom: '10px' }}>
                  Select Type of Batch Report ({currentBatchName})
                </label>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {[
                    { id: 'average-mapping', label: '1. Average Mapping' },
                    { id: 'average-attainment-direct', label: '2. Average Attainment Direct' },
                    { id: 'average-attainment-indirect', label: '3. Average Attainment Indirect' },
                    { id: 'overall-attainment', label: '4. Overall Attainment' },
                  ].map((type) => (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => setBatchReportType(type.id)}
                      style={{
                        padding: '8px 16px',
                        borderRadius: '7px',
                        border: batchReportType === type.id ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                        fontSize: '12.5px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        background: batchReportType === type.id ? '#eef2ff' : '#ffffff',
                        color: batchReportType === type.id ? '#4f46e5' : '#475569',
                        fontFamily: 'inherit',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {type.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 1. AVERAGE MAPPING */}
              {batchReportType === 'average-mapping' && (
                <div style={{ background: 'var(--surface-card)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-xl)', backdropFilter: 'var(--glass-blur)', WebkitBackdropFilter: 'var(--glass-webkit-blur)', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                  <div style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                      Average Mapping Strength — {currentBatchName} (All Semesters)
                    </h4>
                    <button
                      type="button"
                      onClick={() => handleOfficialDownload('excel', 'average-mapping')}
                      disabled={Boolean(officialReportAction)}
                      style={{
                        padding: '6px 14px',
                        fontSize: '12px',
                        fontWeight: '700',
                        color: '#059669',
                        background: '#ecfdf5',
                        border: '1px solid #a7f3d0',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        fontFamily: 'inherit',
                      }}
                    >
                      <FileSpreadsheet size={13} /> {officialReportAction === 'excel-average-mapping' ? 'Downloading…' : 'Download Average Mapping Excel'}
                    </button>
                  </div>
                  <div className="report-table-scroll">
                    <table className="audit-data-table" style={{ margin: 0 }}>
                      <thead>
                        <tr>
                          <th style={{ width: '160px', minWidth: '160px' }}>Sem</th>
                          <th style={{ width: '120px', minWidth: '120px' }}>Course Code</th>
                          <th style={{ minWidth: '280px', width: '320px' }}>Course Name</th>
                          {mappingTable.poCodes.map((po) => <th key={po} style={{ textAlign: 'center' }}>{po}</th>)}
                          {mappingTable.psoCodes.map((pso) => <th key={pso} style={{ textAlign: 'center', background: '#ecfdf5', color: '#065f46' }}>{pso}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {renderProgrammeRows(mappingTable, 'Average Mapping Strength', programmeBatchReportErrors.mapping)}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 2. AVERAGE ATTAINMENT DIRECT */}
              {batchReportType === 'average-attainment-direct' && (
                <div style={{ background: 'var(--surface-card)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-xl)', backdropFilter: 'var(--glass-blur)', WebkitBackdropFilter: 'var(--glass-webkit-blur)', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                  <div style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                      Average Attainment (Direct) — {currentBatchName} (All Semesters)
                    </h4>
                    <button
                      type="button"
                      onClick={() => handleOfficialDownload('excel', 'average-attainment-direct')}
                      disabled={Boolean(officialReportAction)}
                      style={{
                        padding: '6px 14px',
                        fontSize: '12px',
                        fontWeight: '700',
                        color: '#059669',
                        background: '#ecfdf5',
                        border: '1px solid #a7f3d0',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        fontFamily: 'inherit',
                      }}
                    >
                      <FileSpreadsheet size={13} /> {officialReportAction === 'excel-average-attainment-direct' ? 'Downloading…' : 'Download Average Direct Attainment Excel'}
                    </button>
                  </div>
                  <div className="report-table-scroll">
                    <table className="audit-data-table" style={{ margin: 0 }}>
                      <thead>
                        <tr>
                          <th style={{ width: '160px', minWidth: '160px' }}>Sem</th>
                          <th style={{ width: '120px', minWidth: '120px' }}>Course Code</th>
                          <th style={{ minWidth: '280px', width: '320px' }}>Course Name</th>
                          {directTable.poCodes.map((po) => <th key={po} style={{ textAlign: 'center' }}>{po}</th>)}
                          {directTable.psoCodes.map((pso) => <th key={pso} style={{ textAlign: 'center', background: '#ecfdf5', color: '#065f46' }}>{pso}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {renderProgrammeRows(directTable, 'Average Attainment (Direct)', programmeBatchReportErrors.direct)}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 3. AVERAGE ATTAINMENT INDIRECT */}
              {batchReportType === 'average-attainment-indirect' && (
                <div style={{ background: 'var(--surface-card)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-xl)', backdropFilter: 'var(--glass-blur)', WebkitBackdropFilter: 'var(--glass-webkit-blur)', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                  <div style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                      Indirect Attainment Table — {currentBatchName}
                    </h4>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <span style={{ fontSize: '11px', color: '#64748b' }}>Values range from 1.00 to 3.00</span>
                      <button
                        type="button"
                        onClick={() => handleOfficialDownload('excel', 'average-attainment-indirect')}
                        disabled={Boolean(officialReportAction)}
                        style={{
                          padding: '6px 14px',
                          fontSize: '12px',
                          fontWeight: '700',
                          color: '#059669',
                          background: '#ecfdf5',
                          border: '1px solid #a7f3d0',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontFamily: 'inherit',
                        }}
                      >
                        <FileSpreadsheet size={13} /> {officialReportAction === 'excel-average-attainment-indirect' ? 'Downloading…' : 'Download Average Indirect Attainment Excel'}
                      </button>
                    </div>
                  </div>
                  {programmeBatchReportErrors.indirect ? (
                    <div style={{ padding: '28px', textAlign: 'center', color: '#b91c1c' }}>
                      {programmeBatchReportErrors.indirect}
                    </div>
                  ) : (
                    <div className="report-table-scroll">
                      <table className="audit-data-table" style={{ margin: 0 }}>
                        <thead>
                          <tr>
                            <th style={{ minWidth: '220px', width: '280px' }}>Assessment Source</th>
                            <th style={{ width: '90px', minWidth: '90px', textAlign: 'center' }}>Type</th>
                            {indirectPoCodes.map((po) => <th key={po} style={{ textAlign: 'center', minWidth: '55px' }}>{po}</th>)}
                            {indirectPsoCodes.map((pso) => <th key={pso} style={{ textAlign: 'center', background: '#ecfdf5', color: '#065f46', minWidth: '55px' }}>{pso}</th>)}
                          </tr>
                        </thead>
                        <tbody>
                          {programmeBatchReportsLoading ? (
                            <tr><td colSpan={2 + indirectPoCodes.length + indirectPsoCodes.length} style={{ padding: '28px', textAlign: 'center', color: '#64748b' }}>Loading programme-batch report…</td></tr>
                          ) : (!hasSurveyData && indirectAssessments.length === 0) ? (
                            <tr>
                              <td colSpan={2 + indirectPoCodes.length + indirectPsoCodes.length} style={{ textAlign: 'center', padding: '28px', color: '#64748b' }}>
                                No indirect assessments or survey data are available for this programme batch.
                              </td>
                            </tr>
                          ) : (
                            <>
                              {/* 1. Programme End Survey Row (if exists) */}
                              {hasSurveyData && (
                                <tr>
                                  <td style={{ fontWeight: '700', color: '#0f172a' }}>Programme End Survey (Excel)</td>
                                  <td style={{ textAlign: 'center' }}>
                                    <span style={{ fontSize: '10.5px', background: '#f0fdf4', color: '#166534', padding: '1px 6px', borderRadius: '4px', fontWeight: '700' }}>SURVEY</span>
                                  </td>
                                  {indirectPoCodes.map((po) => (
                                    <td key={po} style={{ textAlign: 'center', fontWeight: '700', color: '#0f172a' }}>
                                      {valueOrDash(exitSurveyScores[po])}
                                    </td>
                                  ))}
                                  {indirectPsoCodes.map((pso) => (
                                    <td key={pso} style={{ textAlign: 'center', fontWeight: '700', color: '#047857', background: '#f0fdf4' }}>
                                      {valueOrDash(exitSurveyScores[pso])}
                                    </td>
                                  ))}
                                </tr>
                              )}

                              {/* 2. Individual Events and Surveys */}
                              {indirectAssessments.map((a) => {
                                const normalizedScores = normalizeOutcomeValues(a.scores);
                                return (
                                <tr key={a.id}>
                                  <td style={{ fontWeight: '600', color: '#0f172a' }}>{a.name}</td>
                                  <td style={{ textAlign: 'center' }}>
                                    <span style={{ fontSize: '10.5px', background: a.type === 'EVENT' ? '#eef2ff' : '#f5f3ff', color: a.type === 'EVENT' ? '#4f46e5' : '#7c3aed', padding: '1px 6px', borderRadius: '4px', fontWeight: '700' }}>
                                      {a.type}
                                    </span>
                                  </td>
                                  {indirectPoCodes.map((po) => {
                                    const score = normalizedScores[po];
                                    return (
                                      <td key={po} style={{ textAlign: 'center', fontWeight: score !== undefined && score !== null ? '700' : 'normal', color: score !== undefined && score !== null ? '#0f172a' : '#94a3b8' }}>
                                        {valueOrDash(score)}
                                      </td>
                                    );
                                  })}
                                  {indirectPsoCodes.map((pso) => {
                                    const score = normalizedScores[pso];
                                    return (
                                      <td key={pso} style={{ textAlign: 'center', fontWeight: score !== undefined && score !== null ? '700' : 'normal', color: score !== undefined && score !== null ? '#047857' : '#94a3b8', background: '#f0fdf4' }}>
                                        {valueOrDash(score)}
                                      </td>
                                    );
                                  })}
                                </tr>
                                );
                              })}

                              {/* 3. Consolidated Average Row */}
                              <tr style={{ background: '#eef2ff', fontWeight: '800' }}>
                                <td style={{ color: '#3730a3', fontWeight: '800' }}>Indirect Attainment (Average)</td>
                                <td style={{ textAlign: 'center' }}>
                                  <span style={{ fontSize: '10.5px', background: '#c7d2fe', color: '#3730a3', padding: '1px 6px', borderRadius: '4px', fontWeight: '800' }}>TOTAL</span>
                                </td>
                                {indirectPoCodes.map((po) => (
                                  <td key={po} style={{ textAlign: 'center', color: '#4f46e5', fontWeight: '800', background: '#eef2ff' }}>
                                    {valueOrDash(consolidatedScores[po] > 0 ? consolidatedScores[po] : null)}
                                  </td>
                                ))}
                                {indirectPsoCodes.map((pso) => (
                                  <td key={pso} style={{ textAlign: 'center', color: '#047857', background: '#e6f4ea', fontWeight: '800' }}>
                                    {valueOrDash(consolidatedScores[pso] > 0 ? consolidatedScores[pso] : null)}
                                  </td>
                                ))}
                              </tr>
                              <tr style={{ background: '#e0e7ff', fontWeight: '800' }}>
                                <td colSpan={2} style={{ color: '#312e81', fontWeight: '800' }}>Overall Average Attainment (Indirect)</td>
                                <td colSpan={Math.max(1, indirectPoCodes.length + indirectPsoCodes.length)} style={{ textAlign: 'center', color: '#312e81', fontWeight: '800', fontSize: '14px' }}>
                                  {overallIndirectScalar ?? '—'}
                                </td>
                              </tr>
                            </>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* 4. OVERALL ATTAINMENT */}
              {batchReportType === 'overall-attainment' && (
                <div style={{ background: 'var(--surface-card)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-xl)', backdropFilter: 'var(--glass-blur)', WebkitBackdropFilter: 'var(--glass-webkit-blur)', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                  <div style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                      Overall Attainment — {currentBatchName}
                    </h4>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleOfficialDownload('excel', 'overall-attainment')}
                      disabled={Boolean(officialReportAction)}
                      loading={officialReportAction === 'excel-overall-attainment'}
                      icon={!officialReportAction ? FileSpreadsheet : undefined}
                      style={{
                        color: '#059669',
                        background: '#ecfdf5',
                        border: '1px solid #a7f3d0',
                      }}
                    >
                      {officialReportAction === 'excel-overall-attainment' ? 'Downloading…' : 'Download Overall Programme Attainment Excel'}
                    </Button>
                  </div>
                  {(programmeBatchReportErrors.overall || programmeBatchReportErrors.mapping || programmeBatchReportErrors.direct || programmeBatchReportErrors.indirect) ? (
                    <div style={{ padding: '28px', textAlign: 'center', color: '#b91c1c' }}>
                      {[programmeBatchReportErrors.overall, programmeBatchReportErrors.mapping, programmeBatchReportErrors.direct, programmeBatchReportErrors.indirect].filter(Boolean).join(' • ')}
                    </div>
                  ) : (
                    <div className="report-table-scroll">
                      <table className="audit-data-table" style={{ margin: 0 }}>
                        <thead>
                          <tr>
                            <th style={{ width: '140px', minWidth: '140px', textAlign: 'center' }}>Year</th>
                            <th style={{ minWidth: '280px', width: '320px' }}>Attainment Type</th>
                            {overallPoCodes.map((po) => <th key={po} style={{ textAlign: 'center' }}>{po}</th>)}
                            {overallPsoCodes.map((pso) => <th key={pso} style={{ textAlign: 'center', background: '#ecfdf5', color: '#065f46' }}>{pso}</th>)}
                          </tr>
                        </thead>
                        <tbody>
                          {programmeBatchReportsLoading ? (
                            <tr><td colSpan={2 + overallPoCodes.length + overallPsoCodes.length} style={{ padding: '28px', textAlign: 'center', color: '#64748b' }}>Loading programme-batch report…</td></tr>
                          ) : (
                            <>
                              <tr>
                                <td rowSpan={4} style={{ textAlign: 'center', verticalAlign: 'middle', fontWeight: '800', fontSize: '13px', color: '#334155', background: '#f8fafc', borderRight: '1.5px solid #e2e8f0', padding: '12px 14px' }}>{batchAcademicYear || academicYear || 'AY —'}</td>
                                <td style={{ fontWeight: '700', background: '#dcf0e0' }}>Average Mapping Values</td>
                                {overallPoCodes.map((po) => {
                                  const val = backendOverallMapping[po] ?? mappingTable.summaryValues[po];
                                  return <td key={po} style={{ textAlign: 'center', fontWeight: '700' }}>{Number(val) > 0 ? Number(val).toFixed(2) : '—'}</td>;
                                })}
                                {overallPsoCodes.map((pso) => {
                                  const val = backendOverallMapping[pso] ?? mappingTable.summaryValues[pso];
                                  return <td key={pso} style={{ textAlign: 'center', fontWeight: '700', color: '#047857', background: '#f0fdf4' }}>{Number(val) > 0 ? Number(val).toFixed(2) : '—'}</td>;
                                })}
                              </tr>
                              <tr>
                                <td style={{ fontWeight: '700' }}>Average Attainment (Direct)</td>
                                {overallPoCodes.map((po) => {
                                  const val = backendOverallDirect[po] ?? directTable.summaryValues[po];
                                  return <td key={po} style={{ textAlign: 'center', fontWeight: '700' }}>{Number(val) > 0 ? Number(val).toFixed(2) : '—'}</td>;
                                })}
                                {overallPsoCodes.map((pso) => {
                                  const val = backendOverallDirect[pso] ?? directTable.summaryValues[pso];
                                  return <td key={pso} style={{ textAlign: 'center', fontWeight: '700', color: '#047857', background: '#f0fdf4' }}>{Number(val) > 0 ? Number(val).toFixed(2) : '—'}</td>;
                                })}
                              </tr>
                              <tr>
                                <td style={{ fontWeight: '700' }}>Average Attainment (Indirect)</td>
                                {overallPoCodes.map((po) => {
                                  const val = backendOverallIndirect[po] ?? indirectPoScores[po];
                                  return <td key={po} style={{ textAlign: 'center', fontWeight: '700' }}>{Number(val) > 0 ? Number(val).toFixed(2) : '—'}</td>;
                                })}
                                {overallPsoCodes.map((pso) => {
                                  const val = backendOverallIndirect[pso] ?? indirectPsoScores[pso];
                                  return <td key={pso} style={{ textAlign: 'center', fontWeight: '700', color: '#047857', background: '#f0fdf4' }}>{Number(val) > 0 ? Number(val).toFixed(2) : '—'}</td>;
                                })}
                              </tr>
                              <tr style={{ fontWeight: '800' }}>
                                <td style={{ color: '#0f172a', fontSize: '13.5px', background: '#a8c4ed', lineHeight: '1.25' }}>Overall Attainment<br />(80% of Direct + 20% of Indirect)</td>
                                {overallPoCodes.map((po) => <td key={po} style={{ textAlign: 'center', background: '#b4dfe3', fontSize: '14px', fontWeight: '800' }}>{overallAttainmentValue(backendOverallDirect[po] ?? directTable.summaryValues[po], backendOverallIndirect[po] ?? indirectPoScores[po], backendOverallFinal[po])}</td>)}
                                {overallPsoCodes.map((pso) => <td key={pso} style={{ textAlign: 'center', background: '#b4dfe3', fontSize: '14px', fontWeight: '800' }}>{overallAttainmentValue(backendOverallDirect[pso] ?? directTable.summaryValues[pso], backendOverallIndirect[pso] ?? indirectPsoScores[pso], backendOverallFinal[pso])}</td>)}
                              </tr>
                              <tr style={{ fontWeight: '800' }}>
                                <td colSpan={2} style={{ color: '#0f172a', fontSize: '13.5px', background: '#93c5fd' }}>Overall Programme Attainment</td>
                                <td colSpan={Math.max(1, overallPoCodes.length + overallPsoCodes.length)} style={{ textAlign: 'center', background: '#bfdbfe', fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
                                  {overallProgrammeScalar ?? '—'}
                                </td>
                              </tr>
                            </>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 2: ATR REPORTS TAB                                         */}
      {/* =================================================================== */}
      {activeMainTab === 'atr-reports' && (
        <div style={{ display: 'grid', gap: '20px' }}>
          
          {/* ATR Sub-Tab Navigation (Only for Programme Coordinator, HOD, Director) */}
          {!isCourseCoordinator && (
            <div
              className="print:hidden"
              style={{
                display: 'flex',
                gap: '8px',
                background: 'var(--surface-card)',
                backdropFilter: 'var(--glass-blur)',
                WebkitBackdropFilter: 'var(--glass-blur)',
                border: '1px solid var(--border-glass)',
                padding: '6px',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-card)',
                width: 'fit-content',
              }}
            >
              <button
                type="button"
                onClick={() => setAtrSubTab('course-atr')}
                style={{
                  padding: '8px 18px',
                  borderRadius: 'var(--radius-sm)',
                  border: atrSubTab === 'course-atr' ? '1px solid var(--border-subtle)' : '1px solid transparent',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  background: atrSubTab === 'course-atr' ? 'var(--brand-subtle)' : 'transparent',
                  color: atrSubTab === 'course-atr' ? 'var(--brand-primary)' : 'var(--text-muted)',
                  fontFamily: 'inherit',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.15s ease',
                }}
              >
                <FileText size={14} /> 1. Course ATR
              </button>

              <button
                type="button"
                onClick={() => setAtrSubTab('programme-atr')}
                style={{
                  padding: '8px 18px',
                  borderRadius: 'var(--radius-sm)',
                  border: atrSubTab === 'programme-atr' ? '1px solid var(--border-subtle)' : '1px solid transparent',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  background: atrSubTab === 'programme-atr' ? 'var(--brand-subtle)' : 'transparent',
                  color: atrSubTab === 'programme-atr' ? 'var(--brand-primary)' : 'var(--text-muted)',
                  fontFamily: 'inherit',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.15s ease',
                }}
              >
                <Layers size={14} /> 2. Programme ATR
              </button>
            </div>
          )}

          {/* ATR SUB-TAB 1: COURSE ATR (For Course Coordinator, or when course-atr selected) */}
          {(isCourseCoordinator || atrSubTab === 'course-atr') && (
            <CourseATR
              hideFooter={true}
              hideHeader={false}
              readOnly
              courseId={isCourseCoordinator ? selectedCourseOffering?.id : undefined}
              batchId={effectiveBatchId}
              showAssignedCourseSelector={false}
              showCourseSelector={false}
              showHeaderActions={false}
              assignedOfferings={assignedOfferings}
              selectorDisabled={!batchId}
              onSelectOffering={(offeringId) => {
                const offering = assignedOfferings.find((item) => String(item.id) === String(offeringId));
                if (offering) selectCourseOffering(offering);
              }}
            />
          )}

          {/* ATR SUB-TAB 2: PROGRAMME ATR (Only for Programme Coordinator, HOD, Director) */}
          {!isCourseCoordinator && atrSubTab === 'programme-atr' && (
            <ProgrammeATR
              readOnly
              hideFooter={true}
              hideHeader={false}
              showBatchSelector={false}
              showHeaderActions={false}
              programmeId={currentProgramme.id}
              courseId={currentCourseObj.id}
              batchId={currentBatchObj?.id}
              useBatchApprovalWorkspace
            />
          )}

        </div>
      )}

      {/* ── IQAC AUTHENTICATE REPORT MODAL ──────────────────────────────────── */}
      {showAuthModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="print:hidden"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            display: 'grid',
            placeItems: 'center',
            padding: '20px',
          }}
        >
          <div
            style={{
              width: 'min(100%, 620px)',
              maxHeight: '90vh',
              overflowY: 'auto',
              background: 'var(--surface-card)',
              borderRadius: '16px',
              boxShadow: 'var(--shadow-xl)',
              border: '1px solid var(--border-glass)',
              backdropFilter: 'var(--glass-blur)',
              WebkitBackdropFilter: 'var(--glass-webkit-blur)',
              padding: '24px 28px',
            }}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '10px',
                    background: '#eef2ff',
                    color: '#4f46e5',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <ShieldCheck size={24} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0f172a' }}>
                    IQAC Report Authentication
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: '#64748b' }}>
                    Institutional quality sign-off & NBA compliance certification
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                style={{
                  border: 'none',
                  background: '#f1f5f9',
                  color: '#64748b',
                  borderRadius: '8px',
                  width: '32px',
                  height: '32px',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Tabs (Sign-off vs Verify Artifact) */}
            <div
              style={{
                display: 'flex',
                gap: '8px',
                background: '#f8fafc',
                padding: '4px',
                borderRadius: '8px',
                border: '1px solid #e2e8f0',
                marginBottom: '18px',
              }}
            >
              <button
                type="button"
                onClick={() => setAuthModalTab('sign')}
                style={{
                  flex: 1,
                  padding: '7px 12px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  background: authModalTab === 'sign' ? '#ffffff' : 'transparent',
                  color: authModalTab === 'sign' ? '#4f46e5' : '#64748b',
                  boxShadow: authModalTab === 'sign' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  fontFamily: 'inherit',
                }}
              >
                <Award size={14} /> Institutional Certification & Stamp
              </button>
              <button
                type="button"
                onClick={() => setAuthModalTab('verify')}
                style={{
                  flex: 1,
                  padding: '7px 12px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  background: authModalTab === 'verify' ? '#ffffff' : 'transparent',
                  color: authModalTab === 'verify' ? '#4f46e5' : '#64748b',
                  boxShadow: authModalTab === 'verify' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  fontFamily: 'inherit',
                }}
              >
                <FileCheck2 size={14} /> Artifact Integrity Verification
              </button>
            </div>

            {/* Report Context Card */}
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '12px 16px',
                marginBottom: '18px',
                fontSize: '12.5px',
              }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', rowGap: '6px', columnGap: '12px' }}>
                <span style={{ color: '#64748b', fontWeight: '600' }}>Target Report:</span>
                <span style={{ color: '#0f172a', fontWeight: '700' }}>{currentReportTitle}</span>

                <span style={{ color: '#64748b', fontWeight: '600' }}>School:</span>
                <span style={{ color: '#0f172a', fontWeight: '600' }}>
                  {selectedSchool?.name || (isIqac ? 'All Schools / Institutional' : 'University Wide')}
                </span>

                <span style={{ color: '#64748b', fontWeight: '600' }}>Programme:</span>
                <span style={{ color: '#0f172a', fontWeight: '600' }}>
                  {currentProgramme?.name ? `${currentProgramme.code} — ${currentProgramme.name}` : '—'}
                </span>

                <span style={{ color: '#64748b', fontWeight: '600' }}>Batch:</span>
                <span style={{ color: '#0f172a', fontWeight: '600' }}>{currentBatchName}</span>

                {currentCourseObj?.code && (
                  <>
                    <span style={{ color: '#64748b', fontWeight: '600' }}>Course:</span>
                    <span style={{ color: '#4f46e5', fontWeight: '700' }}>
                      {currentCourseObj.code} — {currentCourseObj.name}
                    </span>
                  </>
                )}

                <span style={{ color: '#64748b', fontWeight: '600' }}>Auditor / Lead:</span>
                <span style={{ color: '#0f172a', fontWeight: '600' }}>
                  {user?.name || user?.email || 'IQAC Director'}
                </span>
              </div>
            </div>

            {/* TAB 1: INSTITUTIONAL SIGN-OFF & CERTIFICATION */}
            {authModalTab === 'sign' && (
              <div>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '800', color: '#334155', marginBottom: '6px' }}>
                    IQAC Authentication Remarks & Compliance Findings
                  </label>
                  <textarea
                    rows={4}
                    value={authRemarks}
                    onChange={(e) => setAuthRemarks(e.target.value)}
                    placeholder="Enter observations, evidence validation notes, and compliance statement..."
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      fontSize: '12.5px',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      fontFamily: 'inherit',
                      lineHeight: '1.45',
                      outline: 'none',
                    }}
                  />
                  <p style={{ margin: '4px 0 0', fontSize: '11px', color: '#64748b' }}>
                    Remarks will be inscribed on the official report record and verified certification banner.
                  </p>
                </div>

                {authRecord && (
                  <div
                    style={{
                      background: '#ecfdf5',
                      border: '1px solid #a7f3d0',
                      borderRadius: '8px',
                      padding: '10px 14px',
                      marginBottom: '16px',
                      fontSize: '12px',
                      color: '#065f46',
                    }}
                  >
                    <strong>Currently Certified:</strong> ID{' '}
                    <span style={{ fontFamily: 'monospace', fontWeight: '800' }}>{authRecord.certificateId}</span> on{' '}
                    {new Date(authRecord.authenticatedAt).toLocaleDateString()}. Re-authenticating will issue an updated institutional timestamp.
                  </div>
                )}

                {authSuccessMsg && (
                  <div
                    style={{
                      background: '#ecfdf5',
                      border: '1px solid #10b981',
                      borderRadius: '8px',
                      padding: '12px',
                      marginBottom: '16px',
                      color: '#047857',
                      fontSize: '12.5px',
                      fontWeight: '700',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <CheckCircle2 size={16} /> {authSuccessMsg}
                  </div>
                )}

                {authErrorMsg && (
                  <div
                    style={{
                      background: '#fef2f2',
                      border: '1px solid #f87171',
                      borderRadius: '8px',
                      padding: '12px',
                      marginBottom: '16px',
                      color: '#b91c1c',
                      fontSize: '12.5px',
                      fontWeight: '700',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <AlertCircle size={16} /> {authErrorMsg}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
                  <button
                    type="button"
                    onClick={() => setShowAuthModal(false)}
                    style={{
                      padding: '9px 18px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-glass)',
                      background: 'var(--surface-card)',
                      color: 'var(--text-secondary)',
                      fontSize: '13px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={authSubmitting}
                    onClick={handleAuthenticateReport}
                    style={{
                      padding: '9px 20px',
                      borderRadius: '8px',
                      border: 'none',
                      background: 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)',
                      color: '#ffffff',
                      fontSize: '13px',
                      fontWeight: '700',
                      cursor: authSubmitting ? 'not-allowed' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontFamily: 'inherit',
                      boxShadow: '0 2px 6px rgba(79, 70, 229, 0.3)',
                    }}
                  >
                    <ShieldCheck size={16} />
                    {authSubmitting ? 'Certifying & Sealing…' : 'Authenticate & Certify Report'}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: ARTIFACT INTEGRITY VERIFICATION */}
            {authModalTab === 'verify' && (
              <div>
                <div style={{ padding: '14px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', marginBottom: '16px' }}>
                  <p style={{ margin: '0 0 10px', fontSize: '12.5px', color: '#334155', lineHeight: '1.45' }}>
                    Upload an exported PDF or Excel document to verify that its cryptographic SHA-256 hash matches the authoritative record generated by the server.
                  </p>
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '9px 18px',
                      borderRadius: '8px',
                      background: '#4f46e5',
                      color: '#ffffff',
                      fontSize: '13px',
                      fontWeight: '700',
                      cursor: verifyingFile ? 'wait' : 'pointer',
                      fontFamily: 'inherit',
                    }}
                  >
                    <Upload size={15} /> {verifyingFile ? 'Validating Hash…' : 'Select Exported Report File'}
                    <input
                      type="file"
                      accept=".pdf,.xlsx,.xls"
                      disabled={verifyingFile}
                      onChange={handleVerifyFile}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>

                {fileVerificationResult && (
                  <div
                    style={{
                      background: fileVerificationResult.state === 'valid' ? '#ecfdf5' : '#fef2f2',
                      border: `1.5px solid ${fileVerificationResult.state === 'valid' ? '#10b981' : '#ef4444'}`,
                      borderRadius: '10px',
                      padding: '14px 16px',
                      marginBottom: '16px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                    }}
                  >
                    {fileVerificationResult.state === 'valid' ? (
                      <CheckCircle2 size={22} style={{ color: '#059669', flexShrink: 0 }} />
                    ) : (
                      <AlertCircle size={22} style={{ color: '#dc2626', flexShrink: 0 }} />
                    )}
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: '800', color: fileVerificationResult.state === 'valid' ? '#065f46' : '#991b1b' }}>
                        {fileVerificationResult.state === 'valid' ? 'Official Integrity Verified' : 'Verification Unsuccessful'}
                      </div>
                      <div style={{ fontSize: '12px', color: '#334155', marginTop: '2px' }}>
                        {fileVerificationResult.message}
                      </div>
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px' }}>
                  <button
                    type="button"
                    onClick={() => setShowAuthModal(false)}
                    style={{
                      padding: '9px 18px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-glass)',
                      background: 'var(--surface-card)',
                      color: 'var(--text-secondary)',
                      fontSize: '13px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                    }}
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
