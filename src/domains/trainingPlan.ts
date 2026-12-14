/**
 * The Shoulder Block training plan: six workouts, every muscle about twice a week, side
 * delts five times. Workouts aren't tied to weekdays; you pick one each session and the
 * screen suggests the next in ROTATION.
 *
 * Pure data and helpers, imported by both the Train screen and the server (which uses
 * `forgeMusclesFor` to describe a finished session).
 *
 * Exercise ids are stored in saved sessions, so never rename one; add new ids instead.
 * `key` links the same movement across workouts (every lateral raise shares "lat1") so
 * "last time" numbers carry over between them.
 */

/** Fine-grained groups for the sets-per-muscle chart. The first three are shoulder heads. */
export const VOLUME_GROUPS = [
  'Side delts', 'Rear delts', 'Front delts', 'Chest', 'Back', 'Biceps', 'Triceps',
  'Quads', 'Hamstrings', 'Calves', 'Core', 'Forearms',
] as const;
export type VolumeGroup = typeof VOLUME_GROUPS[number];

export interface PlanExercise {
  id: string;
  name: string;
  muscles: string;
  sets: number;
  /** Target per set: "4–6", "½ max", "30–40" */
  range: string;
  /** Rest after a set in seconds; 0 inside a superset means "go straight to the partner" */
  rest: number;
  /** Groups this exercise counts towards in the volume chart */
  groups: VolumeGroup[];
  unit?: 'reps' | 's' | 'm';
  /** Bodyweight: the kg column is added weight */
  bodyweight?: boolean;
  /** Lower body: progress in 5 kg steps instead of 2.5 */
  lower?: boolean;
  /** Shoulder work, marked in red */
  shoulder?: boolean;
  /** Optional extra: not counted in progress or volume */
  optional?: boolean;
  /** Superset tag, e.g. "A1"; same letter = done back to back */
  superset?: string;
  /** Legs B only: which main-lift variant this exercise belongs to */
  variant?: LegsVariant;
  per?: string;
  note?: string;
  key?: string;
}

export type LegsVariant = 'deadlift' | 'rdl';

export interface PlanWorkout {
  id: string;
  name: string;
  /** Accent colour (bumper-plate colours from the original plan) */
  color: string;
  mainLift: string;
  exercises: PlanExercise[];
}

type Opts = Partial<Omit<PlanExercise, 'id' | 'name' | 'muscles' | 'sets' | 'range' | 'rest' | 'groups'>>;
const E = (id: string, name: string, muscles: string, sets: number, range: string, rest: number, groups: VolumeGroup[], o: Opts = {}): PlanExercise =>
  ({ id, name, muscles, sets, range, rest, groups, unit: 'reps', ...o });
const easyPullUps = (id: string) =>
  E(id, 'Easy pull-ups', 'Lats, biceps (practice, never to failure)', 2, '½ max', 60, [], { bodyweight: true, optional: true, key: 'gtg' });

