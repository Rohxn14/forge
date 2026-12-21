import { localDateKey } from '../engine/challenge';
import { addDays } from './reviews';
import { normalizeSegments } from './study';
import type { StudySession } from './study';
import type { ActiveStudyTimer } from '../timer/studyTimers';

export type QuarterId = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export interface QuarterDef {
  id: QuarterId;
  index: 0 | 1 | 2 | 3;
  startHour: number;
  endHour: number;
  rangeLabel: string;
  shortRange: string;
}

/** Four 3-hour study windows covering 9 AM – 9 PM local time. */
export const STUDY_QUARTERS: readonly QuarterDef[] = [
  { id: 'Q1', index: 0, startHour: 9, endHour: 12, rangeLabel: '9 AM – 12 PM', shortRange: '9–12' },
  { id: 'Q2', index: 1, startHour: 12, endHour: 15, rangeLabel: '12 PM – 3 PM', shortRange: '12–3' },
  { id: 'Q3', index: 2, startHour: 15, endHour: 18, rangeLabel: '3 PM – 6 PM', shortRange: '3–6' },
  { id: 'Q4', index: 3, startHour: 18, endHour: 21, rangeLabel: '6 PM – 9 PM', shortRange: '6–9' },
] as const;

/** Minimum seconds inside a 3-hour quarter on a given day to count that day as active. */
export const QUARTER_ACTIVE_MIN_SEC = 5 * 60;

/** Minimum overlap seconds to count toward average uninterrupted run length (ignores tiny boundary spills). */
const MIN_RUN_OVERLAP_SEC = 60;

export type GreenLevel = 0 | 1 | 2 | 3 | 4;

export function dayQuarterLevel(sec: number): GreenLevel {
  if (sec < QUARTER_ACTIVE_MIN_SEC) return 0;
  if (sec < 30 * 60) return 1;
  if (sec < 75 * 60) return 2;
  if (sec < 120 * 60) return 3;
  return 4;
}

export function consistencyLevel(pct: number, activeDays: number): GreenLevel {
  if (activeDays === 0 || pct <= 0) return 0;
  if (pct < 30) return 1;
  if (pct < 55) return 2;
  if (pct < 80) return 3;
  return 4;
}

export interface QuarterDayRow {
  dateKey: string;
  future: boolean;
  /** Net seconds studied inside Q1, Q2, Q3, Q4 */
  quarters: [number, number, number, number];
  /** Green intensity level (0..4) for Q1, Q2, Q3, Q4 */
  levels: [GreenLevel, GreenLevel, GreenLevel, GreenLevel];
  offHoursSec: number;
  totalSec: number;
}

export interface QuarterStat {
  id: QuarterId;
  index: 0 | 1 | 2 | 3;
  rangeLabel: string;
  shortRange: string;
  activeDays: number;
  denominatorDays: number;
  consistencyPct: number;
  totalSec: number;
  avgRunSec: number;
  level: GreenLevel;
}

export interface QuarterPeriodSummary {
  quarters: QuarterStat[];
  days: QuarterDayRow[];
  denominatorDays: number;
  offHoursSec: number;
  offHoursDays: number;
  trackedSessionCount: number;
  untrackedSessionCount: number;
}

export interface RawStudyEventLike {
  timestamp: string;
  domain: string;
  eventType: string;
  data: unknown;
}

interface MsInterval {
  start: number;
  end: number;
}

function localDayStartMs(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
}

function localHourMs(dateKey: string, hour: number): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, hour, 0, 0, 0).getTime();
}

function mergeIntervals(intervals: MsInterval[]): MsInterval[] {
  if (intervals.length <= 1) return intervals.slice();
  const sorted = [...intervals].sort((a, b) => a.start - b.start || a.end - b.end);
  const out: MsInterval[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const last = out[out.length - 1];
    if (cur.start <= last.end) {
      if (cur.end > last.end) last.end = cur.end;
    } else {
      out.push({ ...cur });
    }
  }
  return out;
}

