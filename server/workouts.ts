import type { Express } from 'express';
import { randomUUID } from 'node:crypto';
import { desc, eq, isNull, and } from 'drizzle-orm';
import { db } from '../src/db';
import { events, workoutCycles, workoutSessions } from '../src/db/schema';
import { PLAN, SPORTS, VOLUME_GROUPS, exerciseById, forgeMusclesFor, workoutById } from '../src/domains/trainingPlan';
import type { PlanExercise, PlanWorkout, VolumeGroup } from '../src/domains/trainingPlan';
import { searchLocalExercises } from '../src/domains/exerciseCatalog';
import type { ExerciseTemplate } from '../src/domains/exerciseCatalog';

type SetEntry = { kg: number | null; reps: number | null; done: boolean };
type Row = typeof workoutSessions.$inferSelect;
type CycleRow = typeof workoutCycles.$inferSelect;

const KINDS = new Set(['plan', 'sport', 'rest']);
const VARIANTS = new Set(['deadlift', 'rdl']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VOLUME_GROUP_SET = new Set<string>(VOLUME_GROUPS);

const toJson = (r: Row) => ({ ...r, sets: JSON.parse(r.sets) as Record<string, SetEntry[]> });
const toCycleJson = (c: CycleRow) => ({ ...c, workouts: JSON.parse(c.workouts) as PlanWorkout[] });

/** Seed default Shoulder Block cycle and backfill historical plan sessions once. */
function ensureDefaultCycle(): CycleRow[] {
  const existing = db.select().from(workoutCycles).all();
  const now = new Date().toISOString();

  if (existing.length === 0) {
    db.insert(workoutCycles).values({
      id: 'shoulder-block',
      title: 'Shoulder Block',
      workouts: JSON.stringify(PLAN),
      active: true,
      createdAt: now,
      updatedAt: now,
    }).run();
  }

  db.update(workoutSessions)
    .set({ cycleId: 'shoulder-block', cycleTitle: 'Shoulder Block' })
    .where(and(eq(workoutSessions.kind, 'plan'), isNull(workoutSessions.cycleId)))
    .run();

  return db.select().from(workoutCycles).all().sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

function resolveCycleWorkout(
  workoutId: string | null | undefined,
  preferredCycleId?: string | null,
): { cycle: CycleRow | null; workout: PlanWorkout | undefined; allWorkouts: PlanWorkout[] } {
  const cycles = ensureDefaultCycle();
  const parsed = cycles.map(c => ({ row: c, workouts: JSON.parse(c.workouts) as PlanWorkout[] }));
  const allWorkouts = parsed.flatMap(c => c.workouts);

  if (preferredCycleId) {
    const target = parsed.find(c => c.row.id === preferredCycleId);
    const hit = target?.workouts.find(w => w.id === workoutId);
    if (target && hit) return { cycle: target.row, workout: hit, allWorkouts };
  }

  const active = parsed.find(c => c.row.active);
  if (active) {
    const hit = active.workouts.find(w => w.id === workoutId);
    if (hit) return { cycle: active.row, workout: hit, allWorkouts };
  }

  for (const c of parsed) {
    const hit = c.workouts.find(w => w.id === workoutId);
    if (hit) return { cycle: c.row, workout: hit, allWorkouts };
  }

  const fallback = workoutById(workoutId);
  return { cycle: active?.row ?? parsed[0]?.row ?? null, workout: fallback, allWorkouts: [...allWorkouts, ...PLAN] };
}

/** A number from 0 to 5000, or null for an empty box. */
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 5000 ? n : null;
};

/** Keeps known exercise ids (from any cycle or fallback plan) and well-formed sets. */
function cleanSets(raw: unknown, allowedWorkouts: PlanWorkout[]): Record<string, SetEntry[]> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const allowedIds = new Set(allowedWorkouts.flatMap(w => w.exercises.map(e => e.id)));
  const out: Record<string, SetEntry[]> = {};
  for (const [id, list] of Object.entries(raw)) {
    if ((!allowedIds.has(id) && !exerciseById(id)) || !Array.isArray(list)) continue;
    out[id] = list.slice(0, 20).map(s => ({ kg: num(s?.kg), reps: num(s?.reps), done: s?.done === true }));
  }
  return out;
}

