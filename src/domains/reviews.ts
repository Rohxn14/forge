import { api } from '../api/client';
import { localDateKey } from '../engine/challenge';
import type { DayData } from '../engine/challenge';
import { sessionSeconds } from './study';
import type { Lift } from './lifts';

/**
 * Weeks run Monday to Sunday. A week's review opens on its Sunday and stays open
 * until the next Sunday, when the following week's review replaces it.
 * A month's review opens on the 1st of the next month and stays open all that month.
 * Only the open review can be written or edited; earlier ones are read-only.
 */
export type ReviewKind = 'weekly' | 'monthly';

export interface ReviewPeriod {
  kind: ReviewKind;
  id: string;
  /** Inclusive local date keys */
  start: string;
  end: string;
  label: string;
}

export interface Review {
  id: string;
  kind: ReviewKind;
  periodStart: string;
  periodEnd: string;
  answers: Record<string, string>;
  rating: number | null;
  lifts: Lift[];
  createdAt: string;
  updatedAt: string;
}

export interface ReviewPrompt { key: string; question: string; placeholder: string }

export const REVIEW_PROMPTS: Record<ReviewKind, ReviewPrompt[]> = {
  weekly: [
    { key: 'wins', question: 'What went well this week?', placeholder: 'Wins, big or small' },
    { key: 'misses', question: "What didn't go to plan, and why?", placeholder: 'Be specific about the cause, not just the miss' },
    { key: 'identity', question: 'Where did I live up to my identity, and where did I fall short?', placeholder: 'Point to moments, not feelings' },
    { key: 'next', question: "What's the one thing I'll do differently next week?", placeholder: 'One concrete change' },
  ],
  monthly: [
    { key: 'wins', question: 'What were the biggest wins this month?', placeholder: 'What moved forward' },
    { key: 'lessons', question: 'What did this month teach me?', placeholder: 'About my habits, my work, myself' },
    { key: 'identity', question: 'Am I closer to the person I described? What is the evidence?', placeholder: 'Evidence, not intentions' },
    { key: 'stop', question: 'What should I stop doing?', placeholder: 'Something that cost more than it gave' },
    { key: 'focus', question: "What's the focus for next month?", placeholder: 'One or two priorities' },
  ],
};

// ---------------------------------------------------------------- dates

const toDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function addDays(key: string, n: number): string {
  const d = toDate(key);
  d.setDate(d.getDate() + n);
  return localDateKey(d.getTime());
}

/** Monday of the week containing `key`. */
export function mondayOf(key: string): string {
  const offset = (toDate(key).getDay() + 6) % 7; // Mon=0 .. Sun=6
  return addDays(key, -offset);
}

