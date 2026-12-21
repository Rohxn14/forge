import { api } from '../api/client';
import { challengeEngine, localDateKey } from '../engine/challenge';
import { studyDomain } from '../domains/study';
import { elapsedOf, listTimers, pauseTimer, readTimer, useTimersTick, writeTimer } from './useTimer';
import type { TimerSegment } from './useTimer';

/**
 * Study keeps one timer per category (`study:<categoryId>`). Up to 4 can be
 * active or paused at once, and only one may be running. A timer that runs for
 * 2 hours without a pause is paused automatically, and a timer left paused past
 * the end of its day is saved as a session for that day and cleared.
 */

const PREFIX = 'study:';
const ROLLOVER_LOCK_KEY = 'forge.timer.rollover-lock';
const ROLLOVER_LOCK_MS = 30_000;
export const STUDY_SESSIONS_CHANGED = 'forge-study-sessions';

export const studyTimerName = (categoryId: string) => `${PREFIX}${categoryId}`;

/** Continuous running time after which a timer is assumed forgotten and paused. */
export const STUDY_RUN_CAP_MS = 2 * 60 * 60 * 1000;

/** Max concurrent active/paused study timers shown and allowed at once. */
export const MAX_ACTIVE_STUDY_TIMERS = 4;

/**
 * Pause every timer that has run for STUDY_RUN_CAP_MS without a break. The pause
 * is backdated to the moment it hit the cap, so time past the cap is never
 * counted, even if the app was closed. Returns the category names paused.
 */
export function enforceRunCap(now = Date.now()): string[] {
  const capped: string[] = [];
  for (const { name, timer } of listTimers(PREFIX)) {
    if (!timer.startedAt || now - timer.startedAt < STUDY_RUN_CAP_MS) continue;
    if (pauseTimer(name, STUDY_RUN_CAP_MS)) {
      capped.push(timer.meta.categoryName ?? 'Study');
    }
  }
  return capped;
}

export interface ActiveStudyTimer {
  name: string;
  categoryId: string;
  categoryName: string;
  subTopic: string;
  planned: string;
  running: boolean;
  /** Paused by the 2-hour cap rather than by the user */
  autoPaused: boolean;
  elapsedMs: number;
  /** Closed run intervals already completed in this timer */
  segments: TimerSegment[];
  /** Start epoch ms of the active running segment, or null if paused */
  startedAt: number | null;
  /** Epoch ms when the very first segment began (used for stable UI ordering) */
  firstStartedAt: number;
  /** Local calendar date ("YYYY-MM-DD") of last activity */
  dateKey: string;
}

export function listStudyTimers(): ActiveStudyTimer[] {
  return listTimers(PREFIX).map(({ name, timer }) => ({
    name,
    categoryId: name.slice(PREFIX.length),
    categoryName: timer.meta.categoryName ?? 'Study',
    subTopic: timer.meta.subTopic ?? '',
    planned: timer.meta.planned ?? '',
    running: !!timer.startedAt,
    autoPaused: !timer.startedAt && timer.meta.autoPaused === '1',
    elapsedMs: elapsedOf(timer),
    segments: Array.isArray(timer.segments) ? timer.segments : [],
    startedAt: timer.startedAt ?? null,
    firstStartedAt: timer.firstStartedAt,
    dateKey: localDateKey(timer.startedAt ? Date.now() : (timer.pausedAt ?? timer.firstStartedAt)),
  }));
}

/** Live list of study timers; re-renders on changes and while one is running. */
export function useStudyTimers(): ActiveStudyTimer[] {
  const timers = listStudyTimers();
  useTimersTick(timers.some(t => t.running));
  return timers;
}

/** Earlier versions kept a single timer under `study`; move it to its category's slot without dropping data. */
function migrateLegacyTimer() {
  const legacy = readTimer('study');
  if (!legacy) return;
  const id = legacy.meta.categoryId;
  if (!id) return;
  if (!readTimer(studyTimerName(id))) {
    writeTimer(studyTimerName(id), legacy);
    writeTimer('study', null);
  }
}

async function markStudyDone(dateKey: string) {
  const day = (await api.getDay(dateKey)) ?? challengeEngine.createEmptyDay(dateKey);
  await api.saveDay(challengeEngine.completeTask(day, 'study'));
}

let rolling = false;
const tabToken = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

function acquireRolloverLock(): boolean {
  try {
    const raw = localStorage.getItem(ROLLOVER_LOCK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { token?: string; expiresAt?: number };
      if (parsed.token !== tabToken && typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now()) {
        return false;
      }
    }
    localStorage.setItem(ROLLOVER_LOCK_KEY, JSON.stringify({ token: tabToken, expiresAt: Date.now() + ROLLOVER_LOCK_MS }));
    const confirm = JSON.parse(localStorage.getItem(ROLLOVER_LOCK_KEY) ?? '{}') as { token?: string };
    return confirm.token === tabToken;
  } catch {
    return true;
  }
}