function cleanWorkoutsInput(raw: unknown): PlanWorkout[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const out: PlanWorkout[] = [];
  for (const w of raw) {
    const name = String(w?.name ?? '').trim().slice(0, 60);
    if (!name || !Array.isArray(w?.exercises)) return null;
    const id = String(w?.id ?? '').trim().slice(0, 48) || randomUUID();
    const color = String(w?.color ?? '#ff6a2b').trim().slice(0, 24) || '#ff6a2b';
    const exercises: PlanExercise[] = [];
    for (const e of w.exercises) {
      const exName = String(e?.name ?? '').trim().slice(0, 80);
      if (!exName) continue;
      const exId = String(e?.id ?? '').trim().slice(0, 48) || randomUUID();
      const sets = Math.max(1, Math.min(12, Math.round(Number(e?.sets) || 3)));
      const rawRest = e?.rest === undefined || e?.rest === null || e?.rest === '' ? 90 : Number(e.rest);
      const rest = Number.isFinite(rawRest) ? Math.max(0, Math.min(600, Math.round(rawRest))) : 90;
      const groups = (Array.isArray(e?.groups) ? e.groups : [])
        .map((g: unknown) => String(g))
        .filter((g: string): g is VolumeGroup => VOLUME_GROUP_SET.has(g));
      exercises.push({
        id: exId,
        name: exName,
        muscles: String(e?.muscles ?? '').trim().slice(0, 120) || groups.join(', ') || 'General',
        sets,
        range: String(e?.range ?? '8–12').trim().slice(0, 24) || '8–12',
        rest,
        groups,
        unit: e?.unit === 's' || e?.unit === 'm' ? e.unit : 'reps',
        ...(e?.bodyweight ? { bodyweight: true } : {}),
        ...(e?.lower ? { lower: true } : {}),
        ...(e?.shoulder ? { shoulder: true } : {}),
        ...(e?.optional ? { optional: true } : {}),
        ...(e?.superset ? { superset: String(e.superset).slice(0, 8) } : {}),
        ...(e?.variant === 'deadlift' || e?.variant === 'rdl' ? { variant: e.variant } : {}),
        ...(e?.per ? { per: String(e.per).slice(0, 24) } : {}),
        ...(e?.note ? { note: String(e.note).slice(0, 240) } : {}),
        ...(e?.key ? { key: String(e.key).slice(0, 48) } : {}),
      });
    }
    const mainLift = String(w?.mainLift ?? '').trim().slice(0, 60) || exercises[0]?.name || name;
    out.push({ id, name, color, mainLift, exercises });
  }
  return out.length > 0 ? out : null;
}

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Marks a session finished and writes its `workout_logged` event, once. */
function finish(row: Row): Row {
  if (row.completedAt) return row;
  let workoutType: string;
  let muscles: string[];
  if (row.kind === 'rest') {
    workoutType = 'Rest';
    muscles = ['Rest'];
  } else if (row.kind === 'sport') {
    workoutType = row.sport ?? 'Sport';
    muscles = ['Sports'];
  } else {
    const { workout } = resolveCycleWorkout(row.workout, row.cycleId);
    const sets = JSON.parse(row.sets) as Record<string, SetEntry[]>;
    const done = new Set(Object.entries(sets).filter(([, l]) => l.some(s => s.done)).map(([id]) => id));
    workoutType = workout?.name ?? row.workout ?? 'Workout';
    muscles = workout ? forgeMusclesFor(workout, done) : ['Full body'];
  }
  const now = new Date().toISOString();
  const eventId = randomUUID();
  db.transaction(tx => {
    tx.insert(events).values({
      id: eventId,
      timestamp: now,
      domain: 'fitness',
      eventType: 'workout_logged',
      data: JSON.stringify({
        workoutType,
        muscles,
        sessionId: row.id,
        ...(row.cycleId ? { cycleId: row.cycleId } : {}),
        ...(row.cycleTitle ? { cycleTitle: row.cycleTitle } : {}),
        ...(row.sport ? { sport: row.sport } : {}),
        ...(row.durationMin ? { durationMin: row.durationMin } : {}),
      }),
      metadata: JSON.stringify({ source: 'train' }),
    }).run();
    tx.update(workoutSessions).set({ completedAt: now, eventId, updatedAt: now }).where(eq(workoutSessions.id, row.id)).run();
  });
  return { ...row, completedAt: now, eventId, updatedAt: now };
}

function mapWgerCategoryToGroups(category: string): VolumeGroup[] {
  const c = category.toLowerCase();
  if (c.includes('chest')) return ['Chest'];
  if (c.includes('back')) return ['Back'];
  if (c.includes('shoulder')) return ['Side delts'];
  if (c.includes('bicep') || c.includes('arm')) return ['Biceps'];
  if (c.includes('tricep')) return ['Triceps'];
  if (c.includes('leg') || c.includes('quad')) return ['Quads'];
  if (c.includes('calv')) return ['Calves'];
  if (c.includes('abs') || c.includes('core')) return ['Core'];
  return [];
}