const short = (key: string) => toDate(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function weekPeriod(monday: string): ReviewPeriod {
  const end = addDays(monday, 6);
  return { kind: 'weekly', id: `weekly:${monday}`, start: monday, end, label: `${short(monday)} – ${short(end)}` };
}

/** `month` is "YYYY-MM". */
export function monthPeriod(month: string): ReviewPeriod {
  const [y, m] = month.split('-').map(Number);
  const start = `${month}-01`;
  const end = localDateKey(new Date(y, m, 0).getTime());
  const label = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  return { kind: 'monthly', id: `monthly:${month}`, start, end, label };
}

export function periodFromId(id: string): ReviewPeriod | null {
  const [kind, key] = id.split(':');
  if (kind === 'weekly' && /^\d{4}-\d{2}-\d{2}$/.test(key)) return weekPeriod(key);
  if (kind === 'monthly' && /^\d{4}-\d{2}$/.test(key)) return monthPeriod(key);
  return null;
}

/** The review open for writing today. */
export function openPeriod(kind: ReviewKind, today: string): ReviewPeriod {
  if (kind === 'weekly') {
    const sunday = toDate(today).getDay() === 0 ? today : addDays(mondayOf(today), -1);
    return weekPeriod(addDays(sunday, -6));
  }
  const d = toDate(today);
  const prev = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  return monthPeriod(localDateKey(prev.getTime()).slice(0, 7));
}

export function previousPeriod(p: ReviewPeriod): ReviewPeriod {
  return p.kind === 'weekly' ? weekPeriod(addDays(p.start, -7)) : monthPeriod(addDays(p.start, -1).slice(0, 7));
}

// ---------------------------------------------------------------- stats

export interface PeriodStats {
  /** Days of the period that were part of the challenge and have started */
  daysElapsed: number;
  daysCompleted: number;
  /** Times each daily task was done */
  tasks: Record<string, number>;
  studySec: number;
  studyByCategory: { name: string; sec: number }[];
  readingSessions: number;
  booksFinished: string[];
  workouts: number;
  muscles: { name: string; count: number }[];
  speakingTopics: number;
  languagePractices: number;
  languageLevelUps: number;
  journalEntries: number;
  journalWords: number;
}

export interface RawEvent { timestamp: string; domain: string; eventType: string; data: unknown }

/** The event payload fields the stats read; each event type fills in some of them. */
interface EventData {
  category?: string;
  durationSec?: number;
  hoursStudied?: number;
  muscles?: string[];
  workoutType?: string;
  title?: string;
}

const dataOf = (e: RawEvent): EventData => {
  try {
    const val = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
    return val && typeof val === 'object' && !Array.isArray(val) ? (val as EventData) : {};
  } catch {
    return {};
  }
};

export function computeStats(
  period: { start: string; end: string },
  days: DayData[],
  events: RawEvent[],
  challengeStart: string,
  today: string,
): PeriodStats {
  const from = period.start > challengeStart ? period.start : challengeStart;
  const to = period.end < today ? period.end : today;
  let daysElapsed = 0;
  for (let k = from; k <= to; k = addDays(k, 1)) daysElapsed++;

  const inDays = days.filter(d => d.date >= period.start && d.date <= period.end);
  const tasks: Record<string, number> = {};
  for (const d of inDays) for (const [t, done] of Object.entries(d.tasks)) if (done) tasks[t] = (tasks[t] ?? 0) + 1;
  const journals = inDays.filter(d => d.reflection.trim());

  const inEvents = events.filter(e => {
    const key = localDateKey(Date.parse(e.timestamp));
    return key >= period.start && key <= period.end;
  });
  const of = (domain: string, type: string) => inEvents.filter(e => e.domain === domain && e.eventType === type);

  const byCategory = new Map<string, number>();
  let studySec = 0;
  for (const e of of('study', 'study_session')) {
    const d = dataOf(e);
    const sec = sessionSeconds(d);
    studySec += sec;
    const name = d.category ?? 'Uncategorized';
    byCategory.set(name, (byCategory.get(name) ?? 0) + sec);
  }

  const muscles = new Map<string, number>();
  let workouts = 0;
  for (const e of of('fitness', 'workout_logged')) {
    const d = dataOf(e);
    const parts = d.muscles ?? String(d.workoutType ?? '').split(' + ');
    if (parts.length === 1 && parts[0] === 'Rest') continue;
    workouts++;
    for (const p of parts) if (p) muscles.set(p, (muscles.get(p) ?? 0) + 1);
  }

  return {
    daysElapsed,
    daysCompleted: inDays.filter(d => d.completed && d.date >= from && d.date <= to).length,
    tasks,
    studySec,
    studyByCategory: [...byCategory].map(([name, sec]) => ({ name, sec })).sort((a, b) => b.sec - a.sec),
    readingSessions: of('reading', 'reading_session').length,
    booksFinished: of('reading', 'book_finished').map(e => dataOf(e).title).filter((t): t is string => !!t),
    workouts,
    muscles: [...muscles].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    speakingTopics: of('speaking', 'topic_completed').length,
    languagePractices: of('language', 'practice_completed').length + of('spanish', 'practice_completed').length,
    languageLevelUps: of('language', 'level_up').length + of('spanish', 'level_up').length,
    journalEntries: journals.length,
    journalWords: journals.reduce((n, d) => n + d.reflection.trim().split(/\s+/).length, 0),
  };
}

// ---------------------------------------------------------------- data

export const reviewsDomain = {
  async getAll(): Promise<Review[]> {
    const rows: Review[] = await api.getReviews();
    return rows.sort((a, b) => b.periodEnd.localeCompare(a.periodEnd));
  },

  save(period: ReviewPeriod, input: { answers: Record<string, string>; rating: number | null; lifts: Lift[] }): Promise<Review> {
    return api.saveReview(period.id, { kind: period.kind, periodStart: period.start, periodEnd: period.end, ...input });
  },

  /**
   * The most recent logged set of each exercise before `beforeDate`, taken from
   * earlier weekly reviews. Keyed by exercise name.
   */
  lastLifts(all: Review[], beforeDate: string): Map<string, Lift & { date: string }> {
    const out = new Map<string, Lift & { date: string }>();
    const earlier = all.filter(r => r.kind === 'weekly' && r.periodEnd < beforeDate)
      .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd));
    for (const r of earlier) for (const l of r.lifts) if (!out.has(l.exercise)) out.set(l.exercise, { ...l, date: r.periodEnd });
    return out;
  },
};
