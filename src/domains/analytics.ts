import { localDateKey, TASK_NAMES } from '../engine/challenge';
import type { DayData } from '../engine/challenge';
import { addDays, mondayOf } from './reviews';
import { formatDuration, projectIdOf, sessionSeconds } from './study';
import type { StudyCategory, StudySession } from './study';

export type TimeGranularity = 'day' | 'week' | 'month' | 'year';
export type RangePreset = 'today' | '7d' | '30d' | '90d' | 'month' | 'year' | 'all';
export type ColorByMode = 'topic' | 'category';

export interface RawAnalyticsEvent {
  id?: string;
  timestamp: string;
  domain: string;
  eventType: string;
  data: unknown;
  metadata?: unknown;
}

/** High-contrast palette tuned for dark Forge surfaces. */
export const TOPIC_PALETTE = [
  '#ff6a2b', // accent ember
  '#6ea8ff', // cool steel
  '#3ecf8e', // emerald
  '#c084fc', // violet
  '#facc15', // amber
  '#f472b6', // rose
  '#22d3ee', // cyan
  '#fb923c', // warm orange
  '#a3e635', // lime
  '#60a5fa', // sky
  '#e879f9', // fuchsia
  '#2dd4bf', // teal
] as const;

export const OTHER_TOPIC_COLOR = '#646e84';

/** Deterministic, collision-free color assignment that scales to any number of categories or topics. */
export function buildTopicColorMap(keys: string[]): Map<string, string> {
  const map = new Map<string, string>();
  let colorIdx = 0;

  for (const key of keys) {
    if (key === 'Other') {
      map.set(key, OTHER_TOPIC_COLOR);
      continue;
    }
    if (colorIdx < TOPIC_PALETTE.length) {
      map.set(key, TOPIC_PALETTE[colorIdx]);
    } else {
      const offset = colorIdx - TOPIC_PALETTE.length;
      const hue = Math.round((offset * 137.508 + 25) % 360);
      const lightness = offset % 2 === 0 ? 60 : 68;
      map.set(key, `hsl(${hue}, 74%, ${lightness}%)`);
    }
    colorIdx += 1;
  }
  return map;
}