export const PLAN: PlanWorkout[] = [
  { id: 'push', name: 'Push', color: '#2563d9', mainLift: 'Bench press', exercises: [
    E('plyo', 'Plyo push-ups', 'Chest, triceps, front delts (power)', 3, '5', 120, [], { bodyweight: true }),
    E('bench', 'Bench press', 'Chest, front delts, triceps', 4, '4–6', 180, ['Chest']),
    E('incdb', 'Incline dumbbell press', 'Upper chest, front delts, triceps', 3, '8–10', 120, ['Chest']),
    E('cfly', 'Cable fly (decline or low-to-high)', 'Chest', 3, '12–15', 75, ['Chest']),
    E('dips', 'Dips', 'Lower chest, triceps, front delts', 3, '8–12', 120, ['Chest', 'Triceps'], { bodyweight: true }),
    E('lat1', 'Lateral raise', 'Side delts', 3, '12–15', 75, ['Side delts'], { shoulder: true }),
    E('tpd1', 'Triceps pushdown', 'Triceps (outer heads)', 3, '10–12', 75, ['Triceps']),
    E('skull', 'Skullcrusher (EZ bar)', 'Triceps (long head)', 3, '10–12', 75, ['Triceps'], { note: 'Lower with control. Drop this first if your elbows ache.' }),
  ] },
  { id: 'pull', name: 'Pull', color: '#1e9a52', mainLift: 'Pull-ups', exercises: [
    E('pu', 'Pull-ups', 'Lats, biceps, mid back, grip', 2, '5–8', 180, ['Back'], { bodyweight: true, note: 'Add weight once you get 10 clean reps.' }),
    E('pd1', 'Lat pulldown', 'Lats, biceps', 3, '10–12', 120, ['Back'], { key: 'pulldown' }),
    E('bbrow', 'Barbell row', 'Mid back, lats, rear delts, lower back', 3, '6–8', 150, ['Back']),
    E('csrow', 'Chest-supported row', 'Mid back, lats, rear delts', 3, '10–12', 120, ['Back']),
    E('rdf', 'Rear-delt fly', 'Rear delts, mid traps', 3, '15–20', 75, ['Rear delts'], { shoulder: true }),
    E('curl1', 'Curl', 'Biceps', 3, '10–12', 75, ['Biceps']),
    E('ham1', 'Hammer curl', 'Brachialis, forearms, biceps', 3, '10–12', 75, ['Biceps'], { key: 'hammer' }),
  ] },
  { id: 'legsA', name: 'Legs A', color: '#f2c12e', mainLift: 'Back squat', exercises: [
    E('box', 'Box jumps', 'Quads, glutes, calves (power)', 4, '3', 120, [], { bodyweight: true, lower: true }),
    E('squat', 'Back squat', 'Quads, glutes, adductors, lower back', 4, '4–6', 180, ['Quads'], { lower: true }),
    E('bss', 'Bulgarian split squat', 'Quads, glutes, adductors, glute medius', 3, '8–10', 120, ['Quads'], { lower: true, per: 'per leg' }),
    E('lext', 'Leg extension', 'Quads (incl. rectus femoris)', 3, '12–15', 75, ['Quads'], { lower: true }),
    E('lcurl', 'Seated leg curl', 'Hamstrings', 3, '10–12', 75, ['Hamstrings'], { lower: true }),
    E('calf1', 'Standing calf raise', 'Calves (gastrocnemius)', 4, '10–15', 60, ['Calves'], { lower: true }),
    E('lat2', 'Lateral raise', 'Side delts', 3, '15', 75, ['Side delts'], { shoulder: true, key: 'lat1' }),
    E('crunch', 'Cable crunch', 'Abs', 3, '12–15', 60, ['Core']),
    E('pallof', 'Pallof press', 'Obliques, deep core', 2, '10–12', 45, ['Core'], { per: 'per side' }),
    easyPullUps('gtg1'),
    E('abd1', 'Hip abduction machine', 'Glute medius', 2, '15', 60, [], { optional: true, lower: true, key: 'abd' }),
    E('tib1', 'Tibialis raises', 'Shins (tibialis)', 2, '15–20', 60, [], { optional: true, lower: true, bodyweight: true, key: 'tib' }),
  ] },
  { id: 'delts', name: 'Shoulders + arms', color: '#e0382d', mainLift: 'Overhead press', exercises: [
    E('extrot', 'Cable external rotation (warm-up)', 'Rotator cuff', 2, '15', 45, [], { shoulder: true }),
    E('ohp', 'Overhead press', 'Front delts, side delts, triceps', 4, '6–8', 180, ['Front delts'], { shoulder: true }),
    E('clat', 'Cable lateral raise', 'Side delts', 4, '12–20', 75, ['Side delts'], { shoulder: true }),
    E('rpd', 'Reverse pec deck', 'Rear delts, mid traps', 3, '15–20', 75, ['Rear delts'], { shoulder: true }),
    E('icurl', 'Incline or Bayesian curl', 'Biceps (long head)', 3, '10–12', 0, ['Biceps'], { superset: 'A1' }),
    E('ohext', 'Overhead cable triceps extension', 'Triceps (long head)', 3, '10–12', 90, ['Triceps'], { superset: 'A2' }),
    E('pcurl', 'Cable or preacher curl', 'Biceps (short head)', 3, '10–12', 0, ['Biceps'], { superset: 'B1' }),
    E('rope', 'Rope pushdown', 'Triceps (outer heads)', 3, '10–12', 90, ['Triceps'], { superset: 'B2' }),
    E('ham2', 'Hammer curl', 'Brachialis, forearms', 2, '10–12', 0, ['Biceps'], { superset: 'C1', key: 'hammer' }),
    E('wrist', 'Wrist curl + reverse wrist curl', 'Forearm flexors and extensors', 2, '15–20', 60, ['Forearms'], { superset: 'C2', per: 'each' }),
  ] },
  { id: 'upper', name: 'Upper', color: '#c9cbd0', mainLift: 'Incline Smith press', exercises: [
    E('ismith', 'Incline Smith press', 'Upper chest, front delts, triceps', 3, '8–10', 0, ['Chest'], { superset: 'A1' }),
    E('pd2', 'Lat pulldown', 'Lats, biceps', 3, '10–12', 105, ['Back'], { superset: 'A2', key: 'pulldown' }),
    E('cfly2', 'Cable fly', 'Chest', 3, '12–15', 0, ['Chest'], { superset: 'B1', key: 'cfly' }),
    E('crow', 'Seated cable row', 'Mid back, lats, rear delts', 3, '10–12', 90, ['Back'], { superset: 'B2' }),
    E('lat3', 'Lateral raise', 'Side delts', 3, '15–20', 0, ['Side delts'], { superset: 'C1', shoulder: true, key: 'lat1' }),
    E('fpull', 'Face pull', 'Rear delts, rotator cuff, mid traps', 3, '15', 90, ['Rear delts'], { superset: 'C2', shoulder: true }),
    E('ccurl', 'Cable curl', 'Biceps', 3, '12–15', 0, ['Biceps'], { superset: 'D1', note: 'A top-up after Shoulders + arms: stop 1–2 reps short of failure.' }),
    E('tpd2', 'Pushdown or overhead extension', 'Triceps', 3, '12–15', 75, ['Triceps'], { superset: 'D2' }),
  ] },
  { id: 'legsB', name: 'Legs B', color: '#f2c12e', mainLift: 'Deadlift or Romanian deadlift', exercises: [
    E('broad', 'Broad jumps', 'Glutes, hamstrings, quads (power)', 3, '3', 120, [], { bodyweight: true, lower: true }),
    E('dl', 'Deadlift', 'Glutes, hamstrings, lower back, traps, grip', 3, '3–5', 180, ['Hamstrings'], { lower: true, variant: 'deadlift' }),
    E('rdl', 'Romanian deadlift', 'Hamstrings, glutes, lower back', 3, '6–8', 150, ['Hamstrings'], { lower: true, variant: 'rdl' }),
    E('lpress', 'Leg press', 'Quads, glutes', 3, '10–12', 120, ['Quads'], { lower: true }),
    E('nordic', 'Nordic curl', 'Hamstrings', 3, '4–6', 120, ['Hamstrings'], { bodyweight: true, lower: true, note: 'Use lying leg curls until you can control the lowering.' }),
    E('scalf', 'Seated calf raise', 'Calves (soleus)', 4, '12–15', 60, ['Calves'], { lower: true }),
    E('lat4', 'Lateral raise', 'Side delts', 3, '15–20', 75, ['Side delts'], { shoulder: true, key: 'lat1' }),
    E('hlr', 'Hanging leg raise', 'Abs, hip flexors', 3, '10–15', 60, ['Core'], { bodyweight: true }),
    E('cph', 'Copenhagen plank', 'Adductors, obliques', 2, '20–30', 45, ['Core'], { bodyweight: true, unit: 's', per: 'per side' }),
    E('farmer', "Farmer's carry", 'Grip, forearms, traps, core', 3, '30–40', 60, ['Forearms'], { unit: 'm', note: 'kg is per hand.' }),
    easyPullUps('gtg2'),
    E('abd2', 'Hip abduction machine', 'Glute medius', 2, '15', 60, [], { optional: true, lower: true, key: 'abd' }),
    E('tib2', 'Tibialis raises', 'Shins (tibialis)', 2, '15–20', 60, [], { optional: true, lower: true, bodyweight: true, key: 'tib' }),
    E('shrug', 'Shrugs', 'Upper traps', 2, '12–15', 60, [], { optional: true }),
  ] },
];

