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
export interface StoredTimer {
  /** Time banked from earlier run segments (before the last pause) */
  accumulatedMs: number;
  /** Start of the current run segment, or null while paused */
  startedAt: number | null;
  /** When the very first segment began */
  firstStartedAt: number;
  /** When it was last paused (null while running) */
  pausedAt?: number | null;
  /** Free-form info attached when the timer started (e.g. category, plan) */
  meta: Record<string, string>;
}

const PREFIX = 'forge.timer.';
export const TIMERS_CHANGED = 'forge-timers';

const keyFor = (name: string) => `${PREFIX}${name}`;

export function readTimer(name: string): StoredTimer | null {
  try {
    const raw = localStorage.getItem(keyFor(name));
    return raw ? (JSON.parse(raw) as StoredTimer) : null;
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

export function pauseTimer(name: string) {
  const t = readTimer(name);
  if (!t?.startedAt) return;
  writeTimer(name, { ...t, accumulatedMs: elapsedOf(t), startedAt: null, pausedAt: Date.now() });
}

export function elapsedOf(t: StoredTimer | null, now = Date.now()): number {
  if (!t) return 0;
  return t.accumulatedMs + (t.startedAt ? now - t.startedAt : 0);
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
    writeTimer(name, { accumulatedMs: 0, startedAt: t, firstStartedAt: t, pausedAt: null, meta });
  }, [name]);

  const pause = useCallback(() => pauseTimer(name), [name]);

  const resume = useCallback(() => {
    const t = readTimer(name);
    if (!t || t.startedAt) return;
    const { autoPaused: _autoPaused, ...meta } = t.meta;
    writeTimer(name, { ...t, startedAt: Date.now(), pausedAt: null, meta });
  }, [name]);

  const reset = useCallback(() => writeTimer(name, null), [name]);

  return {
    active: timer !== null,
    running,
    elapsedMs: elapsedOf(timer),
    meta: timer?.meta ?? {},
    firstStartedAt: timer?.firstStartedAt ?? null,
    start, pause, resume, reset,
  };
}
