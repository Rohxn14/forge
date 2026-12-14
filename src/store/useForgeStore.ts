import { create } from 'zustand';
import { api } from '../api/client';
import { challengeEngine } from '../engine/challenge';
import type { DayData, TaskName } from '../engine/challenge';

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
  isLoading: boolean;
  /** Review the Reviews screen should open (a review id), or null for the list */
  reviewFocus: string | null;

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
  openReview: (id?: string) => void;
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

export const useForgeStore = create<ForgeState>((set, get) => ({
  challengeStartDate: null,
  identity: null,
  currentDay: null,
  currentScreen: 'loading',
  isLoading: false,
  reviewFocus: null,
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

  setScreen: (screen) => set({ currentScreen: screen, reviewFocus: null }),
  openReview: (id) => set({ currentScreen: 'reviews', reviewFocus: id ?? null }),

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