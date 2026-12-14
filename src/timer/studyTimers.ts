import { api } from '../api/client';
import { challengeEngine, localDateKey } from '../engine/challenge';
import { studyDomain } from '../domains/study';
import { elapsedOf, listTimers, readTimer, useTimersTick, writeTimer } from './useTimer';

/**
 * Study keeps one timer per category (`study:<categoryId>`). Any number can be
 * paused at once, but only one may be running. A timer that runs for 2 hours
 * without a pause is paused automatically, and a timer left paused past the
 * end of its day is saved as a session for that day and cleared.
 */

const PREFIX = 'study:';
export const STUDY_SESSIONS_CHANGED = 'forge-study-sessions';

export const studyTimerName = (categoryId: string) => `${PREFIX}${categoryId}`;

/** Continuous running time after which a timer is assumed forgotten and paused. */
export const STUDY_RUN_CAP_MS = 2 * 60 * 60 * 1000;

/**
 * Pause every timer that has run for STUDY_RUN_CAP_MS without a break. The pause
 * is backdated to the moment it hit the cap, so time past the cap is never
 * counted, even if the app was closed. Returns the category names paused.
 */
export function enforceRunCap(now = Date.now()): string[] {
  const capped: string[] = [];
  for (const { name, timer } of listTimers(PREFIX)) {
    if (!timer.startedAt || now - timer.startedAt < STUDY_RUN_CAP_MS) continue;
    writeTimer(name, {
      ...timer,
      accumulatedMs: timer.accumulatedMs + STUDY_RUN_CAP_MS,
      startedAt: null,
      pausedAt: timer.startedAt + STUDY_RUN_CAP_MS,
      meta: { ...timer.meta, autoPaused: '1' },
    });
    capped.push(timer.meta.categoryName ?? 'Study');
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
    dateKey: localDateKey(timer.startedAt ? Date.now() : (timer.pausedAt ?? timer.firstStartedAt)),
  }));
}

/** Live list of study timers; re-renders on changes and while one is running. */
export function useStudyTimers(): ActiveStudyTimer[] {
  const timers = listStudyTimers();
  useTimersTick(timers.some(t => t.running));
  return timers;
}

/** Earlier versions kept a single timer under `study`; move it to its category's slot. */
function migrateLegacyTimer() {
  const legacy = readTimer('study');
  if (!legacy) return;
  const id = legacy.meta.categoryId;
  if (id && !readTimer(studyTimerName(id))) writeTimer(studyTimerName(id), legacy);
  writeTimer('study', null);
}

async function markStudyDone(dateKey: string) {
  const day = (await api.getDay(dateKey)) ?? challengeEngine.createEmptyDay(dateKey);
  await api.saveDay(challengeEngine.completeTask(day, 'study'));
}

let rolling = false;

/**
 * Save every timer that was left paused on an earlier day, dated to when it was
 * paused, and tick that day's study task. Running timers are left alone.
 * Returns what was saved so the caller can tell the user.
 */
export async function rolloverPausedStudyTimers(): Promise<{ categoryName: string; durationSec: number; date: string }[]> {
  if (rolling) return [];
  rolling = true;
  const saved: { categoryName: string; durationSec: number; date: string }[] = [];
  try {
    migrateLegacyTimer();
    // A timer left running overnight is first capped (backdated), then saved like any paused one.
    enforceRunCap();
    const today = challengeEngine.getTodayKey();

    for (const { name, timer } of listTimers(PREFIX)) {
      if (timer.startedAt) continue;
      const pausedAt = timer.pausedAt ?? timer.firstStartedAt;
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
          timestamp: new Date(pausedAt).toISOString(),
          autoSaved: true,
        });
        await markStudyDone(dateKey);
        saved.push({ categoryName, durationSec, date: dateKey });
      }
      writeTimer(name, null);
    }
  } finally {
    rolling = false;
  }
  if (saved.length) window.dispatchEvent(new Event(STUDY_SESSIONS_CHANGED));
  return saved;
}

/** Start a fresh timer for a category, pausing whichever study timer is running. */
export function startStudyTimer(category: { id: string; name: string }, planned = '') {
  for (const { name, timer } of listTimers(PREFIX)) {
    if (timer.startedAt) writeTimer(name, { ...timer, accumulatedMs: elapsedOf(timer), startedAt: null, pausedAt: Date.now() });
  }
  const now = Date.now();
  writeTimer(studyTimerName(category.id), {
    accumulatedMs: 0, startedAt: now, firstStartedAt: now, pausedAt: null,
    meta: { categoryId: category.id, categoryName: category.name, planned },
  });
}
