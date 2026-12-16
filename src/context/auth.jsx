import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useState,
} from 'react';

import apiClient, {
  clearApiAuthToken,
  setApiAuthToken,
  setApiTokenRefreshHandler,
} from '../api/client';

export const AuthContext = createContext(null);

/*
 * Backend-authoritative authentication.
 *
 * IMPORTANT:
 * - No simulated accounts
 * - No email aliases
 * - No hardcoded users
 * - No hardcoded department/programme values
 * - Profile switching is permitted only through the backend-issued
 *   scoped token returned by /auth/switch-role.
 *
 * The backend is the source of truth for:
 *   user
 *   role
 *   department
 *   programme
 *   school
 *   permissions
 */

const getRoleLabel = (role) => {
  switch (role) {
    case 'DIRECTOR':
      return 'School Director';

    case 'HOD':
      return 'Head of Department (HOD)';

    case 'PROGRAMME_COORDINATOR':
      return 'Programme Coordinator';

    case 'FACULTY':
    case 'COURSE_COORDINATOR':
      return 'Course Coordinator';

    case 'MODULE_COORDINATOR':
      return 'Module Coordinator';

    case 'IQAC':
      return 'IQAC';

    case 'TRUSTEE':
      return 'Trustee';

    case 'SCHOOL_PROGRAMME_COORDINATOR':
      return 'School Programme Coordinator';

    default:
      return role || 'User';
  }
};

const AUTH_SESSION_KEY = 'nba_auth_session';
const LAST_PROFILE_KEY_PREFIX = 'nba_last_profile:';

const lastProfileStorageKey = (userObj) => {
  const id = userObj?.id ?? userObj?.email ?? userObj?.username;
  return id ? `${LAST_PROFILE_KEY_PREFIX}${String(id).toLowerCase()}` : null;
};

const readLastProfile = (userObj) => {
  try {
    if (typeof localStorage === 'undefined') return null;
    const key = lastProfileStorageKey(userObj);
    if (!key) return null;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const saveLastProfile = (userObj, profile) => {
  try {
    if (typeof localStorage === 'undefined' || !profile?.role) return;
    const key = lastProfileStorageKey(userObj);
    if (!key) return;
    localStorage.setItem(
      key,
      JSON.stringify({
        role: profile.role,
        schoolId: profile.schoolId ?? null,
        departmentId: profile.departmentId ?? null,
        masterProgrammeId: profile.masterProgrammeId ?? null,
        programmeBatchId: profile.programmeBatchId ?? null,
      })
    );
  } catch {}
};

const matchesProfileScope = (userObj, profile) => {
  if (!userObj || !profile?.role) return false;
  return (
    String(userObj.role || '').toUpperCase() === String(profile.role).toUpperCase() &&
    String(userObj.schoolId ?? '') === String(profile.schoolId ?? '') &&
    String(userObj.departmentId ?? '') === String(profile.departmentId ?? '') &&
    String(userObj.masterProgrammeId ?? '') === String(profile.masterProgrammeId ?? '')
  );
};

const dashboardPathForRole = (role) => {
  switch (role) {
    case 'IQAC':
    case 'TRUSTEE': return '/admin/dashboard';
    case 'DIRECTOR': return '/director/dashboard';
    case 'SCHOOL_PROGRAMME_COORDINATOR': return '/school-programme-coordinator/dashboard';
    case 'HOD': return '/hod/dashboard';
    case 'PROGRAMME_COORDINATOR': return '/programme-coordinator/dashboard';
    case 'FACULTY':
    case 'COURSE_COORDINATOR': return '/course-coordinator/dashboard';
    default: return '/dashboard';
  }
};

const toAuthenticatedUser = (backendUser, fallbackEmail = null) => {
  if (!backendUser?.role) {
    return null;
  }

  const role = backendUser.role;

  return {
    id: backendUser.id,
    username: backendUser.username,
    name: backendUser.name ?? backendUser.username ?? null,
    email: backendUser.email ?? fallbackEmail,
    role,
    roleLabel: getRoleLabel(role),
    schoolId: backendUser.schoolId ?? backendUser.school_id ?? null,
    schoolName: backendUser.schoolName ?? backendUser.school_name ?? backendUser.school?.name ?? null,
    departmentId: backendUser.departmentId ?? backendUser.department_id ?? null,
    masterProgrammeId:
      backendUser.masterProgrammeId ??
      backendUser.programmeId ??
      backendUser.programme_id ??
      null,
    programmeBatchId:
      backendUser.programmeBatchId ??
      backendUser.batchId ??
      backendUser.programme_batch_id ??
      null,
    school: backendUser.school ?? null,
    department: backendUser.department ?? null,
    programme: backendUser.programme ?? null,
    isActive: backendUser.isActive ?? backendUser.is_active ?? true,
    schools: Array.isArray(backendUser.schools) ? backendUser.schools : [],
    schoolIds: Array.isArray(backendUser.schoolIds) ? backendUser.schoolIds : [],
    schoolNames: Array.isArray(backendUser.schoolNames) ? backendUser.schoolNames : [],
    assignments: Array.isArray(backendUser.assignments) ? backendUser.assignments : [],
    roles: Array.isArray(backendUser.roles) ? backendUser.roles : [role],
    ...(backendUser.hodEmail !== undefined ? { hodEmail: backendUser.hodEmail } : {}),
    ...(backendUser.coordinatorEmail !== undefined
      ? { coordinatorEmail: backendUser.coordinatorEmail }
      : {}),
  };
};

const readStoredSession = () => {
  try {
    let rawSession = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(AUTH_SESSION_KEY) : null;
    if (!rawSession && typeof localStorage !== 'undefined') {
      rawSession = localStorage.getItem(AUTH_SESSION_KEY);
    }
    return rawSession ? JSON.parse(rawSession) : null;
  } catch {
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(AUTH_SESSION_KEY);
    if (typeof localStorage !== 'undefined') localStorage.removeItem(AUTH_SESSION_KEY);
    return null;
  }
};

const persistSession = (accessToken, refreshToken, user) => {
  const sessionStr = JSON.stringify({ accessToken, refreshToken, user });
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(AUTH_SESSION_KEY, sessionStr);
      sessionStorage.setItem('authToken', accessToken);
      if (refreshToken) sessionStorage.setItem('refreshToken', refreshToken);
    }
  } catch {}
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUTH_SESSION_KEY, sessionStr);
      localStorage.setItem('authToken', accessToken);
      if (refreshToken) localStorage.setItem('refreshToken', refreshToken);
    }
  } catch {}
};

