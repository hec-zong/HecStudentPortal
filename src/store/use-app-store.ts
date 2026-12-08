import { create } from 'zustand';
import { SessionExpiredError, isPortalTokenValid } from '@/lib/portal-session';
import {
  getKeycloakLogoutUrl,
  isJwtExpired,
  parseJwtPayload,
} from '@/lib/keycloak';
import type { StudentBootstrapData } from '@/types/portal';
import { portalService } from '@/services/portalService';
import studentPortalFixture from '@/mocks/student-portal-data.json';

export type AuthStatus = 'logged_out' | 'first_time' | 'returning';
export type ModalType = 'login' | 'track_lookup' | 'share_proof' | null;

interface AppState {
  sidebarOpen: boolean;
  toggleSidebar: () => void;

  // Session & Demo Mode State
  authStatus: AuthStatus;
  studentData: StudentBootstrapData | null;
  isLoadingBootstrap: boolean;
  activeModal: ModalType;
  journeyAgreementAccepted: boolean;

  // Actions
  hydrateSession: () => Promise<void>;
  setAuthStatus: (status: AuthStatus) => Promise<void>;
  loadStudentBootstrap: (
    forceType?: 'returning' | 'first_time'
  ) => Promise<void>;
  setActiveModal: (modal: ModalType) => void;
  setJourneyAgreementAccepted: (accepted: boolean) => void;
  loginAsFirstTime: () => Promise<void>;
  loginAsReturning: () => Promise<void>;
  logout: () => void;
  getSmartRoute: () => string;
}

export const useAppStore = create<AppState>((set, get) => ({
  sidebarOpen: true,
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),

  // Keep initial state identical on SSR and client to prevent hydration mismatches
  authStatus: 'logged_out',
  studentData: null,
  isLoadingBootstrap: false,
  activeModal: null,
  journeyAgreementAccepted: false,

  hydrateSession: async () => {
    if (typeof window === 'undefined') return;
    const token = localStorage.getItem('hec_student_token');
    if (!isPortalTokenValid(token)) {
      set({ authStatus: 'logged_out', studentData: null });
      return;
    }
    try {
      const cached = localStorage.getItem('hec_student_bootstrap_cache');
      if (cached) {
        set({
          authStatus: 'returning',
          studentData: JSON.parse(cached) as StudentBootstrapData,
        });
        return;
      }
    } catch {
      // ignore invalid cache
    }
    set({ authStatus: 'returning' });
    await get().loadStudentBootstrap('returning');
  },

  setAuthStatus: async (status: AuthStatus) => {
    set({ authStatus: status });
    if (status === 'logged_out') {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('hec_student_bootstrap_cache');
        localStorage.removeItem('hec_student_email_verified');
      }
      set({ studentData: null });
    } else {
      await get().loadStudentBootstrap(
        status === 'first_time' ? 'first_time' : 'returning'
      );
    }
  },

  loadStudentBootstrap: async (forceType?: 'returning' | 'first_time') => {
    set({ isLoadingBootstrap: true });
    try {
      const type =
        forceType ||
        (get().authStatus === 'first_time' ? 'first_time' : 'returning');
      const data = await portalService.getStudentBootstrap(type);
      if (typeof window !== 'undefined' && data) {
        try {
          localStorage.setItem(
            'hec_student_bootstrap_cache',
            JSON.stringify(data)
          );
          if (data.isEmailVerified !== undefined) {
            localStorage.setItem(
              'hec_student_email_verified',
              String(data.isEmailVerified)
            );
          }
        } catch {}
      }
      set({ studentData: data, isLoadingBootstrap: false });
    } catch (error) {
      if (error instanceof SessionExpiredError) {
        set({
          authStatus: 'logged_out',
          studentData: null,
          isLoadingBootstrap: false,
        });
        return;
      }
      // Phase 1 fallback when Laravel backend is not running: populate from Keycloak JWT claims
      const token =
        typeof window !== 'undefined'
          ? localStorage.getItem('hec_student_token')
          : null;
      const claims = token ? parseJwtPayload(token) : null;
      const base =
        studentPortalFixture.returningUserBootstrap as unknown as StudentBootstrapData;
      const fallbackData: StudentBootstrapData = {
        ...base,
        isEmailVerified: claims?.email_verified ?? false,
        student: {
          ...base.student,
          fullName:
            claims?.name || claims?.preferred_username || base.student.fullName,
          email: claims?.email || base.student.email,
        },
      };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(
            'hec_student_bootstrap_cache',
            JSON.stringify(fallbackData)
          );
        } catch {}
      }
      set({ studentData: fallbackData, isLoadingBootstrap: false });
    }
  },

  setActiveModal: (modal: ModalType) => set({ activeModal: modal }),

  setJourneyAgreementAccepted: (accepted: boolean) =>
    set({ journeyAgreementAccepted: accepted }),

  loginAsFirstTime: async () => {
    set({ authStatus: 'first_time', activeModal: null });
    await get().loadStudentBootstrap('first_time');
  },

  loginAsReturning: async () => {
    set({ authStatus: 'returning', activeModal: null });
    await get().loadStudentBootstrap('returning');
  },

  logout: () => {
    let logoutUrl: string | null = null;
    if (typeof window !== 'undefined') {
      const idTokenHint =
        sessionStorage.getItem('kc_student_id_token') || undefined;
      localStorage.removeItem('hec_student_token');
      localStorage.removeItem('hec_student_id');
      localStorage.removeItem('hec_student_email');
      localStorage.removeItem('hec_student_cnic');
      localStorage.removeItem('hec_student_bootstrap_cache');
      localStorage.removeItem('hec_student_email_verified');
      sessionStorage.removeItem('kc_student_refresh_token');
      sessionStorage.removeItem('kc_student_id_token');
      sessionStorage.removeItem('hec-applicant-portal:oidc');
      document.cookie = 'hec_student_token=; path=/; max-age=0; SameSite=Lax';
      const postLogoutRedirectUri =
        process.env.NEXT_PUBLIC_KEYCLOAK_POST_LOGOUT_REDIRECT_URI ||
        `${window.location.origin}/login?logged_out=1`;
      logoutUrl = getKeycloakLogoutUrl({
        idTokenHint,
        postLogoutRedirectUri,
      });
    }
    set({
      authStatus: 'logged_out',
      studentData: null,
      activeModal: null,
    });
    if (logoutUrl && typeof window !== 'undefined') {
      window.location.assign(logoutUrl);
    }
  },

  /**
   * Smart routing logic:
   * - First-Time Student (no prior submitted applications) -> /apply
   * - Returning Student (with existing applications) -> /dashboard
   * - Logged out -> /?action=login
   */
  getSmartRoute: () => {
    const { authStatus, studentData } = get();
    if (authStatus === 'logged_out') {
      return '/?login=true';
    }
    if (
      authStatus === 'first_time' ||
      (studentData && !studentData.hasSubmittedApplication)
    ) {
      return '/apply';
    }
    return '/dashboard';
  },
}));