function parseData(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const val = JSON.parse(raw);
      return val && typeof val === 'object' && !Array.isArray(val) ? (val as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

function overlapSec(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  const s = Math.max(aStart, bStart);
  const e = Math.min(aEnd, bEnd);
  return e > s ? (e - s) / 1000 : 0;
}

function splitIntervalByDay(interval: MsInterval): { dateKey: string; start: number; end: number }[] {
  const out: { dateKey: string; start: number; end: number }[] = [];
  let cursor = interval.start;
  let guard = 0;
  while (cursor < interval.end && guard < 366) {
    const dk = localDateKey(cursor);
    const nextDay = localDayStartMs(addDays(dk, 1));
    const sliceEnd = Math.min(interval.end, nextDay);
    if (sliceEnd > cursor) {
      out.push({ dateKey: dk, start: cursor, end: sliceEnd });
    }
    cursor = sliceEnd;
    guard++;
  }
  return out;
}

/** Earliest local date key that has at least one valid recorded segment, or null if none exist. */
export function earliestTrackedDate(
  sessions: StudySession[],
  timers: ActiveStudyTimer[] = [],
): string | null {
  let minMs = Infinity;
  for (const s of sessions) {
    for (const seg of normalizeSegments(s.segments)) {
      const ms = Date.parse(seg.start);
      if (ms < minMs) minMs = ms;
    }
  }
  for (const t of timers) {
    for (const seg of normalizeSegments(t.segments)) {
      const ms = Date.parse(seg.start);
      if (ms < minMs) minMs = ms;
    }
    if (t.running && t.startedAt && t.startedAt < minMs) {
      minMs = t.startedAt;
    }
  }
  return Number.isFinite(minMs) ? localDateKey(minMs) : null;
}

/**
 * Computes Q1–Q4 (9 AM – 9 PM, 3-hour windows) study presence and consistency
 * across an inclusive date range `[from, to]`. Excludes future dates (`> today`)
 * and dates before `challengeStart` from counts and totals so activeDays never
 * exceeds denominatorDays.
 */
export function computeQuarterSummary(
  events: RawStudyEventLike[],
  from: string,
  to: string,
  today: string,
  challengeStart?: string,
): QuarterPeriodSummary {
  const denomStart = challengeStart && challengeStart > from ? challengeStart : from;
  const denomEnd = to < today ? to : today;
  let denominatorDays = 0;
  for (let k = denomStart; k <= denomEnd; k = addDays(k, 1)) denominatorDays++;

  const rawIntervals: MsInterval[] = [];
  let trackedSessionCount = 0;
  let untrackedSessionCount = 0;

  for (const ev of events) {
    if (ev.domain !== 'study' || ev.eventType !== 'study_session') continue;
    const d = parseData(ev.data);
    const segs = normalizeSegments(d.segments);
    if (segs.length === 0) {
      const ms = Date.parse(ev.timestamp);
      if (Number.isFinite(ms)) {
        const dk = localDateKey(ms);
        if (dk >= denomStart && dk <= denomEnd) untrackedSessionCount++;
      }
      continue;
    }

    let touchesCountedPeriod = false;
    for (const s of segs) {
      const start = Date.parse(s.start);
      const end = Date.parse(s.end);
      if (end <= start) continue;
      for (const slice of splitIntervalByDay({ start, end })) {
        if (slice.dateKey >= denomStart && slice.dateKey <= denomEnd) {
          touchesCountedPeriod = true;
          rawIntervals.push({ start: slice.start, end: slice.end });
        }
      }
    }
    if (touchesCountedPeriod) trackedSessionCount++;
  }

  const merged = mergeIntervals(rawIntervals);

  // Build day rows for [from..to] so weekly/monthly grids still show full calendar shape.
  const dayMap = new Map<string, QuarterDayRow>();
  const dayKeys: string[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) {
    const row: QuarterDayRow = {
      dateKey: k,
      future: k > today,
      quarters: [0, 0, 0, 0],
      levels: [0, 0, 0, 0],
      offHoursSec: 0,
      totalSec: 0,
    };
    dayMap.set(k, row);
    dayKeys.push(k);
  }

  const quarterRunTotalSec: [number, number, number, number] = [0, 0, 0, 0];
  const quarterRunCount: [number, number, number, number] = [0, 0, 0, 0];

  for (const iv of merged) {
    for (const slice of splitIntervalByDay(iv)) {
      const row = dayMap.get(slice.dateKey);
      if (!row || row.future || slice.dateKey < denomStart) continue;

      const sliceSec = (slice.end - slice.start) / 1000;
      let insideQuarters = 0;
      for (const q of STUDY_QUARTERS) {
        const sec = overlapSec(
          slice.start,
          slice.end,
          localHourMs(slice.dateKey, q.startHour),
          localHourMs(slice.dateKey, q.endHour),
        );
        if (sec > 0) {
          row.quarters[q.index] += sec;
          insideQuarters += sec;
          if (sec >= MIN_RUN_OVERLAP_SEC) {
            quarterRunTotalSec[q.index] += sec;
            quarterRunCount[q.index] += 1;
          }
        }
      }
      const off = Math.max(0, sliceSec - insideQuarters);
      if (off > 0) row.offHoursSec += off;
    }
  }

  const activeDaysPerQuarter: [number, number, number, number] = [0, 0, 0, 0];
  const quarterTotalSec: [number, number, number, number] = [0, 0, 0, 0];
  let offHoursSec = 0;
  let offHoursDays = 0;

  const days: QuarterDayRow[] = dayKeys.map(k => {
    const row = dayMap.get(k)!;
    row.quarters = [
      Math.round(row.quarters[0]),
      Math.round(row.quarters[1]),
      Math.round(row.quarters[2]),
      Math.round(row.quarters[3]),
    ];
    row.offHoursSec = Math.round(row.offHoursSec);
    // Derive totals after rounding so sums always match displayed parts exactly.
    row.totalSec = row.quarters[0] + row.quarters[1] + row.quarters[2] + row.quarters[3] + row.offHoursSec;
    row.levels = [
      dayQuarterLevel(row.quarters[0]),
      dayQuarterLevel(row.quarters[1]),
      dayQuarterLevel(row.quarters[2]),
      dayQuarterLevel(row.quarters[3]),
    ];
    if (!row.future && k >= denomStart) {
      for (const q of STUDY_QUARTERS) {
        quarterTotalSec[q.index] += row.quarters[q.index];
        if (row.quarters[q.index] >= QUARTER_ACTIVE_MIN_SEC) {
          activeDaysPerQuarter[q.index] += 1;
        }
      }
      offHoursSec += row.offHoursSec;
      if (row.offHoursSec >= QUARTER_ACTIVE_MIN_SEC) offHoursDays += 1;
    }
    return row;
  });

  const quarters: QuarterStat[] = STUDY_QUARTERS.map(q => {
    const activeDays = activeDaysPerQuarter[q.index];
    const pct = denominatorDays > 0 ? Math.min(100, Math.round((activeDays / denominatorDays) * 100)) : 0;
    const avgRunSec = quarterRunCount[q.index] > 0
      ? Math.round(quarterRunTotalSec[q.index] / quarterRunCount[q.index])
      : (quarterTotalSec[q.index] > 0 ? quarterTotalSec[q.index] : 0);
    return {
      id: q.id,
      index: q.index,
      rangeLabel: q.rangeLabel,
      shortRange: q.shortRange,
      activeDays,
      denominatorDays,
      consistencyPct: pct,
      totalSec: quarterTotalSec[q.index],
      avgRunSec,
      level: consistencyLevel(pct, activeDays),
    };
  });

  return {
    quarters,
    days,
    denominatorDays,
    offHoursSec,
    offHoursDays,
    trackedSessionCount,
    untrackedSessionCount,
  };
}

// ---------------------------------------------------------------- today view

export interface TodayRunWindow {
  startMs: number;
  endMs: number;
  durationSec: number;
  quarter: QuarterId | 'off';
  running: boolean;
  liveTimer: boolean;
}

export interface TodayQuarterSlice {
  id: QuarterId;
  rangeLabel: string;
  shortRange: string;
  sec: number;
  level: GreenLevel;
  windows: TodayRunWindow[];
}

export interface TodayActivitySummary {
  quarters: TodayQuarterSlice[];
  offHoursSec: number;
  offHoursWindows: TodayRunWindow[];
  windows: TodayRunWindow[];
  totalTrackedSec: number;
  untrackedCount: number;
}

function classifyWindowsForDay(
  raw: { start: number; end: number; running: boolean; liveTimer: boolean }[],
  todayKey: string,
): { quarters: TodayQuarterSlice[]; offHoursSec: number; offHoursWindows: TodayRunWindow[]; windows: TodayRunWindow[]; totalTrackedSec: number } {
  const dayStart = localDayStartMs(todayKey);
  const dayEnd = localDayStartMs(addDays(todayKey, 1));

  const clipped = raw
    .map(r => ({
      start: Math.max(r.start, dayStart),
      end: Math.min(r.end, dayEnd),
      running: r.running,
      liveTimer: r.liveTimer,
    }))
    .filter(r => r.end > r.start)
    .sort((a, b) => a.start - b.start);

  // Merge overlaps for accurate net totals (never double-count overlapping segments).
  const merged = mergeIntervals(clipped.map(r => ({ start: r.start, end: r.end })));

  const quarters: TodayQuarterSlice[] = STUDY_QUARTERS.map(q => ({
    id: q.id,
    rangeLabel: q.rangeLabel,
    shortRange: q.shortRange,
    sec: 0,
    level: 0,
    windows: [],
  }));
  const offHoursWindows: TodayRunWindow[] = [];
  const allWindows: TodayRunWindow[] = [];

  for (const r of merged) {
    const isRunning = clipped.some(c => c.running && c.start < r.end && c.end > r.start);
    const isLive = clipped.some(c => c.liveTimer && c.start < r.end && c.end > r.start);

    for (const q of STUDY_QUARTERS) {
      const qs = localHourMs(todayKey, q.startHour);
      const qe = localHourMs(todayKey, q.endHour);
      const s = Math.max(r.start, qs);
      const e = Math.min(r.end, qe);
      if (e > s) {
        const sec = Math.round((e - s) / 1000);
        if (sec <= 0) continue;
        const w: TodayRunWindow = {
          startMs: s,
          endMs: e,
          durationSec: sec,
          quarter: q.id,
          running: isRunning && e === r.end,
          liveTimer: isLive,
        };
        quarters[q.index].sec += sec;
        quarters[q.index].windows.push(w);
        allWindows.push(w);
      }
    }

    const q1Start = localHourMs(todayKey, STUDY_QUARTERS[0].startHour);
    const q4End = localHourMs(todayKey, STUDY_QUARTERS[3].endHour);
    for (const [bs, be] of [[dayStart, q1Start], [q4End, dayEnd]] as const) {
      const s = Math.max(r.start, bs);
      const e = Math.min(r.end, be);
      if (e > s) {
        const sec = Math.round((e - s) / 1000);
        if (sec <= 0) continue;
        const w: TodayRunWindow = {
          startMs: s,
          endMs: e,
          durationSec: sec,
          quarter: 'off',
          running: isRunning && e === r.end,
          liveTimer: isLive,
        };
        offHoursWindows.push(w);
        allWindows.push(w);
      }
    }
  }

  let offHoursSec = 0;
  for (const w of offHoursWindows) offHoursSec += w.durationSec;

  let quarterSum = 0;
  for (const q of quarters) {
    q.level = dayQuarterLevel(q.sec);
    quarterSum += q.sec;
  }
  allWindows.sort((a, b) => a.startMs - b.startMs);

  return {
    quarters,
    offHoursSec,
    offHoursWindows,
    windows: allWindows,
    totalTrackedSec: quarterSum + offHoursSec,
  };
}

export function computeTodayActivity(
  sessions: StudySession[],
  timers: ActiveStudyTimer[],
  todayKey: string,
  nowMs = Date.now(),
): TodayActivitySummary {
  const raw: { start: number; end: number; running: boolean; liveTimer: boolean }[] = [];
  let untrackedCount = 0;

  for (const s of sessions) {
    const segs = normalizeSegments(s.segments);
    if (segs.length === 0) {
      const ms = Date.parse(s.timestamp);
      if (Number.isFinite(ms) && localDateKey(ms) === todayKey) untrackedCount++;
      continue;
    }
    for (const seg of segs) {
      raw.push({ start: Date.parse(seg.start), end: Date.parse(seg.end), running: false, liveTimer: false });
    }
  }

  for (const t of timers) {
    for (const seg of normalizeSegments(t.segments)) {
      raw.push({ start: Date.parse(seg.start), end: Date.parse(seg.end), running: false, liveTimer: true });
    }
    if (t.running && t.startedAt && nowMs > t.startedAt) {
      raw.push({ start: t.startedAt, end: nowMs, running: true, liveTimer: true });
    }
  }

  const classified = classifyWindowsForDay(raw, todayKey);
  return { ...classified, untrackedCount };
}

export function formatClockRange(startMs: number, endMs: number, running = false): string {
  const fmt = (ms: number) =>
    new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return running ? `${fmt(startMs)} – now` : `${fmt(startMs)} – ${fmt(endMs)}`;
}

// ---------------------------------------------------------------- date-wise panel (Studied today)

export type QuarterTimeStatus = 'past' | 'active' | 'future';

export interface DateQuarterBox {
  id: QuarterId;
  index: 0 | 1 | 2 | 3;
  rangeLabel: string;
  shortRange: string;
  sec: number;
  level: GreenLevel;
  status: QuarterTimeStatus;
}

export interface DateQuarterSummary {
  dateKey: string;
  quarters: [DateQuarterBox, DateQuarterBox, DateQuarterBox, DateQuarterBox];
  quarterTotalSec: number;
  offHoursSec: number;
  totalTrackedSec: number;
  untrackedCount: number;
}

export interface RollingWindowQuarterSummary {
  startDateKey: string;
  endDateKey: string;
  days: DateQuarterSummary[];
  /** Number of elapsed days counted in the denominator (clamped to effectiveStartDate when provided) */
  elapsedDays: number;
  /** Total seconds across Q1..Q4 + off-hours in the window */
  totalSec: number;
  /** Daily average across elapsed days in the window */
  dailyAvgSec: number;
  /** Total seconds per quarter (Q1..Q4) across the window */
  quarterTotalSec: [number, number, number, number];
  /** Daily average seconds per quarter (across elapsed days where that quarter has started) */
  quarterAvgSec: [number, number, number, number];
  /** Weighted average across all elapsed quarter slots: sum(quarterTotalSec) / sum(quarterElapsedDays) */
  overallQuarterAvgSec: number;
  /** Days with >= 5m active in each quarter */
  quarterActiveDays: [number, number, number, number];
  /** Elapsed days per quarter (excludes future quarters on today and future dates) */
  quarterElapsedDays: [number, number, number, number];
  /** Green intensity level (0..4) per quarter based on consistency */
  quarterLevels: [GreenLevel, GreenLevel, GreenLevel, GreenLevel];
  offHoursSec: number;
  untrackedCount: number;
}

function collectMergedIntervalsForRange(
  sessions: StudySession[],
  timers: ActiveStudyTimer[],
  from: string,
  to: string,
  nowMs: number,
): { merged: MsInterval[]; untrackedByDate: Map<string, number> } {
  const raw: MsInterval[] = [];
  const untrackedByDate = new Map<string, number>();

  for (const s of sessions) {
    const segs = normalizeSegments(s.segments);
    if (segs.length === 0) {
      const ms = Date.parse(s.timestamp);
      if (Number.isFinite(ms)) {
        const dk = localDateKey(ms);
        if (dk >= from && dk <= to) {
          untrackedByDate.set(dk, (untrackedByDate.get(dk) ?? 0) + 1);
        }
      }
      continue;
    }
    for (const seg of segs) {
      const start = Date.parse(seg.start);
      const end = Date.parse(seg.end);
      if (end <= start) continue;
      for (const slice of splitIntervalByDay({ start, end })) {
        if (slice.dateKey >= from && slice.dateKey <= to) {
          raw.push({ start: slice.start, end: slice.end });
        }
      }
    }
  }

  for (const t of timers) {
    for (const seg of normalizeSegments(t.segments)) {
      const start = Date.parse(seg.start);
      const end = Date.parse(seg.end);
      if (end <= start) continue;
      for (const slice of splitIntervalByDay({ start, end })) {
        if (slice.dateKey >= from && slice.dateKey <= to) {
          raw.push({ start: slice.start, end: slice.end });
        }
      }
    }
    if (t.running && t.startedAt && nowMs > t.startedAt) {
      for (const slice of splitIntervalByDay({ start: t.startedAt, end: nowMs })) {
        if (slice.dateKey >= from && slice.dateKey <= to) {
          raw.push({ start: slice.start, end: slice.end });
        }
      }
    }
  }

  return { merged: mergeIntervals(raw), untrackedByDate };
}

function quarterStatusFor(
  dateKey: string,
  todayKey: string,
  startHour: number,
  endHour: number,
  nowMs: number,
): QuarterTimeStatus {
  if (dateKey < todayKey) return 'past';
  if (dateKey > todayKey) return 'future';
  const qs = localHourMs(dateKey, startHour);
  const qe = localHourMs(dateKey, endHour);
  if (nowMs < qs) return 'future';
  if (nowMs >= qe) return 'past';
  return 'active';
}

/**
 * Date-wise Q1–Q4 (9 AM – 9 PM) breakdown for a calendar window `[startDateKey, endDateKey]`.
 * Never uses a rolling 24-hour window; every day is bucketed strictly by its local calendar date.
 * Pass `effectiveStartDate` (e.g., earliest segment-tracked date) so averages divide only by
 * days since tracking began rather than penalizing empty pre-tracking days.
 */
export function computeDateWindowQuarters(
  sessions: StudySession[],
  timers: ActiveStudyTimer[],
  startDateKey: string,
  endDateKey: string,
  todayKey: string,
  nowMs = Date.now(),
  effectiveStartDate?: string,
): RollingWindowQuarterSummary {
  const { merged, untrackedByDate } = collectMergedIntervalsForRange(
    sessions,
    timers,
    startDateKey,
    endDateKey,
    nowMs,
  );

  const dayMap = new Map<string, { quarters: [number, number, number, number]; off: number }>();
  const dayKeys: string[] = [];
  for (let k = startDateKey; k <= endDateKey; k = addDays(k, 1)) {
    dayMap.set(k, { quarters: [0, 0, 0, 0], off: 0 });
    dayKeys.push(k);
  }

  for (const iv of merged) {
    for (const slice of splitIntervalByDay(iv)) {
      const bucket = dayMap.get(slice.dateKey);
      if (!bucket) continue;
      const sliceSec = (slice.end - slice.start) / 1000;
      let inside = 0;
      for (const q of STUDY_QUARTERS) {
        const sec = overlapSec(
          slice.start,
          slice.end,
          localHourMs(slice.dateKey, q.startHour),
          localHourMs(slice.dateKey, q.endHour),
        );
        if (sec > 0) {
          bucket.quarters[q.index] += sec;
          inside += sec;
        }
      }
      const off = Math.max(0, sliceSec - inside);
      if (off > 0) bucket.off += off;
    }
  }

  const avgStart = effectiveStartDate && effectiveStartDate > startDateKey
    ? effectiveStartDate
    : startDateKey;
  const q1StartToday = localHourMs(todayKey, STUDY_QUARTERS[0].startHour);

  const quarterTotalSec: [number, number, number, number] = [0, 0, 0, 0];
  const quarterActiveDays: [number, number, number, number] = [0, 0, 0, 0];
  const quarterElapsedDays: [number, number, number, number] = [0, 0, 0, 0];
  let totalSec = 0;
  let elapsedDays = 0;
  let offHoursSec = 0;
  let untrackedCount = 0;

  const days: DateQuarterSummary[] = dayKeys.map(dk => {
    const isFutureDay = dk > todayKey;
    const raw = dayMap.get(dk)!;
    const roundedQ: [number, number, number, number] = [
      Math.round(raw.quarters[0]),
      Math.round(raw.quarters[1]),
      Math.round(raw.quarters[2]),
      Math.round(raw.quarters[3]),
    ];
    const off = isFutureDay ? 0 : Math.round(raw.off);
    const untracked = isFutureDay ? 0 : (untrackedByDate.get(dk) ?? 0);
    const countsInAvg = !isFutureDay && dk >= avgStart;

    const boxes = STUDY_QUARTERS.map(q => {
      const sec = roundedQ[q.index];
      const status = quarterStatusFor(dk, todayKey, q.startHour, q.endHour, nowMs);
      const maskedSec = status === 'future' ? 0 : sec;
      if (countsInAvg && status !== 'future') {
        quarterElapsedDays[q.index] += 1;
        quarterTotalSec[q.index] += maskedSec;
        if (maskedSec >= QUARTER_ACTIVE_MIN_SEC) quarterActiveDays[q.index] += 1;
      }
      return {
        id: q.id,
        index: q.index,
        rangeLabel: q.rangeLabel,
        shortRange: q.shortRange,
        sec: maskedSec,
        level: status === 'future' ? 0 : dayQuarterLevel(maskedSec),
        status,
      } satisfies DateQuarterBox;
    }) as [DateQuarterBox, DateQuarterBox, DateQuarterBox, DateQuarterBox];

    const quarterSum = boxes[0].sec + boxes[1].sec + boxes[2].sec + boxes[3].sec;
    const dayTotal = quarterSum + off;

    if (countsInAvg && (dk < todayKey || nowMs >= q1StartToday || off > 0)) {
      elapsedDays++;
    }
    if (!isFutureDay) {
      totalSec += dayTotal;
      offHoursSec += off;
      untrackedCount += untracked;
    }

    return {
      dateKey: dk,
      quarters: boxes,
      quarterTotalSec: quarterSum,
      offHoursSec: off,
      totalTrackedSec: dayTotal,
      untrackedCount: untracked,
    };
  });

  const quarterAvgSec: [number, number, number, number] = [0, 0, 0, 0];
  const quarterLevels: [GreenLevel, GreenLevel, GreenLevel, GreenLevel] = [0, 0, 0, 0];
  let sumQTotal = 0;
  let sumQElapsed = 0;
  for (const q of STUDY_QUARTERS) {
    const denom = quarterElapsedDays[q.index];
    quarterAvgSec[q.index] = denom > 0 ? Math.round(quarterTotalSec[q.index] / denom) : 0;
    const pct = denom > 0 ? Math.round((quarterActiveDays[q.index] / denom) * 100) : 0;
    quarterLevels[q.index] = consistencyLevel(pct, quarterActiveDays[q.index]);
    sumQTotal += quarterTotalSec[q.index];
    sumQElapsed += denom;
  }

  return {
    startDateKey,
    endDateKey,
    days,
    elapsedDays,
    totalSec,
    dailyAvgSec: elapsedDays > 0 ? Math.round(totalSec / elapsedDays) : 0,
    quarterTotalSec,
    quarterAvgSec,
    overallQuarterAvgSec: sumQElapsed > 0 ? Math.round(sumQTotal / sumQElapsed) : 0,
    quarterActiveDays,
    quarterElapsedDays,
    quarterLevels,
    offHoursSec,
    untrackedCount,
  };
}

/** Single-day convenience helper for Q1–Q4 boxes. */
export function computeDayQuarters(
  sessions: StudySession[],
  timers: ActiveStudyTimer[],
  dateKey: string,
  todayKey: string,
  nowMs = Date.now(),
): DateQuarterSummary {
  return computeDateWindowQuarters(sessions, timers, dateKey, dateKey, todayKey, nowMs).days[0];
}