export function registerWorkoutRoutes(app: Express) {
  const get = (id: string) => db.select().from(workoutSessions).where(eq(workoutSessions.id, id)).get();

  // Exercise keyword search: local catalog + optional live wger fallback
  app.get('/api/exercises/search', async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    if (!q) return res.json([]);
    const local = searchLocalExercises(q);
    const seen = new Set(local.map(e => e.name.toLowerCase()));

    try {
      const url = `https://wger.de/api/v2/exercise/search/?language=english&term=${encodeURIComponent(q)}`;
      const r = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (r.ok) {
        const body = (await r.json()) as { suggestions?: { data?: { name?: string; category?: string } }[] };
        const extra: ExerciseTemplate[] = [];
        for (const item of body.suggestions ?? []) {
          const name = String(item?.data?.name ?? '').trim();
          if (!name || seen.has(name.toLowerCase())) continue;
          seen.add(name.toLowerCase());
          const category = String(item?.data?.category ?? '').trim();
          const groups = mapWgerCategoryToGroups(category);
          extra.push({
            name,
            muscles: category || 'General',
            sets: 3,
            range: '8–12',
            rest: 90,
            groups,
            lower: groups.includes('Quads') || groups.includes('Hamstrings') || groups.includes('Calves'),
            shoulder: groups.some(g => g.includes('delts')),
            source: 'wger',
          });
          if (local.length + extra.length >= 16) break;
        }
        return res.json([...local, ...extra]);
      }
    } catch {
      // Offline or wger unreachable: return local catalog cleanly
    }

    res.json(local);
  });

  // Workout cycles
  app.get('/api/workouts/cycles', (_req, res) => {
    res.json(ensureDefaultCycle().map(toCycleJson));
  });

  app.post('/api/workouts/cycles', (req, res) => {
    ensureDefaultCycle();
    const title = String(req.body?.title ?? '').trim().slice(0, 80);
    const workouts = cleanWorkoutsInput(req.body?.workouts);
    const activate = req.body?.activate !== false;
    if (!title) return res.status(400).json({ error: 'Cycle title is required' });
    if (!workouts) return res.status(400).json({ error: 'At least one workout with a name is required' });

    const now = new Date().toISOString();
    const row: CycleRow = {
      id: randomUUID(),
      title,
      workouts: JSON.stringify(workouts),
      active: activate,
      createdAt: now,
      updatedAt: now,
    };
    db.transaction(tx => {
      if (activate) tx.update(workoutCycles).set({ active: false }).run();
      tx.insert(workoutCycles).values(row).run();
    });
    res.json(toCycleJson(row));
  });

  app.put('/api/workouts/cycles/:id', (req, res) => {
    ensureDefaultCycle();
    const existing = db.select().from(workoutCycles).where(eq(workoutCycles.id, req.params.id)).get();
    if (!existing) return res.status(404).json({ error: 'Cycle not found' });

    const title = String(req.body?.title ?? '').trim().slice(0, 80);
    const workouts = cleanWorkoutsInput(req.body?.workouts);
    const activate = req.body?.active;
    if (!title) return res.status(400).json({ error: 'Cycle title is required' });
    if (!workouts) return res.status(400).json({ error: 'At least one workout with a name is required' });

    const now = new Date().toISOString();
    const nextActive = typeof activate === 'boolean' ? activate : existing.active;
    db.transaction(tx => {
      if (nextActive) tx.update(workoutCycles).set({ active: false }).run();
      tx.update(workoutCycles)
        .set({ title, workouts: JSON.stringify(workouts), active: nextActive, updatedAt: now })
        .where(eq(workoutCycles.id, existing.id))
        .run();
    });
    const updated = db.select().from(workoutCycles).where(eq(workoutCycles.id, existing.id)).get()!;
    res.json(toCycleJson(updated));
  });

  app.post('/api/workouts/cycles/:id/activate', (req, res) => {
    ensureDefaultCycle();
    const existing = db.select().from(workoutCycles).where(eq(workoutCycles.id, req.params.id)).get();
    if (!existing) return res.status(404).json({ error: 'Cycle not found' });
    const now = new Date().toISOString();
    db.transaction(tx => {
      tx.update(workoutCycles).set({ active: false }).run();
      tx.update(workoutCycles).set({ active: true, updatedAt: now }).where(eq(workoutCycles.id, existing.id)).run();
    });
    res.json(toCycleJson({ ...existing, active: true, updatedAt: now }));
  });

  app.delete('/api/workouts/cycles/:id', (req, res) => {
    const all = ensureDefaultCycle();
    const existing = all.find(c => c.id === req.params.id);
    if (!existing) return res.status(404).json({ error: 'Cycle not found' });
    if (all.length <= 1) return res.status(409).json({ error: 'Keep at least one workout cycle' });
    if (existing.active) return res.status(409).json({ error: 'Switch to another cycle before deleting this one' });
    db.delete(workoutCycles).where(eq(workoutCycles.id, existing.id)).run();
    res.json({ success: true });
  });

  app.get('/api/workouts', (_req, res) => {
    ensureDefaultCycle();
    const rows = db.select().from(workoutSessions)
      .orderBy(desc(workoutSessions.date), desc(workoutSessions.createdAt)).all();
    res.json(rows.map(toJson));
  });

  /**
   * Starts a session. Body: { kind, cycleId?, workout?, sport?, variant?, easy?, durationMin?, date?, finish? }.
   * Sport and rest sessions are usually sent with finish: true and are done in one step.
   */
  app.post('/api/workouts', (req, res) => {
    const b = req.body ?? {};
    if (!KINDS.has(b.kind)) return res.status(400).json({ error: 'kind must be plan, sport or rest' });
    const resolved = b.kind === 'plan' ? resolveCycleWorkout(b.workout, b.cycleId) : null;
    if (b.kind === 'plan' && !resolved?.workout) return res.status(400).json({ error: 'Unknown workout' });
    if (b.kind === 'sport' && !SPORTS.includes(b.sport)) return res.status(400).json({ error: 'Unknown sport' });
    if (b.variant != null && !VARIANTS.has(b.variant)) return res.status(400).json({ error: 'Unknown variant' });
    if (b.date != null && !DATE_RE.test(b.date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });

    const allWorkouts = resolved?.allWorkouts ?? PLAN;
    const now = new Date().toISOString();
    const row: Row = {
      id: randomUUID(),
      date: b.date ?? localToday(),
      kind: b.kind,
      cycleId: b.kind === 'plan' ? (resolved?.cycle?.id ?? null) : null,
      cycleTitle: b.kind === 'plan' ? (resolved?.cycle?.title ?? null) : null,
      workout: b.kind === 'plan' ? b.workout : null,
      sport: b.kind === 'sport' ? b.sport : null,
      variant: b.kind === 'plan' && b.workout === 'legsB' ? (b.variant ?? 'deadlift') : null,
      easy: b.easy === true,
      sets: JSON.stringify((b.sets ? cleanSets(b.sets, allWorkouts) : null) ?? {}),
      durationMin: b.kind === 'sport' ? (num(b.durationMin) ? Math.round(num(b.durationMin)!) : null) : null,
      notes: String(b.notes ?? '').slice(0, 2000),
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      eventId: null,
    };
    db.insert(workoutSessions).values(row).run();
    res.json(toJson(b.finish === true ? finish(row) : row));
  });

  /** Saves logged sets and settings. Works on finished sessions too, to fix a typo later. */
  app.patch('/api/workouts/:id', (req, res) => {
    const row = get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Session not found' });
    const b = req.body ?? {};
    const patch: Partial<Row> = { updatedAt: new Date().toISOString() };
    if (b.sets !== undefined) {
      const { allWorkouts } = resolveCycleWorkout(row.workout, row.cycleId);
      const sets = cleanSets(b.sets, allWorkouts);
      if (!sets) return res.status(400).json({ error: 'Invalid sets' });
      patch.sets = JSON.stringify(sets);
    }
    if (b.easy !== undefined) patch.easy = b.easy === true;
    if (b.variant !== undefined) {
      if (row.workout !== 'legsB' || !VARIANTS.has(b.variant)) return res.status(400).json({ error: 'Unknown variant' });
      patch.variant = b.variant;
    }
    if (b.notes !== undefined) patch.notes = String(b.notes).slice(0, 2000);
    db.update(workoutSessions).set(patch).where(eq(workoutSessions.id, row.id)).run();
    res.json(toJson({ ...row, ...patch }));
  });

  app.post('/api/workouts/:id/finish', (req, res) => {
    const row = get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Session not found' });
    res.json(toJson(finish(row)));
  });

  /** Deletes a session and, if it was finished, its workout_logged event. */
  app.delete('/api/workouts/:id', (req, res) => {
    const row = get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Session not found' });
    db.transaction(tx => {
      if (row.eventId) tx.delete(events).where(eq(events.id, row.eventId)).run();
      tx.delete(workoutSessions).where(eq(workoutSessions.id, row.id)).run();
    });
    res.json({ success: true });
  });
}
