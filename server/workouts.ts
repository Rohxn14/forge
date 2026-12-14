import type { Express } from 'express';
import { randomUUID } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { db } from '../src/db';
import { events, workoutSessions } from '../src/db/schema';
import { SPORTS, exerciseById, forgeMusclesFor, workoutById } from '../src/domains/trainingPlan';

type SetEntry = { kg: number | null; reps: number | null; done: boolean };
type Row = typeof workoutSessions.$inferSelect;

const KINDS = new Set(['plan', 'sport', 'rest']);
const VARIANTS = new Set(['deadlift', 'rdl']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const toJson = (r: Row) => ({ ...r, sets: JSON.parse(r.sets) as Record<string, SetEntry[]> });

/** A number from 0 to 5000, or null for an empty box. */
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 5000 ? n : null;
};

/** Keeps known exercise ids and well-formed sets only (at most 20 per exercise). */
function cleanSets(raw: unknown): Record<string, SetEntry[]> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Record<string, SetEntry[]> = {};
  for (const [id, list] of Object.entries(raw)) {
    if (!exerciseById(id) || !Array.isArray(list)) continue;
    out[id] = list.slice(0, 20).map(s => ({ kg: num(s?.kg), reps: num(s?.reps), done: s?.done === true }));
  }
  return out;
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
    const w = workoutById(row.workout)!;
    const sets = JSON.parse(row.sets) as Record<string, SetEntry[]>;
    const done = new Set(Object.entries(sets).filter(([, l]) => l.some(s => s.done)).map(([id]) => id));
    workoutType = w.name;
    muscles = forgeMusclesFor(w, done);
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
        workoutType, muscles, sessionId: row.id,
        ...(row.sport ? { sport: row.sport } : {}),
        ...(row.durationMin ? { durationMin: row.durationMin } : {}),
      }),
      metadata: JSON.stringify({ source: 'train' }),
    }).run();
    tx.update(workoutSessions).set({ completedAt: now, eventId, updatedAt: now }).where(eq(workoutSessions.id, row.id)).run();
  });
  return { ...row, completedAt: now, eventId, updatedAt: now };
}

export function registerWorkoutRoutes(app: Express) {
  const get = (id: string) => db.select().from(workoutSessions).where(eq(workoutSessions.id, id)).get();

  app.get('/api/workouts', (_req, res) => {
    const rows = db.select().from(workoutSessions)
      .orderBy(desc(workoutSessions.date), desc(workoutSessions.createdAt)).all();
    res.json(rows.map(toJson));
  });

  /**
   * Starts a session. Body: { kind, workout?, sport?, variant?, easy?, durationMin?, date?, finish? }.
   * Sport and rest sessions are usually sent with finish: true and are done in one step.
   */
  app.post('/api/workouts', (req, res) => {
    const b = req.body ?? {};
    if (!KINDS.has(b.kind)) return res.status(400).json({ error: 'kind must be plan, sport or rest' });
    if (b.kind === 'plan' && !workoutById(b.workout)) return res.status(400).json({ error: 'Unknown workout' });
    if (b.kind === 'sport' && !SPORTS.includes(b.sport)) return res.status(400).json({ error: 'Unknown sport' });
    if (b.variant != null && !VARIANTS.has(b.variant)) return res.status(400).json({ error: 'Unknown variant' });
    if (b.date != null && !DATE_RE.test(b.date)) return res.status(400).json({ error: 'date must be YYYY-MM-DD' });

    const now = new Date().toISOString();
    const row: Row = {
      id: randomUUID(),
      date: b.date ?? localToday(),
      kind: b.kind,
      workout: b.kind === 'plan' ? b.workout : null,
      sport: b.kind === 'sport' ? b.sport : null,
      variant: b.kind === 'plan' && b.workout === 'legsB' ? (b.variant ?? 'deadlift') : null,
      easy: b.easy === true,
      sets: JSON.stringify(cleanSets(b.sets) ?? {}),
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
      const sets = cleanSets(b.sets);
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