/** Suggested order. After the last one it wraps to the first. */
export const ROTATION = PLAN.map(w => w.id);

export const SPORTS = ['Badminton', 'Football', 'Basketball'] as const;

export const RULES: [string, string][] = [
  ['Rest', 'Main lifts 2–3 min, other compounds 1.5–2 min, isolation 60–90 s, core 45–60 s. Ticking a set starts the right timer.'],
  ['Effort', 'Main lifts: stop with 1–2 reps left. Isolation: take the last set to failure.'],
  ['Progress', 'Top of the rep range on every set, then add 2.5 kg (upper) or 5 kg (lower). The log flags it for you.'],
  ['Jumps', 'First after the warm-up, max effort, full rest. Stop the set when height or distance drops.'],
  ['Sport', 'Not the evening before a leg day. Two matches in a week: halve the jump sets.'],
  ['Easy mode', 'Every 6–8 weeks, or sooner if lifts stall or joints ache. It halves every set count until you switch it off.'],
  ['Warm-up', '5 min of light movement, then 2–3 lighter sets before the main lift.'],
  ['Shoulder', 'Pain at the front of the joint when pressing: cut overhead press first, keep the raises.'],
];

const BY_ID = new Map(PLAN.map(w => [w.id, w]));
const EXERCISE_BY_ID = new Map(PLAN.flatMap(w => w.exercises.map(e => [e.id, e] as const)));