const clearStoredSession = () => {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
      sessionStorage.removeItem('authToken');
      sessionStorage.removeItem('refreshToken');
    }
  } catch {}
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(AUTH_SESSION_KEY);
      localStorage.removeItem('authToken');
      localStorage.removeItem('refreshToken');
    }
  } catch {}
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);

  const [role, setRole] = useState(null);

  const [token, setToken] = useState(null);

  const [availableProfiles, setAvailableProfiles] = useState([]);

  const [isLoadingProfiles, setIsLoadingProfiles] = useState(false);

  const [loading, setLoading] = useState(false);

  const [isRestoringSession, setIsRestoringSession] = useState(true);

  const loadAvailableProfiles = useCallback(async () => {
    setIsLoadingProfiles(true);
    try {
      const response = await apiClient.get('/auth/roles');
      const payload = response?.data ?? response;
      const data = payload?.data ?? payload;
      const profiles = Array.isArray(data?.profiles) ? data.profiles : [];
      setAvailableProfiles(profiles);
      return profiles;
    } catch (error) {
      // Profile switching is an enhancement. A failed discovery request must
      // never prevent an otherwise valid session from being used.
      console.warn('Unable to load available profiles:', error);
      setAvailableProfiles([]);
      return [];
    } finally {
      setIsLoadingProfiles(false);
    }
  }, []);

  /* -------------------------------------------------------------------- */
  /* Restore session after a browser refresh                              */
  /* -------------------------------------------------------------------- */

  useEffect(() => {
    let active = true;

    const restoreSession = () => {
      const storedSession = readStoredSession();
      const accessToken = storedSession?.accessToken;
      const restoredUser = toAuthenticatedUser(storedSession?.user);

      if (!accessToken || !restoredUser) {
        clearApiAuthToken();
        clearStoredSession();
        if (active) setIsRestoringSession(false);
        return;
      }

      setApiAuthToken(accessToken);

      if (active) {
        setToken(accessToken);
        setUser(restoredUser);
        setRole(restoredUser.role);
        setIsRestoringSession(false);
      }
      void loadAvailableProfiles();
    };

    restoreSession();

    return () => {
      active = false;
    };
  }, [loadAvailableProfiles]);

  /* -------------------------------------------------------------------- */
  /* Refresh an expired access token without interrupting the session     */
  /* -------------------------------------------------------------------- */

  useEffect(() => {
    const refreshAccessToken = async () => {
      const storedSession = readStoredSession();
      const refreshToken = storedSession?.refreshToken;
      const storedUser = toAuthenticatedUser(storedSession?.user);

      if (!refreshToken || !storedUser) return null;

      // Mark this request so the response interceptor does not recursively
      // attempt to refresh if the refresh token itself is invalid or expired.
      const response = await apiClient.post('/auth/refresh', { refreshToken }, { __skipAuthRefresh: true });
      const authData = response?.data ?? response;
      const nextAccessToken = authData?.accessToken ?? authData?.token ?? null;
      const nextRefreshToken = authData?.refreshToken ?? refreshToken;
      let finalAccessToken = nextAccessToken;
      let finalRefreshToken = nextRefreshToken;
      let finalUser = toAuthenticatedUser(authData?.user) ?? storedUser;

      if (!finalAccessToken) return null;

      setApiAuthToken(finalAccessToken);
      if (!matchesProfileScope(finalUser, storedUser)) {
        try {
          const switchRes = await apiClient.post('/auth/switch-role', {
            role: storedUser.role,
            departmentId: storedUser.departmentId ?? null,
            schoolId: storedUser.schoolId ?? null,
            masterProgrammeId: storedUser.masterProgrammeId ?? null,
            programmeBatchId: storedUser.programmeBatchId ?? null,
          });
          const switchData = switchRes?.data?.data ?? switchRes?.data ?? switchRes;
          const switchedToken = switchData?.accessToken ?? switchData?.token ?? null;
          const switchedUser = toAuthenticatedUser(switchData?.user, storedUser?.email ?? null);
          if (switchedToken && switchedUser) {
            finalAccessToken = switchedToken;
            finalRefreshToken = switchData?.refreshToken ?? finalRefreshToken;
            finalUser = switchedUser;
            setApiAuthToken(finalAccessToken);
          }
        } catch {
          // Keep refreshed session if profile re-switch is no longer permitted
        }
      }

      persistSession(finalAccessToken, finalRefreshToken, finalUser);
      setToken(finalAccessToken);
      setUser(finalUser);
      setRole(finalUser.role);
      return finalAccessToken;
    };

    setApiTokenRefreshHandler(refreshAccessToken);
    return () => setApiTokenRefreshHandler(null);
  }, []);

  useEffect(() => {
    const handleExpiredSession = () => {
      clearApiAuthToken();
      clearStoredSession();
      setToken(null);
      setUser(null);
      setRole(null);
      setAvailableProfiles([]);
    };

    window.addEventListener('nba-auth-expired', handleExpiredSession);
    return () => window.removeEventListener('nba-auth-expired', handleExpiredSession);
  }, []);

  /* -------------------------------------------------------------------- */
  /* Login                                                                */
  /* -------------------------------------------------------------------- */

  const login = async (
    email,
    password
  ) => {
    const trimmedEmail =
      (email || '').trim();

    if (!trimmedEmail || !password) {
      return {
        success: false,
        error:
          'Please provide both email and password.',
      };
    }

    setLoading(true);

    try {
      /*
       * Send exactly what the backend authentication API expects.
       *
       * Do not send fake username/email aliases.
       */
      const response =
        await apiClient.post(
          '/auth/login',
          {
            email: trimmedEmail,
            password,
          }
        );

      /*
       * Support the actual backend response envelope:
       *
       * {
       *   accessToken,
       *   refreshToken,
       *   user
       * }
       *
       * or:
       *
       * {
       *   data: {
       *     accessToken,
       *     user
       *   }
       * }
       */
      const authData =
        response?.data?.data ??
        response?.data ??
        response;

      const accessToken =
        authData?.accessToken ??
        authData?.token ??
        null;

      const refreshToken =
        authData?.refreshToken ??
        null;

      const backendUser =
        authData?.user ??
        authData?.userData ??
        null;

      if (!accessToken) {
        return {
          success: false,
          error:
            'Authentication response does not contain an access token.',
        };
      }

      if (!backendUser) {
        return {
          success: false,
          error:
            'Authentication response does not contain user information.',
        };
      }

      /*
       * NEVER manufacture organisational information.
       *
       * These values must come from the backend.
       */
      const userPayload = toAuthenticatedUser(backendUser, trimmedEmail);

      if (!userPayload) {
        return {
          success: false,
          error:
            'Authentication response does not contain a user role.',
        };
      }
      let finalAccessToken = accessToken;
      let finalRefreshToken = refreshToken;
      let finalUser = userPayload;

      setApiAuthToken(finalAccessToken);

      const savedProfile = readLastProfile(userPayload);
      if (savedProfile?.role && !matchesProfileScope(userPayload, savedProfile)) {
        try {
          const rolesRes = await apiClient.get('/auth/roles');
          const profilesList = rolesRes?.data?.data?.profiles ?? rolesRes?.data?.profiles ?? [];
          const matched = Array.isArray(profilesList)
            ? profilesList.find(
                (p) =>
                  String(p?.role || '').toUpperCase() === String(savedProfile.role).toUpperCase() &&
                  String(p?.schoolId ?? '') === String(savedProfile.schoolId ?? '') &&
                  String(p?.departmentId ?? '') === String(savedProfile.departmentId ?? '') &&
                  String(p?.masterProgrammeId ?? '') === String(savedProfile.masterProgrammeId ?? '')
              )
            : null;
          if (matched) {
            const switchRes = await apiClient.post('/auth/switch-role', {
              role: matched.role,
              departmentId: matched.departmentId ?? null,
              schoolId: matched.schoolId ?? null,
              masterProgrammeId: matched.masterProgrammeId ?? null,
              programmeBatchId: matched.programmeBatchId ?? savedProfile.programmeBatchId ?? null,
            });
            const switchData = switchRes?.data?.data ?? switchRes?.data ?? switchRes;
            const switchedToken = switchData?.accessToken ?? switchData?.token ?? null;
            const switchedUser = toAuthenticatedUser(switchData?.user, trimmedEmail);
            if (switchedToken && switchedUser) {
              finalAccessToken = switchedToken;
              finalRefreshToken = switchData?.refreshToken ?? finalRefreshToken;
              finalUser = switchedUser;
              setApiAuthToken(finalAccessToken);
            }
          }
        } catch {
          // Silently fall back to default login profile if restoring last profile fails
        }
      }

      const userRole = finalUser.role;

      /*
       * Keep the bearer token synchronized with the API client and retain the
       * authenticated backend user for this browser tab across refreshes.
       */
      persistSession(finalAccessToken, finalRefreshToken, finalUser);
      setToken(finalAccessToken);

      setUser(finalUser);

      setRole(userRole);

      void loadAvailableProfiles();

      /*
       * Determine destination strictly from the authenticated
       * backend role.
       */
      let targetPath;

      switch (userRole) {
        case 'DIRECTOR':
          targetPath =
            '/director/dashboard';
          break;

        case 'HOD':
          targetPath =
            '/hod/dashboard';
          break;

        case 'PROGRAMME_COORDINATOR':
          targetPath =
            '/programme-coordinator/dashboard';
          break;

        case 'FACULTY':
        case 'COURSE_COORDINATOR':
          targetPath =
            '/course-coordinator/dashboard';
          break;

        case 'SCHOOL_PROGRAMME_COORDINATOR':
          targetPath =
            '/school-programme-coordinator/dashboard';
          break;

        case 'IQAC':
        case 'TRUSTEE':
          targetPath =
            '/admin/dashboard';
          break;

        default:
          targetPath =
            '/dashboard';
      }

      return {
        success: true,

        user:
          userPayload,

        role:
          userRole,

        accessToken,

        refreshToken,

        targetPath,
      };
    } catch (error) {
      console.error(
        'Login error:',
        error
      );

      const errorMessage =
        error?.customMessage ??
        error?.response?.data?.message ??
        error?.response?.data?.error ??
        error?.message ??
        'Authentication failed. Please check your credentials.';

      /*
       * Do not create a user or role when authentication fails.
       */
      setUser(null);
      setRole(null);
      setToken(null);
      setAvailableProfiles([]);
      clearApiAuthToken();
      clearStoredSession();

      return {
        success: false,
        error: errorMessage,
      };
    } finally {
      setLoading(false);
    }
  };

  const switchProfile = async (profile) => {
    if (!profile?.role) {
      return { success: false, error: 'Select a valid profile.' };
    }

    setLoading(true);
    try {
      const response = await apiClient.post('/auth/switch-role', {
        role: profile.role,
        departmentId: profile.departmentId ?? null,
        schoolId: profile.schoolId ?? null,
        masterProgrammeId: profile.masterProgrammeId ?? null,
        programmeBatchId: profile.programmeBatchId ?? null,
      });
      const payload = response?.data ?? response;
      const data = payload?.data ?? payload;
      const nextAccessToken = data?.accessToken ?? data?.token ?? null;
      const nextRefreshToken = data?.refreshToken ?? null;
      const backendUser = data?.user ?? null;
      const nextUser = toAuthenticatedUser(
        backendUser ?? { ...user, role: profile.role },
        user?.email ?? null
      );

      if (!nextAccessToken || !nextUser) {
        return { success: false, error: 'The profile switch response is missing a token or user profile.' };
      }

      setApiAuthToken(nextAccessToken);
      persistSession(nextAccessToken, nextRefreshToken, nextUser);
      saveLastProfile(nextUser, {
        role: nextUser.role,
        schoolId: nextUser.schoolId ?? profile.schoolId ?? null,
        departmentId: nextUser.departmentId ?? profile.departmentId ?? null,
        masterProgrammeId: nextUser.masterProgrammeId ?? profile.masterProgrammeId ?? null,
        programmeBatchId: nextUser.programmeBatchId ?? profile.programmeBatchId ?? null,
      });
      setToken(nextAccessToken);
      setUser(nextUser);
      setRole(nextUser.role);
      void loadAvailableProfiles();

      try {
        window.dispatchEvent(
          new CustomEvent('nba-school-changed', {
            detail: {
              schoolId: nextUser.schoolId,
              role: nextUser.role,
              departmentId: nextUser.departmentId,
            },
          })
        );
      } catch {}

      return {
        success: true,
        user: nextUser,
        role: nextUser.role,
        targetPath: dashboardPathForRole(nextUser.role),
      };
    } catch (error) {
      return {
        success: false,
        error: error?.response?.data?.message ?? error?.response?.data?.error ?? error?.message ?? 'Unable to switch profile.',
      };
    } finally {
      setLoading(false);
    }
  };

  /* -------------------------------------------------------------------- */
  /* Logout                                                               */
  /* -------------------------------------------------------------------- */

  const logout = () => {
    // Start server-side invalidation while the bearer token is still attached,
    // but never let a slow/unavailable backend keep the user signed in here.
    try {
      void apiClient.post('/auth/logout').catch((error) => {
        console.warn('Backend logout request failed:', error);
      });
    } catch (error) {
      console.warn('Backend logout request could not be started:', error);
    } finally {
      // Clear the persisted session before navigating. Without this, a full
      // page reload at /login restores the previous user and appears to make
      // logout do nothing.
      clearApiAuthToken();
      clearStoredSession();
      sessionStorage.removeItem('authToken');
      sessionStorage.removeItem('refreshToken');
      sessionStorage.removeItem('admin_user');
      localStorage.removeItem('authToken');
      setToken(null);
      setUser(null);
      setRole(null);
      setAvailableProfiles([]);

      const isObe = typeof window !== 'undefined' && window.location.pathname.startsWith('/obe');
      window.location.replace(isObe ? '/obe/login' : '/login');
    }
  };

  /* -------------------------------------------------------------------- */
  /* Authentication State                                                 */
  /* -------------------------------------------------------------------- */

  const isAuthenticated =
    Boolean(
      user &&
      role &&
      token
    );

  /* -------------------------------------------------------------------- */
  /* Provider                                                              */
  /* -------------------------------------------------------------------- */

  return (
    <AuthContext.Provider
      value={{
        user,

        role,

        token,

        loading,

        availableProfiles,

        isLoadingProfiles,

        isRestoringSession,

        login,

        loadAvailableProfiles,

        switchProfile,

        logout,

        isAuthenticated,

        getRoleLabel,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/* ---------------------------------------------------------------------- */
/* Hook                                                                   */
/* ---------------------------------------------------------------------- */

export function useAuth() {
  const context =
    useContext(
      AuthContext
    );

  if (!context) {
    throw new Error(
      'useAuth must be used within an AuthProvider'
    );
  }

  return context;
}
