import { create } from 'zustand';
import { api } from '../api/client';
import { challengeEngine } from '../engine/challenge';
import type { DayData, TaskName } from '../engine/challenge';

export interface NavSnapshot {
  screen: string;
  reviewFocus: string | null;
  studyAnalyticsOrigin: 'analytics' | 'study';
  studyAnalyticsCategoryId: string | null;
  studyFocusCategoryId: string | null;
}

interface ForgeState {
  // Challenge data
  challengeStartDate: string | null;
  identity: {
    name: string;
    statement: string;
    principles: string;
  } | null;
  currentDay: DayData | null;
  
  // UI state
  currentScreen: string;
  navHistory: NavSnapshot[];
  browserDepth: number;
  isLoading: boolean;
  /** Review the Reviews screen should open (a review id), or null for the list */
  reviewFocus: string | null;
  /** Origin & optional category filter when opening the Study Analytics dashboard */
  studyAnalyticsOrigin: 'analytics' | 'study';
  studyAnalyticsCategoryId: string | null;
  /** Optional category to jump directly into on the Study screen */
  studyFocusCategoryId: string | null;
  studyFocusSeq: number;

  // Toast notification
  toast: {
    message: string;
    type: 'success' | 'error' | 'info';
  } | null;

  // Themed confirmation dialog (replaces window.confirm)
  confirmDialog: (ConfirmOptions & { resolve: (ok: boolean) => void }) | null;

  // Actions
  initializeChallenge: (name: string, statement: string, principles: string) => Promise<void>;
  loadChallenge: () => Promise<void>;
  updateIdentity: (name: string, statement: string, principles: string) => Promise<void>;
  loadToday: () => Promise<void>;
  completeTask: (taskName: TaskName) => Promise<void>;
  saveReflection: (text: string) => Promise<void>;
  setScreen: (screen: string) => void;
  goBack: () => void;
  popFromHistory: () => void;
  openReview: (id?: string) => void;
  openStudyAnalytics: (origin: 'analytics' | 'study', categoryId?: string | null) => void;
  openStudyCategory: (categoryId?: string | null) => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  hideToast: () => void;
  /** Opens the themed confirm dialog; resolves true if the user confirms. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  closeConfirm: (ok: boolean) => void;
}

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  /** Destructive actions get a red confirm button */
  danger?: boolean;
}

function snapshotOf(state: ForgeState): NavSnapshot {
  return {
    screen: state.currentScreen,
    reviewFocus: state.reviewFocus,
    studyAnalyticsOrigin: state.studyAnalyticsOrigin,
    studyAnalyticsCategoryId: state.studyAnalyticsCategoryId,
    studyFocusCategoryId: state.studyFocusCategoryId,
  };
}

function pushHistory(state: ForgeState): NavSnapshot[] {
  if (state.currentScreen === 'loading' || state.currentScreen === 'identity') {
    return state.navHistory;
  }
  return [...state.navHistory.slice(-49), snapshotOf(state)];
}

function pushBrowserState(screen: string) {
  try {
    window.history.pushState({ forgeNav: true, screen }, '', `#${screen}`);
  } catch {
    // Ignore history errors in restricted contexts
  }
}