function releaseRolloverLock() {
  try {
    const raw = localStorage.getItem(ROLLOVER_LOCK_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { token?: string };
    if (parsed.token === tabToken) localStorage.removeItem(ROLLOVER_LOCK_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Save every timer that was left paused on an earlier day, dated to when it was
 * paused, and tick that day's study task. Running timers are left alone.
 * Uses a cross-tab lock and snapshot check so concurrent actions don't duplicate
 * or delete newly resumed timers.
 */
export async function rolloverPausedStudyTimers(): Promise<{ categoryName: string; durationSec: number; date: string }[]> {
  if (rolling || !acquireRolloverLock()) return [];
  rolling = true;
  const saved: { categoryName: string; durationSec: number; date: string }[] = [];
  try {
    migrateLegacyTimer();
    enforceRunCap();
    const today = challengeEngine.getTodayKey();

    for (const { name, timer } of listTimers(PREFIX)) {
      if (timer.startedAt) continue;
      const pausedAt = timer.pausedAt ?? timer.firstStartedAt;
      if (!Number.isFinite(pausedAt)) continue;
      const dateKey = localDateKey(pausedAt);
      if (dateKey >= today) continue;

      const durationSec = Math.round(timer.accumulatedMs / 1000);
      if (durationSec > 0) {
        const categoryName = timer.meta.categoryName ?? 'Study';
        await studyDomain.logSession({
          category: { id: name.slice(PREFIX.length), name: categoryName },
          durationSec,
          subTopic: timer.meta.subTopic ?? '',
          details: timer.meta.planned ?? '',
          planned: timer.meta.planned ?? '',
          startedAt: timer.firstStartedAt,
          segments: Array.isArray(timer.segments) ? timer.segments : undefined,
          timestamp: new Date(pausedAt).toISOString(),
          autoSaved: true,
        });

        // Clear only if the timer wasn't resumed or edited while saving.
        const current = readTimer(name);
        if (
          current &&
          !current.startedAt &&
          current.firstStartedAt === timer.firstStartedAt &&
          current.pausedAt === timer.pausedAt &&
          current.accumulatedMs === timer.accumulatedMs
        ) {
          writeTimer(name, null);
        }

        // Best-effort task mark so a day-API hiccup never causes duplicate session logs on retry.
        try {
          await markStudyDone(dateKey);
        } catch (err) {
          console.error('Could not mark rolled-over study day complete:', err);
        }
        saved.push({ categoryName, durationSec, date: dateKey });
      } else {
        writeTimer(name, null);
      }
    }
  } finally {
    rolling = false;
    releaseRolloverLock();
  }
  if (saved.length) window.dispatchEvent(new Event(STUDY_SESSIONS_CHANGED));
  return saved;
}

export type StartStudyTimerResult = 'started' | 'resumed' | 'limit';

/**
 * Start a timer for a category (or resume it without losing time/segments if it
 * already has an active or paused slot). Pauses any other running study timer,
 * capping its run at STUDY_RUN_CAP_MS.
 */
export function startStudyTimer(
  category: { id: string; name: string },
  planned = '',
  subTopic = '',
): StartStudyTimerResult {
  const existing = listTimers(PREFIX);
  const targetName = studyTimerName(category.id);
  const targetExisting = readTimer(targetName);

  if (!targetExisting && existing.length >= MAX_ACTIVE_STUDY_TIMERS) {
    return 'limit';
  }

  for (const { name, timer } of existing) {
    if (name !== targetName && timer.startedAt) {
      pauseTimer(name, STUDY_RUN_CAP_MS);
    }
  }

  if (targetExisting) {
    if (!targetExisting.startedAt) {
      const meta = { ...targetExisting.meta };
      delete meta.autoPaused;
      writeTimer(targetName, { ...targetExisting, startedAt: Date.now(), pausedAt: null, meta });
    }
    return 'resumed';
  }

  const now = Date.now();
  writeTimer(targetName, {
    accumulatedMs: 0,
    startedAt: now,
    firstStartedAt: now,
    pausedAt: null,
    segments: [],
    meta: {
      categoryId: category.id,
      categoryName: category.name,
      planned,
      ...(subTopic ? { subTopic } : {}),
    },
  });
  return 'started';
}

/** Resume a paused study timer by name, pausing any other currently running study timer. */
export function resumeStudyTimer(name: string) {
  const target = readTimer(name);
  if (!target || target.startedAt) return;
  for (const { name: otherName, timer } of listTimers(PREFIX)) {
    if (otherName !== name && timer.startedAt) {
      pauseTimer(otherName, STUDY_RUN_CAP_MS);
    }
  }
  const meta = { ...target.meta };
  delete meta.autoPaused;
  writeTimer(name, { ...target, startedAt: Date.now(), pausedAt: null, meta });
}
