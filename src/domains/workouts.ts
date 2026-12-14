import { api } from '../api/client';
import {
  PLAN, ROTATION, VOLUME_GROUPS, exerciseById, exercisesFor, historyKey, rangeHigh, setsFor, workoutById,
} from './trainingPlan';
import type { LegsVariant, PlanExercise, VolumeGroup } from './trainingPlan';

export interface SetEntry {
  kg: number | null;
  reps: number | null;
  done: boolean;
}

export interface WorkoutSession {
  id: string;
  date: string;
  kind: 'plan' | 'sport' | 'rest';
  workout: string | null;
  sport: string | null;
  variant: LegsVariant | null;
  easy: boolean;
  sets: Record<string, SetEntry[]>;
  durationMin: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  eventId: string | null;
}

export const workoutsApi = {
  list: (): Promise<WorkoutSession[]> => api.getWorkouts(),
  start: (data: { kind: WorkoutSession['kind']; workout?: string; sport?: string; variant?: LegsVariant; easy?: boolean; durationMin?: number; sets?: Record<string, SetEntry[]>; finish?: boolean }): Promise<WorkoutSession> =>
    api.createWorkout(data),
  update: (id: string, data: Partial<Pick<WorkoutSession, 'sets' | 'easy' | 'variant' | 'notes'>>): Promise<WorkoutSession> =>
    api.updateWorkout(id, data),
  finish: (id: string): Promise<WorkoutSession> => api.finishWorkout(id),
  remove: (id: string) => api.deleteWorkout(id),
};

/** Local YYYY-MM-DD */
export const dateKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const doneCount = (list: SetEntry[] | undefined) => (list ?? []).filter(s => s.done).length;

/** Sets done / sets planned, ignoring optional extras. */
export function progressOf(s: WorkoutSession): { done: number; total: number } {
  const w = workoutById(s.workout);
  if (!w) return { done: 0, total: 0 };
  let done = 0, total = 0;
  for (const e of exercisesFor(w, s.variant)) {
    if (e.optional) continue;
    const n = setsFor(e, s.easy);
    total += n;
    done += Math.min(n, doneCount(s.sets[e.id]));
  }
  return { done, total };
}

const newestFirst = (a: WorkoutSession, b: WorkoutSession) =>
  b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

/**
 * The most recent earlier session's sets for the same movement (by history key), or null.
 * "Earlier" = any other session that isn't newer than this one.
 */
export function lastTimeFor(e: PlanExercise, current: WorkoutSession, all: WorkoutSession[]): SetEntry[] | null {
  const key = historyKey(e);
  const earlier = all.filter(s => s.id !== current.id && newestFirst(current, s) <= 0).sort(newestFirst);
  for (const s of earlier) {
    for (const [id, list] of Object.entries(s.sets)) {
      const other = exerciseById(id);
      if (other && historyKey(other) === key && list.some(x => x.done)) return list;
    }
  }
  return null;
}

/** "Top of the range on every set last time" -> what to add now, or null. */
export function progressionHint(e: PlanExercise, last: SetEntry[] | null): string | null {
  const top = rangeHigh(e.range);
  if (!last || top === null) return null;
  const done = last.filter(s => s.done);
  if (done.length < e.sets || !done.every(s => (s.reps ?? 0) >= top)) return null;
  return e.bodyweight ? 'Add reps or a little weight.' : `Add ${e.lower ? 5 : 2.5} kg.`;
}

/** Finished plan sessions, newest first. Unfinished ones never move the rotation. */
const finishedPlan = (all: WorkoutSession[]) =>
  all.filter(s => s.kind === 'plan' && s.completedAt && workoutById(s.workout)).sort(newestFirst);

/** True when a set has anything typed or ticked. */
export const hasEntries = (sets: Record<string, SetEntry[]>) =>
  Object.values(sets).some(l => l.some(s => s.done || s.kg != null || s.reps != null));

/** Next workout in the rotation after the last FINISHED plan session. Stays put until that one is finished. */
export function suggestedNext(all: WorkoutSession[]): string {
  const last = finishedPlan(all)[0];
  if (!last) return ROTATION[0];
  return ROTATION[(ROTATION.indexOf(last.workout!) + 1) % ROTATION.length];
}

/** Legs B alternates its main lift: the opposite of the last finished Legs B session. */
export function suggestedVariant(all: WorkoutSession[]): LegsVariant {
  const last = finishedPlan(all).find(s => s.workout === 'legsB');
  return last?.variant === 'deadlift' ? 'rdl' : 'deadlift';
}

/** Easy mode sticks: a new session inherits it from the latest finished plan session. */
export function inheritedEasy(all: WorkoutSession[]): boolean {
  return finishedPlan(all)[0]?.easy ?? false;
}

export function lastDoneOf(workoutId: string, all: WorkoutSession[]): WorkoutSession | undefined {
  return finishedPlan(all).find(s => s.workout === workoutId);
}

/** Sets done per fine muscle group over the last `days` days (today included). */
export function volumeSince(all: WorkoutSession[], days = 7): Record<VolumeGroup, number> {
  const since = new Date();
  since.setDate(since.getDate() - (days - 1));
  const from = dateKey(since);
  const out = Object.fromEntries(VOLUME_GROUPS.map(g => [g, 0])) as Record<VolumeGroup, number>;
  for (const s of all) {
    if (s.kind !== 'plan' || s.date < from) continue;
    for (const [id, list] of Object.entries(s.sets)) {
      const e = exerciseById(id);
      if (!e || e.optional) continue;
      const n = doneCount(list);
      for (const g of e.groups) out[g] += n;
    }
  }
  return out;
}

/** Planned sets per group for one full pass through the rotation (the plan's "week"). */
export function plannedVolume(): Record<VolumeGroup, number> {
  const out = Object.fromEntries(VOLUME_GROUPS.map(g => [g, 0])) as Record<VolumeGroup, number>;
  for (const w of PLAN) for (const e of exercisesFor(w, 'deadlift')) {
    if (e.optional) continue;
    for (const g of e.groups) out[g] += e.sets;
  }
  return out;
}
