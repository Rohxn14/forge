import type { Express } from 'express';
import { randomUUID } from 'node:crypto';
import { asc, eq } from 'drizzle-orm';
import { db } from '../src/db';
import { studyCategories } from '../src/db/schema';

const nameOf = (body: any): string => String(body?.name ?? '').trim().slice(0, 80);

export function registerStudyRoutes(app: Express) {
  const nameTaken = (name: string, exceptId?: string) =>
    db.select().from(studyCategories).where(eq(studyCategories.archived, false)).all()
      .some(c => c.id !== exceptId && c.name.toLowerCase() === name.toLowerCase());

  app.get('/api/study/categories', (_req, res) => {
    res.json(
      db.select().from(studyCategories)
        .where(eq(studyCategories.archived, false))
        .orderBy(asc(studyCategories.createdAt))
        .all(),
    );
  });

  app.post('/api/study/categories', (req, res) => {
    const name = nameOf(req.body);
    if (!name) return res.status(400).json({ error: 'Category name is required' });
    if (nameTaken(name)) return res.status(409).json({ error: `You already have a category called "${name}"` });

    const row = { id: randomUUID(), name, createdAt: new Date().toISOString(), archived: false };
    db.insert(studyCategories).values(row).run();
    res.json(row);
  });

  app.put('/api/study/categories/:id', (req, res) => {
    const name = nameOf(req.body);
    if (!name) return res.status(400).json({ error: 'Category name is required' });
    if (nameTaken(name, req.params.id)) return res.status(409).json({ error: `You already have a category called "${name}"` });

    const result = db.update(studyCategories).set({ name }).where(eq(studyCategories.id, req.params.id)).run();
    if (!result.changes) return res.status(404).json({ error: 'Category not found' });
    res.json({ id: req.params.id, name });
  });

  // Soft delete: hides the category but keeps it for the sessions that reference it.
  app.delete('/api/study/categories/:id', (req, res) => {
    db.update(studyCategories).set({ archived: true }).where(eq(studyCategories.id, req.params.id)).run();
    res.json({ success: true });
  });
}