export function parseEventData(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

export function isArchivedEvent(event: RawAnalyticsEvent): boolean {
  const meta = parseEventData(event.metadata);
  return Boolean(meta?.archived);
}

/** Local YYYY-MM-DD for an ISO timestamp. */
export function eventDateKey(timestamp: string): string {
  const ms = Date.parse(timestamp);
  return Number.isNaN(ms) ? timestamp.slice(0, 10) : localDateKey(ms);
}

const parseLocalDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function bucketKeyForDate(dateKey: string, granularity: TimeGranularity): string {
  switch (granularity) {
    case 'day':
      return dateKey;
    case 'week':
      return mondayOf(dateKey);
    case 'month':
      return dateKey.slice(0, 7);
    case 'year':
      return dateKey.slice(0, 4);
  }
}

export function formatBucketLabel(bucketKey: string, granularity: TimeGranularity): string {
  switch (granularity) {
    case 'day': {
      const d = parseLocalDate(bucketKey);
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    }
    case 'week': {
      const start = parseLocalDate(bucketKey);
      const end = parseLocalDate(addDays(bucketKey, 6));
      const s = start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const e = end.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      return `${s} – ${e}`;
    }
    case 'month': {
      const [y, m] = bucketKey.split('-').map(Number);
      return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
    }
    case 'year':
      return bucketKey;
  }
}

export function formatBucketTooltipLabel(bucketKey: string, granularity: TimeGranularity): string {
  if (granularity === 'month') {
    const [y, m] = bucketKey.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }
  if (granularity === 'day') {
    return parseLocalDate(bucketKey).toLocaleDateString(undefined, {
      weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
    });
  }
  if (granularity === 'week') {
    return `Week of ${formatBucketLabel(bucketKey, 'week')}`;
  }
  return `Year ${bucketKey}`;
}

export function nextBucketKey(bucketKey: string, granularity: TimeGranularity): string {
  switch (granularity) {
    case 'day':
      return addDays(bucketKey, 1);
    case 'week':
      return addDays(bucketKey, 7);
    case 'month': {
      const [y, m] = bucketKey.split('-').map(Number);
      const d = new Date(y, m, 1); // m is 1-based, so this steps to next month
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }
    case 'year':
      return String(Number(bucketKey) + 1);
  }
}

export function enumerateBuckets(fromDate: string, toDate: string, granularity: TimeGranularity): string[] {
  if (fromDate > toDate) return [];
  const start = bucketKeyForDate(fromDate, granularity);
  const end = bucketKeyForDate(toDate, granularity);
  const out: string[] = [];
  let cur = start;
  let guard = 0;
  while (cur <= end && guard < 20_000) {
    out.push(cur);
    cur = nextBucketKey(cur, granularity);
    guard += 1;
  }
  return out;
}

export function getRangeStartDate(preset: RangePreset, todayKey: string, earliestKey: string): string {
  switch (preset) {
    case 'today':
      return todayKey;
    case '7d':
      return addDays(todayKey, -6);
    case '30d':
      return addDays(todayKey, -29);
    case '90d':
      return addDays(todayKey, -89);
    case 'month':
      return `${todayKey.slice(0, 7)}-01`;
    case 'year':
      return `${todayKey.slice(0, 4)}-01-01`;
    case 'all':
      return earliestKey || todayKey;
  }
}

// ------------------------------------------------------------------
// Overall Analytics (Weekwise / Monthwise / Yearwise)
// ------------------------------------------------------------------

export interface OverallPeriodPoint {
  key: string;
  label: string;
  tooltipLabel: string;
  daysTotal: number;
  daysCompleted: number;
  completionRate: number;
  tasksCompleted: number;
  studyHours: number;
  studyMinutes: number;
  studySessions: number;
  workouts: number;
  readingSessions: number;
  speakingTopics: number;
  languagePractices: number;
  totalEvents: number;
}

export function buildOverallSeries(
  days: DayData[],
  events: RawAnalyticsEvent[],
  granularity: Exclude<TimeGranularity, 'day'>,
  todayKey: string,
  challengeStart?: string | null,
): OverallPeriodPoint[] {
  const activeEvents = events.filter(e => !isArchivedEvent(e));
  const candidateStarts = [
    challengeStart || todayKey,
    ...days.map(d => d.date),
    ...activeEvents.map(e => eventDateKey(e.timestamp)),
  ].filter(Boolean);
  const earliest = candidateStarts.sort()[0] ?? todayKey;

  const from = earliest;
  const buckets = enumerateBuckets(from, todayKey, granularity);

  const map = new Map<string, OverallPeriodPoint>();
  for (const key of buckets) {
    map.set(key, {
      key,
      label: formatBucketLabel(key, granularity),
      tooltipLabel: formatBucketTooltipLabel(key, granularity),
      daysTotal: 0,
      daysCompleted: 0,
      completionRate: 0,
      tasksCompleted: 0,
      studyHours: 0,
      studyMinutes: 0,
      studySessions: 0,
      workouts: 0,
      readingSessions: 0,
      speakingTopics: 0,
      languagePractices: 0,
      totalEvents: 0,
    });
  }

  for (const day of days) {
    if (day.date > todayKey) continue;
    const bKey = bucketKeyForDate(day.date, granularity);
    const point = map.get(bKey);
    if (!point) continue;
    point.daysTotal += 1;
    if (day.completed) point.daysCompleted += 1;
    point.tasksCompleted += TASK_NAMES.filter(t => day.tasks?.[t]).length;
  }

  const studySecByBucket = new Map<string, number>();

  for (const ev of activeEvents) {
    const dKey = eventDateKey(ev.timestamp);
    if (dKey > todayKey) continue;
    const bKey = bucketKeyForDate(dKey, granularity);
    const point = map.get(bKey);
    if (!point) continue;

    point.totalEvents += 1;
    const data = parseEventData(ev.data);

    if (ev.domain === 'study' && ev.eventType === 'study_session') {
      const sec = sessionSeconds(data);
      studySecByBucket.set(bKey, (studySecByBucket.get(bKey) ?? 0) + sec);
      point.studySessions += 1;
    } else if (ev.domain === 'fitness' && ev.eventType === 'workout_logged') {
      const parts = Array.isArray(data.muscles)
        ? data.muscles.map(String)
        : String(data.workoutType ?? '').split(' + ');
      if (data.workoutType === 'Rest' || (parts.length === 1 && parts[0] === 'Rest')) continue;
      point.workouts += 1;
    } else if (ev.domain === 'reading' && ev.eventType === 'reading_session') {
      point.readingSessions += 1;
    } else if (ev.domain === 'speaking' && ev.eventType === 'topic_completed') {
      point.speakingTopics += 1;
    } else if ((ev.domain === 'language' || ev.domain === 'spanish') && ev.eventType === 'practice_completed') {
      point.languagePractices += 1;
    }
  }

  for (const [bKey, point] of map.entries()) {
    const sec = studySecByBucket.get(bKey) ?? 0;
    point.studyMinutes = Math.round(sec / 60);
    point.completionRate = point.daysTotal > 0 ? Math.round((point.daysCompleted / point.daysTotal) * 100) : 0;
    point.studyHours = Number((sec / 3600).toFixed(2));
  }

  return buckets.map(k => map.get(k)!);
}

// ------------------------------------------------------------------
// Study Analytics Engine
// ------------------------------------------------------------------

export interface ResolvedStudySession extends StudySession {
  dateKey: string;
  resolvedCategoryName: string;
  resolvedTopic: string;
  isProject: boolean;
  hourOfDay: number;
  weekdayIndex: number; // 0 = Mon .. 6 = Sun
}

export function resolveStudySessions(
  sessions: StudySession[],
  categories: StudyCategory[],
  projects: { id: string; name: string }[],
): ResolvedStudySession[] {
  const catNameById = new Map(categories.map(c => [c.id, c.name]));
  const projNameById = new Map(projects.map(p => [p.id, p.name]));

  return sessions.map(s => {
    const projId = projectIdOf(s.categoryId);
    const isProject = !!projId;
    const resolvedCategoryName = projId
      ? (projNameById.get(projId) ?? s.categoryName)
      : (s.categoryId ? (catNameById.get(s.categoryId) ?? s.categoryName) : s.categoryName);

    const rawTopic = isProject ? (s.details || '').trim() : (s.topic || s.details || '').trim();
    const resolvedTopic = rawTopic || `${resolvedCategoryName} (General)`;

    const ms = Date.parse(s.timestamp);
    const valid = Number.isFinite(ms);
    const dt = valid ? new Date(ms) : null;
    const dateKey = valid ? localDateKey(ms) : eventDateKey(s.timestamp);
    const weekdayIndex = dt ? (dt.getDay() + 6) % 7 : -1;

    return {
      ...s,
      dateKey,
      resolvedCategoryName,
      resolvedTopic,
      isProject,
      hourOfDay: dt ? dt.getHours() : -1,
      weekdayIndex,
    };
  });
}

export function groupKeyOf(s: ResolvedStudySession, colorBy: ColorByMode): string {
  return colorBy === 'topic' ? s.resolvedTopic : s.resolvedCategoryName;
}

export interface TopicStat {
  key: string;
  color: string;
  totalSec: number;
  hours: number;
  sessions: number;
  avgSec: number;
  sharePct: number;
  lastDateKey: string;
  categories: string[];
  subTopics: string[];
}

export type ChartSeriesRow = Record<string, string | number>;

export interface StudyDashboardStats {
  totalSec: number;
  sessionCount: number;
  avgSessionSec: number;
  activeDays: number;
  currentStudyStreak: number;
  longestStudyStreak: number;
  distinctTopics: number;
  distinctCategories: number;
  topTopic: TopicStat | null;
  topicStats: TopicStat[];
  /** Top N topic keys + optional 'Other' used as stacked chart series */
  chartKeys: string[];
  colorMap: Map<string, string>;
  /** Stacked bar data per time bucket (values are in minutes for precision, formatted cleanly) */
  timeSeries: ChartSeriesRow[];
  /** Mon..Sun study pattern stacked by category/topic */
  weekdayPattern: ChartSeriesRow[];
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function buildStackedSeries(
  sessions: ResolvedStudySession[],
  granularity: TimeGranularity,
  fromDate: string,
  toDate: string,
  colorBy: ColorByMode,
  chartKeys: string[],
  maxBuckets?: number,
): ChartSeriesRow[] {
  let buckets = enumerateBuckets(fromDate, toDate, granularity);
  if (maxBuckets && buckets.length > maxBuckets) {
    buckets = buckets.slice(-maxBuckets);
  }
  const hasOther = chartKeys.includes('Other');
  const mainSet = new Set(chartKeys.filter(k => k !== 'Other'));

  const rowMap = new Map<string, ChartSeriesRow>();
  const secMap = new Map<string, Map<string, number>>();
  const totalSecMap = new Map<string, number>();
  for (const b of buckets) {
    const row: ChartSeriesRow = {
      key: b,
      label: formatBucketLabel(b, granularity),
      tooltipLabel: formatBucketTooltipLabel(b, granularity),
      totalMinutes: 0,
      totalHours: 0,
      sessions: 0,
    };
    for (const k of chartKeys) row[k] = 0;
    rowMap.set(b, row);
    secMap.set(b, new Map());
    totalSecMap.set(b, 0);
  }

  for (const s of sessions) {
    const b = bucketKeyForDate(s.dateKey, granularity);
    const row = rowMap.get(b);
    if (!row) continue;

    const rawKey = groupKeyOf(s, colorBy);
    const seriesKey = mainSet.has(rawKey) ? rawKey : (hasOther ? 'Other' : rawKey);
    const sec = Math.max(0, s.durationSec);
    const bucketSecs = secMap.get(b)!;
    bucketSecs.set(seriesKey, (bucketSecs.get(seriesKey) ?? 0) + sec);
    totalSecMap.set(b, (totalSecMap.get(b) ?? 0) + sec);
    row.sessions = Number(row.sessions) + 1;
  }

  // Round once per bucket/series after accumulating exact seconds (eliminates drift).
  for (const b of buckets) {
    const row = rowMap.get(b)!;
    const bucketSecs = secMap.get(b)!;
    for (const [k, sec] of bucketSecs.entries()) {
      row[k] = Number((sec / 60).toFixed(1));
    }
    const totSec = totalSecMap.get(b) ?? 0;
    row.totalMinutes = Number((totSec / 60).toFixed(1));
    row.totalHours = Number((totSec / 3600).toFixed(2));
  }

  return buckets.map(b => rowMap.get(b)!);
}

export function computeStudyDashboard(
  allSessions: ResolvedStudySession[],
  filteredSessions: ResolvedStudySession[],
  options: {
    granularity: TimeGranularity;
    fromDate: string;
    toDate: string;
    todayKey: string;
    colorBy: ColorByMode;
    maxSeries?: number;
    /** Optional canonical color map to prevent colors shifting when drilling into a single topic */
    colorMapOverride?: Map<string, string>;
  },
): StudyDashboardStats {
  const { granularity, fromDate, toDate, todayKey, colorBy, maxSeries = 9, colorMapOverride } = options;

  const totalSec = filteredSessions.reduce((a, s) => a + s.durationSec, 0);
  const sessionCount = filteredSessions.length;
  const avgSessionSec = sessionCount > 0 ? Math.round(totalSec / sessionCount) : 0;

  // Group stats by topic or category
  const agg = new Map<string, {
    totalSec: number;
    sessions: number;
    lastDateKey: string;
    categories: Set<string>;
    subTopics: Set<string>;
  }>();

  const distinctCats = new Set<string>();
  const distinctTopics = new Set<string>();
  const activeDaySet = new Set<string>();

  for (const s of filteredSessions) {
    distinctCats.add(s.resolvedCategoryName);
    distinctTopics.add(s.resolvedTopic);
    activeDaySet.add(s.dateKey);

    const k = groupKeyOf(s, colorBy);
    const cur = agg.get(k) ?? {
      totalSec: 0,
      sessions: 0,
      lastDateKey: s.dateKey,
      categories: new Set<string>(),
      subTopics: new Set<string>(),
    };
    cur.totalSec += s.durationSec;
    cur.sessions += 1;
    if (s.dateKey > cur.lastDateKey) cur.lastDateKey = s.dateKey;
    cur.categories.add(s.resolvedCategoryName);
    if (s.subTopic) cur.subTopics.add(s.subTopic);
    agg.set(k, cur);
  }

  const sortedEntries = [...agg.entries()].sort((a, b) => b[1].totalSec - a[1].totalSec);
  const rankedKeys = sortedEntries.map(([k]) => k);

  // Chart series: top N + 'Other' if more exist
  const chartKeys = rankedKeys.length > maxSeries
    ? [...rankedKeys.slice(0, maxSeries), 'Other']
    : rankedKeys;

  const fallbackColorMap = buildTopicColorMap([...rankedKeys, 'Other']);
  const colorMap = colorMapOverride ?? fallbackColorMap;

  const topicStats: TopicStat[] = sortedEntries.map(([key, v]) => ({
    key,
    color: colorMap.get(key) ?? OTHER_TOPIC_COLOR,
    totalSec: v.totalSec,
    hours: Number((v.totalSec / 3600).toFixed(2)),
    sessions: v.sessions,
    avgSec: Math.round(v.totalSec / v.sessions),
    sharePct: totalSec > 0 ? Math.round((v.totalSec / totalSec) * 100) : 0,
    lastDateKey: v.lastDateKey,
    categories: [...v.categories],
    subTopics: [...v.subTopics],
  }));

  // Study streak across all filtered sessions (or all active days up to todayKey)
  const allStudyDays = [...new Set(allSessions.map(s => s.dateKey))].sort();
  let longestStudyStreak = 0;
  let running = 0;
  let prevDay: string | null = null;
  for (const d of allStudyDays) {
    if (d > todayKey) continue;
    if (prevDay && addDays(prevDay, 1) === d) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStudyStreak) longestStudyStreak = running;
    prevDay = d;
  }

  const allStudyDaySet = new Set(allStudyDays);
  let currentStudyStreak = 0;
  let cursor = allStudyDaySet.has(todayKey) ? todayKey : addDays(todayKey, -1);
  while (allStudyDaySet.has(cursor)) {
    currentStudyStreak += 1;
    cursor = addDays(cursor, -1);
  }

  const timeSeries = buildStackedSeries(filteredSessions, granularity, fromDate, toDate, colorBy, chartKeys);

  // Weekday pattern (Mon..Sun) stacked by chartKeys — sum exact seconds, round once.
  const mainSet = new Set(chartKeys.filter(k => k !== 'Other'));
  const hasOther = chartKeys.includes('Other');
  const weekdayPattern: ChartSeriesRow[] = WEEKDAYS.map(dayLabel => {
    const row: ChartSeriesRow = { day: dayLabel, totalMinutes: 0, sessions: 0 };
    for (const k of chartKeys) row[k] = 0;
    return row;
  });
  const wdSecs = WEEKDAYS.map(() => new Map<string, number>());
  const wdTotalSecs = WEEKDAYS.map(() => 0);
  for (const s of filteredSessions) {
    const row = weekdayPattern[s.weekdayIndex];
    if (!row) continue;
    const rawKey = groupKeyOf(s, colorBy);
    const seriesKey = mainSet.has(rawKey) ? rawKey : (hasOther ? 'Other' : rawKey);
    const sec = Math.max(0, s.durationSec);
    wdSecs[s.weekdayIndex].set(seriesKey, (wdSecs[s.weekdayIndex].get(seriesKey) ?? 0) + sec);
    wdTotalSecs[s.weekdayIndex] += sec;
    row.sessions = Number(row.sessions) + 1;
  }
  for (let i = 0; i < WEEKDAYS.length; i++) {
    const row = weekdayPattern[i];
    for (const [k, sec] of wdSecs[i].entries()) {
      row[k] = Number((sec / 60).toFixed(1));
    }
    row.totalMinutes = Number((wdTotalSecs[i] / 60).toFixed(1));
  }

  return {
    totalSec,
    sessionCount,
    avgSessionSec,
    activeDays: activeDaySet.size,
    currentStudyStreak,
    longestStudyStreak,
    distinctTopics: distinctTopics.size,
    distinctCategories: distinctCats.size,
    topTopic: topicStats[0] ?? null,
    topicStats,
    chartKeys,
    colorMap,
    timeSeries,
    weekdayPattern,
  };
}

export function formatMinutesCompact(mins: number): string {
  return formatDuration(Math.round(mins * 60));
}
