import { api } from '../api/client';
import {
  PLAN, VOLUME_GROUPS, exerciseById, exercisesFor, historyKey, rangeHigh, setsFor, workoutById,
} from './trainingPlan';
import type { LegsVariant, PlanExercise, PlanWorkout, VolumeGroup } from './trainingPlan';
import type { ExerciseTemplate } from './exerciseCatalog';
import { addDays, mondayOf } from './reviews';

export interface SetEntry {
  kg: number | null;
  reps: number | null;
  done: boolean;
}

export interface WorkoutSession {
  id: string;
  date: string;
  kind: 'plan' | 'sport' | 'rest';
  cycleId?: string | null;
  cycleTitle?: string | null;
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

export interface WorkoutCycle {
  id: string;
  title: string;
  workouts: PlanWorkout[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export const workoutsApi = {
  list: (): Promise<WorkoutSession[]> => api.getWorkouts(),
  start: (data: {
    kind: WorkoutSession['kind'];
    cycleId?: string;
    workout?: string;
    sport?: string;
    variant?: LegsVariant;
    easy?: boolean;
    durationMin?: number;
    sets?: Record<string, SetEntry[]>;
    finish?: boolean;
  }): Promise<WorkoutSession> => api.createWorkout(data),
  update: (id: string, data: Partial<Pick<WorkoutSession, 'sets' | 'easy' | 'variant' | 'notes'>>): Promise<WorkoutSession> =>
    api.updateWorkout(id, data),
  finish: (id: string): Promise<WorkoutSession> => api.finishWorkout(id),
  remove: (id: string) => api.deleteWorkout(id),
  listCycles: (): Promise<WorkoutCycle[]> => api.getWorkoutCycles(),
  createCycle: (data: { title: string; workouts: PlanWorkout[]; activate?: boolean }): Promise<WorkoutCycle> =>
    api.createWorkoutCycle(data),
  updateCycle: (id: string, data: { title: string; workouts: PlanWorkout[]; active?: boolean }): Promise<WorkoutCycle> =>
    api.updateWorkoutCycle(id, data),
  activateCycle: (id: string): Promise<WorkoutCycle> => api.activateWorkoutCycle(id),
  deleteCycle: (id: string): Promise<{ success: boolean }> => api.deleteWorkoutCycle(id),
  searchExercises: (q: string): Promise<ExerciseTemplate[]> => api.searchExercises(q),
};

/** Local YYYY-MM-DD */
export const dateKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const doneCount = (list: SetEntry[] | undefined) => (list ?? []).filter(s => s.done).length;

export function findWorkout(id: string | null | undefined, workouts: PlanWorkout[] = PLAN): PlanWorkout | undefined {
  if (!id) return undefined;
  return workouts.find(w => w.id === id) ?? workoutById(id);
}

export function findExercise(id: string, workouts: PlanWorkout[] = PLAN): PlanExercise | undefined {
  for (const w of workouts) {
    const hit = w.exercises.find(e => e.id === id);
    if (hit) return hit;
  }
  return exerciseById(id);
}

/** Sets done / sets planned, ignoring optional extras. */
export function progressOf(s: WorkoutSession, workouts: PlanWorkout[] = PLAN): { done: number; total: number } {
  const w = findWorkout(s.workout, workouts);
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
 * The most recent earlier session's sets for the same movement (by history key or exercise name), or null.
 * "Earlier" = any other session that isn't newer than this one.
 */
export function lastTimeFor(
  e: PlanExercise,
  current: WorkoutSession,
  all: WorkoutSession[],
  allKnownWorkouts: PlanWorkout[] = PLAN,
): SetEntry[] | null {
  const key = historyKey(e);
  const nameLower = e.name.trim().toLowerCase();
  const earlier = all.filter(s => s.id !== current.id && newestFirst(current, s) <= 0).sort(newestFirst);
  for (const s of earlier) {
    for (const [id, list] of Object.entries(s.sets)) {
      const other = findExercise(id, allKnownWorkouts);
      const matches = other && (historyKey(other) === key || other.name.trim().toLowerCase() === nameLower);
      if (matches && list.some(x => x.done)) return list;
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
const finishedPlan = (all: WorkoutSession[], workouts: PlanWorkout[] = PLAN) =>
  all.filter(s => s.kind === 'plan' && s.completedAt && findWorkout(s.workout, workouts)).sort(newestFirst);

/** True when a set has anything typed or ticked. */
export const hasEntries = (sets: Record<string, SetEntry[]>) =>
  Object.values(sets).some(l => l.some(s => s.done || s.kg != null || s.reps != null));

/** Next workout in the rotation after the last FINISHED plan session. Stays put until that one is finished. */
export function suggestedNext(all: WorkoutSession[], workouts: PlanWorkout[] = PLAN): string {
  const rotation = workouts.map(w => w.id);
  if (rotation.length === 0) return '';
  const last = finishedPlan(all, workouts)[0];
  if (!last) return rotation[0];
  const idx = rotation.indexOf(last.workout!);
  return idx === -1 ? rotation[0] : rotation[(idx + 1) % rotation.length];
}

/** Legs B alternates its main lift: the opposite of the last finished Legs B session. */
export function suggestedVariant(all: WorkoutSession[]): LegsVariant {
  const last = all
    .filter(s => s.kind === 'plan' && s.completedAt && s.workout === 'legsB')
    .sort(newestFirst)[0];
  return last?.variant === 'deadlift' ? 'rdl' : 'deadlift';
}

/** Easy mode sticks: a new session inherits it from the latest finished plan session. */
export function inheritedEasy(all: WorkoutSession[], workouts: PlanWorkout[] = PLAN): boolean {
  return finishedPlan(all, workouts)[0]?.easy ?? false;
}

export function lastDoneOf(workoutId: string, all: WorkoutSession[], workouts: PlanWorkout[] = PLAN): WorkoutSession | undefined {
  return finishedPlan(all, workouts).find(s => s.workout === workoutId);
}

/** Sets done per fine muscle group over the last `days` days (today included). */
export function volumeSince(
  all: WorkoutSession[],
  days = 7,
  allKnownWorkouts: PlanWorkout[] = PLAN,
): Record<VolumeGroup, number> {
  const since = new Date();
  since.setDate(since.getDate() - (days - 1));
  const from = dateKey(since);
  const out = Object.fromEntries(VOLUME_GROUPS.map(g => [g, 0])) as Record<VolumeGroup, number>;
  for (const s of all) {
    if (s.kind !== 'plan' || s.date < from) continue;
    for (const [id, list] of Object.entries(s.sets)) {
      const e = findExercise(id, allKnownWorkouts);
      if (!e || e.optional) continue;
      const n = doneCount(list);
      for (const g of e.groups) out[g] += n;
    }
  }
  return out;
}

/** Planned sets per group for one full pass through the rotation (the plan's "week"). */
export function plannedVolume(workouts: PlanWorkout[] = PLAN): Record<VolumeGroup, number> {
  const out = Object.fromEntries(VOLUME_GROUPS.map(g => [g, 0])) as Record<VolumeGroup, number>;
  for (const w of workouts) for (const e of exercisesFor(w, 'deadlift')) {
    if (e.optional) continue;
    for (const g of e.groups) out[g] += e.sets;
  }
  return out;
}

export interface WeeklyWorkoutBar {
  date: string;
  day: string;
  trained: 0 | 1;
  detail: string;
}

const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Mon–Sun bars for the week of `referenceDate`: 1 if a workout/sport was completed, 0 otherwise. */
export function weeklyWorkoutBars(
  sessions: WorkoutSession[],
  referenceDate: string = dateKey(),
  allKnownWorkouts: PlanWorkout[] = PLAN,
): WeeklyWorkoutBar[] {
  const mon = mondayOf(referenceDate);
  const byDate = new Map<string, WorkoutSession>();
  for (const s of sessions) {
    if (s.kind === 'rest') continue;
    if (s.kind === 'plan' && !s.completedAt) continue;
    if (!byDate.has(s.date)) byDate.set(s.date, s);
  }

  return WEEKDAY_NAMES.map((day, idx) => {
    const date = addDays(mon, idx);
    const hit = byDate.get(date);
    if (!hit) return { date, day, trained: 0, detail: 'No workout' };
    const detail = hit.kind === 'sport'
      ? (hit.sport ?? 'Sport')
      : (findWorkout(hit.workout, allKnownWorkouts)?.name ?? hit.workout ?? 'Workout');
    return { date, day, trained: 1, detail };
  });
}