export const workoutById = (id: string | null | undefined) => (id ? BY_ID.get(id) : undefined);
export const exerciseById = (id: string) => EXERCISE_BY_ID.get(id);
/** Shared history key: the same movement in different workouts */
export const historyKey = (e: PlanExercise) => e.key ?? e.id;

/** Exercises shown for a workout (Legs B shows only the chosen main-lift variant). */
export function exercisesFor(w: PlanWorkout, variant: LegsVariant | null): PlanExercise[] {
  return w.exercises.filter(e => !e.variant || e.variant === (variant ?? 'deadlift'));
}

/** Sets to do: easy mode halves them, rounding up. */
export const setsFor = (e: PlanExercise, easy: boolean) => (easy ? Math.ceil(e.sets / 2) : e.sets);

const numbers = (range: string) => range.match(/\d+(\.\d+)?/g)?.map(Number) ?? [];
/** Lowest number in a range ("8–10" -> 8), or null for "½ max" */
export const rangeLow = (range: string) => numbers(range)[0] ?? null;
/** Highest number in a range ("8–10" -> 10) */
export const rangeHigh = (range: string) => numbers(range).at(-1) ?? null;

/** Forge's coarse muscle groups (as used by reviews and the old Train chips) for each fine group. */
const TO_FORGE: Record<VolumeGroup, string> = {
  'Side delts': 'Shoulders', 'Rear delts': 'Shoulders', 'Front delts': 'Shoulders',
  Chest: 'Chest', Back: 'Back', Biceps: 'Biceps', Triceps: 'Triceps', Forearms: 'Forearms',
  Quads: 'Legs', Hamstrings: 'Legs', Calves: 'Legs', Core: 'Abs',
};

/**
 * Forge muscle groups trained in a session: those of every exercise with at least one
 * set done, in plan order. Falls back to the whole workout's groups if nothing was ticked.
 */
export function forgeMusclesFor(w: PlanWorkout, doneExerciseIds: Set<string>): string[] {
  const pick = (all: boolean) => {
    const out: string[] = [];
    for (const e of w.exercises) {
      if (!all && !doneExerciseIds.has(e.id)) continue;
      if (all && e.optional) continue;
      for (const g of e.groups) if (!out.includes(TO_FORGE[g])) out.push(TO_FORGE[g]);
    }
    return out;
  };
  const done = pick(false);
  return done.length ? done : pick(true);
}
