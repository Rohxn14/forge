import type { Express } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../src/db';
import { reviews } from '../src/db/schema';

const KINDS = new Set(['weekly', 'monthly']);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

interface Lift { exercise: string; weight: number; reps: number }

const toRow = (r: typeof reviews.$inferSelect) => ({
  ...r,
  answers: JSON.parse(r.answers) as Record<string, string>,
  lifts: JSON.parse(r.lifts) as Lift[],
});

/** Keeps only well-formed lifts: a name, a weight of 0 or more (bodyweight), and at least one rep. */
const cleanLifts = (input: unknown): Lift[] | null => {
  if (input === undefined) return [];
  if (!Array.isArray(input)) return null;
  const out: Lift[] = [];
  for (const l of input) {
    const exercise = String(l?.exercise ?? '').trim().slice(0, 80);
    const weight = Number(l?.weight);
    const reps = Number(l?.reps);
    if (!exercise || !Number.isFinite(weight) || weight < 0 || weight > 1000 || !Number.isInteger(reps) || reps < 1 || reps > 200) return null;
    out.push({ exercise, weight: Math.round(weight * 100) / 100, reps });
  }
  return out;
};

const cleanAnswers = (input: unknown): Record<string, string> =>
  Object.fromEntries(
    Object.entries(input && typeof input === 'object' ? input : {})
      .map(([k, v]) => [k.slice(0, 40), String(v ?? '').slice(0, 20_000)]),
  );

export function registerReviewRoutes(app: Express) {
  app.get('/api/reviews', (_req, res) => {
    res.json(db.select().from(reviews).all().map(toRow));
  });

  // Create or update a review. The client decides which period is open for writing.
  app.put('/api/reviews/:id', (req, res) => {
    const { kind, periodStart, periodEnd, answers, rating, lifts } = req.body ?? {};
    if (!KINDS.has(kind)) return res.status(400).json({ error: 'Invalid review kind' });
    if (!DATE.test(periodStart ?? '') || !DATE.test(periodEnd ?? '') || periodStart > periodEnd) {
      return res.status(400).json({ error: 'Invalid review period' });
    }
    if (!req.params.id.startsWith(`${kind}:`)) return res.status(400).json({ error: 'Review id does not match its kind' });
    if (rating != null && !(Number.isInteger(rating) && rating >= 1 && rating <= 10)) {
      return res.status(400).json({ error: 'Rating must be a whole number from 1 to 10' });
    }
    const cleaned = cleanLifts(lifts);
    if (!cleaned) return res.status(400).json({ error: 'Each lift needs an exercise, a weight of 0 or more, and at least 1 rep' });

    const now = new Date().toISOString();
    const values = {
      kind,
      periodStart,
      periodEnd,
      answers: JSON.stringify(cleanAnswers(answers)),
      rating: rating ?? null,
      lifts: JSON.stringify(cleaned),
      updatedAt: now,
    };
    const existing = db.select().from(reviews).where(eq(reviews.id, req.params.id)).get();
    if (existing) db.update(reviews).set(values).where(eq(reviews.id, req.params.id)).run();
    else db.insert(reviews).values({ id: req.params.id, createdAt: now, ...values }).run();

    res.json(toRow(db.select().from(reviews).where(eq(reviews.id, req.params.id)).get()!));
  });
}