export const useForgeStore = create<ForgeState>((set, get) => ({
  challengeStartDate: null,
  identity: null,
  currentDay: null,
  currentScreen: 'loading',
  navHistory: [],
  browserDepth: 0,
  isLoading: false,
  reviewFocus: null,
  studyAnalyticsOrigin: 'analytics',
  studyAnalyticsCategoryId: null,
  studyFocusCategoryId: null,
  studyFocusSeq: 0,
  toast: null,
  confirmDialog: null,

  initializeChallenge: async (name, statement, principles) => {
    const startDate = challengeEngine.getTodayKey();
    
    await api.createChallenge({
      startDate,
      identityName: name,
      identityStatement: statement,
      identityPrinciples: principles,
    });

    set({
      challengeStartDate: startDate,
      identity: { name, statement, principles },
      currentScreen: 'home',
    });

    await get().loadToday();
  },

  loadChallenge: async () => {
    const challenge = await api.getChallenge();
    
    if (challenge) {
      set({
        challengeStartDate: challenge.startDate,
        identity: {
          name: challenge.identityName,
          statement: challenge.identityStatement,
          principles: challenge.identityPrinciples,
        },
        currentScreen: 'home',
      });
      await get().loadToday();
    } else {
      set({ currentScreen: 'identity' });
    }
  },

  updateIdentity: async (name, statement, principles) => {
    await api.updateIdentity({
      identityName: name,
      identityStatement: statement,
      identityPrinciples: principles,
    });
    set({ identity: { name, statement, principles } });
  },

  loadToday: async () => {
    const todayKey = challengeEngine.getTodayKey();
    let day = await api.getDay(todayKey);

    if (!day) {
      day = challengeEngine.createEmptyDay(todayKey);
      await api.saveDay(day);
    } else {
      // The task list can change between versions; keep the stored flag in step.
      const completed = challengeEngine.checkDayCompletion(day);
      if (completed !== day.completed) {
        day = { ...day, completed };
        await api.saveDay(day);
      }
    }

    set({ currentDay: day });
  },

  completeTask: async (taskName) => {
    const { currentDay } = get();
    if (!currentDay) return;

    const updated = challengeEngine.completeTask(currentDay, taskName);
    await api.saveDay(updated);
    set({ currentDay: updated });
  },

  saveReflection: async (text) => {
    const { currentDay } = get();
    if (!currentDay) return;

    const updated = challengeEngine.saveReflection(currentDay, text);
    await api.saveDay(updated);
    set({ currentDay: updated });
  },

  setScreen: (screen) => {
    const state = get();
    if (state.currentScreen === screen && state.reviewFocus === null && state.studyFocusCategoryId === null) {
      return;
    }
    const nextHistory = pushHistory(state);
    const didPush = nextHistory.length > state.navHistory.length;
    if (didPush) pushBrowserState(screen);
    set({
      currentScreen: screen,
      navHistory: nextHistory,
      browserDepth: didPush ? state.browserDepth + 1 : state.browserDepth,
      reviewFocus: null,
      studyFocusCategoryId: null,
    });
  },
  popFromHistory: () => set(state => {
    const prev = state.navHistory[state.navHistory.length - 1];
    const nextDepth = Math.max(0, state.browserDepth - 1);
    if (!prev) {
      if (state.currentScreen === 'home') return { ...state, browserDepth: nextDepth };
      return { currentScreen: 'home', browserDepth: nextDepth, reviewFocus: null, studyFocusCategoryId: null };
    }
    return {
      currentScreen: prev.screen,
      navHistory: state.navHistory.slice(0, -1),
      browserDepth: nextDepth,
      reviewFocus: prev.reviewFocus,
      studyAnalyticsOrigin: prev.studyAnalyticsOrigin,
      studyAnalyticsCategoryId: prev.studyAnalyticsCategoryId,
      studyFocusCategoryId: prev.studyFocusCategoryId,
    };
  }),
  goBack: () => {
    const { browserDepth, popFromHistory } = get();
    if (browserDepth > 0) {
      try {
        window.history.back();
        return;
      } catch {
        // Fallback to direct pop
      }
    }
    popFromHistory();
  },
  openReview: (id) => {
    const state = get();
    const nextFocus = id ?? null;
    if (state.currentScreen === 'reviews' && state.reviewFocus === nextFocus) return;
    // Returning from a single review to the Reviews list stays within Reviews.
    const shouldPush = !(state.currentScreen === 'reviews' && nextFocus === null);
    const nextHistory = shouldPush ? pushHistory(state) : state.navHistory;
    const didPush = nextHistory.length > state.navHistory.length;
    if (didPush) pushBrowserState('reviews');
    set({
      currentScreen: 'reviews',
      navHistory: nextHistory,
      browserDepth: didPush ? state.browserDepth + 1 : state.browserDepth,
      reviewFocus: nextFocus,
      studyFocusCategoryId: null,
    });
  },
  openStudyAnalytics: (origin, categoryId = null) => {
    const state = get();
    if (state.currentScreen === 'study-analytics' && state.studyAnalyticsCategoryId === categoryId) {
      return;
    }
    const nextHistory = pushHistory(state);
    const didPush = nextHistory.length > state.navHistory.length;
    if (didPush) pushBrowserState('study-analytics');
    set({
      currentScreen: 'study-analytics',
      navHistory: nextHistory,
      browserDepth: didPush ? state.browserDepth + 1 : state.browserDepth,
      studyAnalyticsOrigin: origin,
      studyAnalyticsCategoryId: categoryId,
      studyFocusCategoryId: null,
      reviewFocus: null,
    });
  },
  openStudyCategory: (categoryId = null) => {
    const state = get();
    const same = state.currentScreen === 'study' && state.studyFocusCategoryId === categoryId;
    const nextHistory = same ? state.navHistory : pushHistory(state);
    const didPush = nextHistory.length > state.navHistory.length;
    if (didPush) pushBrowserState('study');
    set({
      currentScreen: 'study',
      navHistory: nextHistory,
      browserDepth: didPush ? state.browserDepth + 1 : state.browserDepth,
      studyFocusCategoryId: categoryId,
      studyFocusSeq: state.studyFocusSeq + 1,
      reviewFocus: null,
    });
  },

  showToast: (message, type = 'success') => {
    set({ toast: { message, type } });
  },

  hideToast: () => {
    set({ toast: null });
  },

  confirm: (options) => new Promise<boolean>(resolve => {
    get().confirmDialog?.resolve(false);
    set({ confirmDialog: { ...options, resolve } });
  }),

  closeConfirm: (ok) => {
    get().confirmDialog?.resolve(ok);
    set({ confirmDialog: null });
  },
}));