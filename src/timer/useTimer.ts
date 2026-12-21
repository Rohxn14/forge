import { useCallback, useEffect, useState } from 'react';

/**
 * Stopwatch that survives navigation and page reloads. State lives in
 * localStorage under `forge.timer.<name>` and elapsed time is derived from
 * timestamps, so it keeps counting accurately while the tab is in the
 * background or the screen is closed.
 *
 * Every write fires a `forge-timers` window event so all mounted timers (and
 * the top-bar badge) re-read storage and stay in sync.
 */
export interface TimerSegment {
  start: string;
  end: string;
}

export interface StoredTimer {
  /** Time banked from earlier run segments (before the last pause) */
  accumulatedMs: number;
  /** Start of the current run segment, or null while paused */
  startedAt: number | null;
  /** When the very first segment began */
  firstStartedAt: number;
  /** When it was last paused (null while running) */
  pausedAt?: number | null;
  /** Closed run intervals recorded whenever the timer pauses, stops, switches, or auto-caps */
  segments?: TimerSegment[];
  /** Free-form info attached when the timer started (e.g. category, plan) */
  meta: Record<string, string>;
}

/** Appends the currently running segment up to `endMs` if valid. */
export function appendClosedSegment(t: StoredTimer, endMs: number): TimerSegment[] {
  const prev = Array.isArray(t.segments) ? t.segments : [];
  if (!t.startedAt || !Number.isFinite(endMs) || endMs <= t.startedAt) return prev;
  return [...prev, { start: new Date(t.startedAt).toISOString(), end: new Date(endMs).toISOString() }];
}

const PREFIX = 'forge.timer.';
export const TIMERS_CHANGED = 'forge-timers';

const keyFor = (name: string) => `${PREFIX}${name}`;

function sanitizeTimer(raw: unknown): StoredTimer | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const accumulatedMs =
    typeof obj.accumulatedMs === 'number' && Number.isFinite(obj.accumulatedMs) && obj.accumulatedMs >= 0
      ? obj.accumulatedMs
      : 0;
  const startedAt =
    typeof obj.startedAt === 'number' && Number.isFinite(obj.startedAt) && obj.startedAt > 0
      ? obj.startedAt
      : null;
  const pausedAt =
    typeof obj.pausedAt === 'number' && Number.isFinite(obj.pausedAt) && obj.pausedAt > 0
      ? obj.pausedAt
      : null;
  const segments: TimerSegment[] = Array.isArray(obj.segments)
    ? obj.segments.filter((s): s is TimerSegment => {
        if (!s || typeof s !== 'object') return false;
        const st = Date.parse(String((s as TimerSegment).start));
        const en = Date.parse(String((s as TimerSegment).end));
        return Number.isFinite(st) && Number.isFinite(en) && en > st;
      })
    : [];
  const firstSegStart = segments.length > 0 ? Date.parse(segments[0].start) : null;
  const firstStartedAt =
    typeof obj.firstStartedAt === 'number' && Number.isFinite(obj.firstStartedAt) && obj.firstStartedAt > 0
      ? obj.firstStartedAt
      : (firstSegStart ?? pausedAt ?? startedAt ?? Date.now());
  const meta: Record<string, string> = {};
  if (obj.meta && typeof obj.meta === 'object' && !Array.isArray(obj.meta)) {
    for (const [k, v] of Object.entries(obj.meta as Record<string, unknown>)) {
      if (v !== undefined && v !== null) meta[k] = String(v);
    }
  }
  return { accumulatedMs, startedAt, firstStartedAt, pausedAt, segments, meta };
}

export function readTimer(name: string): StoredTimer | null {
  try {
    const raw = localStorage.getItem(keyFor(name));
    if (!raw) return null;
    return sanitizeTimer(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeTimer(name: string, value: StoredTimer | null) {
  try {
    if (value) localStorage.setItem(keyFor(name), JSON.stringify(value));
    else localStorage.removeItem(keyFor(name));
  } catch {
    /* storage unavailable: the timer still works until the page closes */
  }
  window.dispatchEvent(new Event(TIMERS_CHANGED));
}

/** All stored timers whose name starts with `namePrefix`. */
export function listTimers(namePrefix: string): { name: string; timer: StoredTimer }[] {
  const out: { name: string; timer: StoredTimer }[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(PREFIX + namePrefix)) continue;
      const name = key.slice(PREFIX.length);
      const timer = readTimer(name);
      if (timer) out.push({ name, timer });
    }
  } catch {
    /* storage unavailable */
  }
  return out;
}

/**
 * Pause a running timer, closing its current segment. When `maxRunMs` is set,
 * the segment end is capped at `startedAt + maxRunMs` so unattended sleep time
 * is never banked even if the housekeeping interval hasn't fired yet.
 */
export function pauseTimer(name: string, maxRunMs?: number): boolean {
  const t = readTimer(name);
  if (!t?.startedAt) return false;
  const now = Date.now();
  const capped = maxRunMs !== undefined && now - t.startedAt >= maxRunMs;
  const endMs = capped ? t.startedAt + maxRunMs : Math.max(t.startedAt, now);
  const segDelta = Math.max(0, endMs - t.startedAt);
  writeTimer(name, {
    ...t,
    accumulatedMs: t.accumulatedMs + segDelta,
    startedAt: null,
    pausedAt: endMs,
    segments: appendClosedSegment(t, endMs),
    meta: capped ? { ...t.meta, autoPaused: '1' } : t.meta,
  });
  return capped;
}

export function elapsedOf(t: StoredTimer | null, now = Date.now()): number {
  if (!t) return 0;
  return t.accumulatedMs + (t.startedAt ? Math.max(0, now - t.startedAt) : 0);
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** Re-render on any timer change, and every half second while `ticking`. */
export function useTimersTick(ticking: boolean) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick(n => n + 1);
    window.addEventListener(TIMERS_CHANGED, bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener(TIMERS_CHANGED, bump);
      window.removeEventListener('storage', bump);
    };
  }, []);
  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => setTick(n => n + 1), 500);
    return () => clearInterval(id);
  }, [ticking]);
}

export function useTimer(name: string) {
  const timer = readTimer(name);
  const running = !!timer?.startedAt;
  useTimersTick(running);

  const start = useCallback((meta: Record<string, string> = {}) => {
    const t = Date.now();
    writeTimer(name, { accumulatedMs: 0, startedAt: t, firstStartedAt: t, pausedAt: null, segments: [], meta });
  }, [name]);

  const pause = useCallback((maxRunMs?: number) => pauseTimer(name, maxRunMs), [name]);

  const resume = useCallback(() => {
    const t = readTimer(name);
    if (!t || t.startedAt) return;
    const meta = { ...t.meta };
    delete meta.autoPaused;
    writeTimer(name, { ...t, startedAt: Date.now(), pausedAt: null, meta });
  }, [name]);

  const reset = useCallback(() => writeTimer(name, null), [name]);

  return {
    active: timer !== null,
    running,
    elapsedMs: elapsedOf(timer),
    meta: timer?.meta ?? {},
    firstStartedAt: timer?.firstStartedAt ?? null,
    segments: Array.isArray(timer?.segments) ? timer.segments : [],
    currentSegmentStart: timer?.startedAt ?? null,
    start, pause, resume, reset,
  };
}
