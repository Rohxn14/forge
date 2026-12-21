import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import { db } from '../src/db';
import { challenge, days, events, books, spanishState, languages } from '../src/db/schema';
import { eq } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { registerProjectRoutes } from './projects';
import { registerStudyRoutes } from './study';
import { registerReviewRoutes } from './reviews';
import { registerWorkoutRoutes } from './workouts';
import { calculateOverallRating, isValidRating } from '../src/domains/ratingMetrics';

// Apply any pending schema migrations (generated with `npm run db:generate`).
migrate(db, { migrationsFolder: './src/db/migrations' });

const app = express();
app.use(cors());
app.use(express.json());

// Book statuses: 'wishlist' = want to read/buy, 'shelf' = owned but not started, then active -> paused/completed.
const BOOK_STATUSES = new Set(['wishlist', 'shelf', 'active', 'paused', 'completed']);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Forge API running' });
});

// Challenge endpoints
app.get('/api/challenge', (req, res) => {
  const result = db.select().from(challenge).get();
  res.json(result || null);
});

app.post('/api/challenge', (req, res) => {
  try {
    const { startDate, identityName, identityStatement, identityPrinciples } = req.body;
    if (typeof startDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      return res.status(400).json({ error: 'Valid startDate (YYYY-MM-DD) is required' });
    }
    db.transaction((tx) => {
      tx.delete(challenge).run();
      tx.insert(challenge).values({
        id: 1,
        startDate,
        identityName,
        identityStatement,
        identityPrinciples,
      }).run();
    });
    res.json({ success: true });
  } catch (error) {
    console.error('Error creating challenge:', error);
    res.status(500).json({ error: String(error) });
  }
});

// Update identity only (keeps start date and all logged history)
app.patch('/api/challenge', (req, res) => {
  try {
    const { identityName, identityStatement, identityPrinciples } = req.body;
    if (!identityName?.trim() || !identityStatement?.trim()) {
      return res.status(400).json({ error: 'Name and statement are required' });
    }
    db.update(challenge)
      .set({ identityName, identityStatement, identityPrinciples: identityPrinciples ?? '' })
      .run();
    res.json({ success: true });
  } catch (error) {
    console.error('Error updating identity:', error);
    res.status(500).json({ error: String(error) });
  }
});

// Days endpoints
app.get('/api/days/:date', (req, res) => {
  try {
    const day = db.select().from(days).where(eq(days.date, req.params.date)).get();
    if (day) {
      // Parse tasks JSON back to object
      const parsed = {
        ...day,
        tasks: typeof day.tasks === 'string' ? JSON.parse(day.tasks) : day.tasks
      };
      res.json(parsed);
    } else {
      res.json(null);
    }
  } catch (error) {
    console.error('Error getting day:', error);
    res.status(500).json({ error: String(error) });
  }
});

app.post('/api/days', (req, res) => {
  try {
    const { date, tasks, reflection, completed } = req.body;
    
    // Check if day exists
    const existing = db.select().from(days).where(eq(days.date, date)).get();
    
    if (existing) {
      // Update existing day
      db.update(days)
        .set({ 
          tasks: typeof tasks === 'string' ? tasks : JSON.stringify(tasks),
          reflection: reflection || '', 
          completed: completed || false
        })
        .where(eq(days.date, date))
        .run();
    } else {
      // Insert new day
      db.insert(days).values({ 
        date, 
        tasks: typeof tasks === 'string' ? tasks : JSON.stringify(tasks),
        reflection: reflection || '', 
        completed: completed || false
      }).run();
    }
    
    res.json({ success: true });
  } catch (error) {
    console.error('Error saving day:', error);
    res.status(500).json({ error: String(error) });
  }
});

app.get('/api/days', (req, res) => {
  try {
    const allDays = db.select().from(days).all();
    // Parse tasks for each day
    const parsed = allDays.map(day => ({
      ...day,
      tasks: typeof day.tasks === 'string' ? JSON.parse(day.tasks) : day.tasks
    }));
    res.json(parsed);
  } catch (error) {
    console.error('Error getting all days:', error);
    res.status(500).json({ error: String(error) });
  }
});

// Events endpoints
app.post('/api/events', (req, res) => {
  try {
    const { id, timestamp, domain, eventType, data, metadata } = req.body;
    db.insert(events).values({ 
      id, 
      timestamp, 
      domain, 
      eventType, 
      data: JSON.stringify(data), 
      metadata: metadata ? JSON.stringify(metadata) : null 
    }).run();
    res.json({ success: true });
  } catch (error) {
    console.error('Error creating event:', error);
    res.status(500).json({ error: String(error) });
  }
});

app.get('/api/events', (req, res) => {
  const { domain } = req.query;
  let query = db.select().from(events);
  if (domain) {
    query = query.where(eq(events.domain, domain as string)) as any;
  }
  res.json(query.all());
});

// Books endpoints
app.get('/api/books', (req, res) => {
  const allBooks = db.select().from(books).all();
  const parsed = allBooks.map(b => ({
    ...b,
    ratings: typeof b.ratings === 'string' && b.ratings ? JSON.parse(b.ratings) : b.ratings,
  }));
  res.json(parsed);
});

app.post('/api/books', (req, res) => {
  const { id, title, author, status, createdAt, ratings, coverUrl } = req.body;
  if (!String(title ?? '').trim() || !String(author ?? '').trim()) {
    return res.status(400).json({ error: 'Title and author are required' });
  }
  if (!BOOK_STATUSES.has(status)) return res.status(400).json({ error: 'Invalid status' });
  if (ratings && !isValidRating(ratings)) {
    return res.status(400).json({ error: 'Invalid ratings' });
  }
  const ratingsJson = ratings ? JSON.stringify(ratings) : null;
  db.insert(books).values({
    id,
    title,
    author,
    status,
    createdAt,
    coverUrl: coverUrl || null,
    ratings: ratingsJson,
    overallRating: ratings ? calculateOverallRating(ratings) : null,
  }).run();
  res.json({ success: true });
});

app.patch('/api/books/:id', (req, res) => {
  // Ratings are write-once and only set through POST /api/books/:id/rate.
  const { status } = req.body;
  const updateData: any = {};
  if (status !== undefined) {
    if (!BOOK_STATUSES.has(status)) return res.status(400).json({ error: 'Invalid status' });
    updateData.status = status;
  }
  if (Object.keys(updateData).length === 0) return res.json({ success: true });

  db.update(books).set(updateData).where(eq(books.id, req.params.id)).run();
  res.json({ success: true });
});

// Only unstarted books (wishlist or shelf, no history) can be deleted.
app.delete('/api/books/:id', (req, res) => {
  const book = db.select().from(books).where(eq(books.id, req.params.id)).get();
  if (!book) return res.status(404).json({ error: 'Book not found' });
  if (book.status !== 'shelf' && book.status !== 'wishlist') {
    return res.status(409).json({ error: 'Only unstarted books on your wishlist or shelf can be removed' });
  }
  db.delete(books).where(eq(books.id, req.params.id)).run();
  res.json({ success: true });
});

app.post('/api/books/:id/rate', (req, res) => {
  try {
    const { id } = req.params;
    const { ratings } = req.body;

    if (!isValidRating(ratings)) {
      return res.status(400).json({ error: 'Every metric needs a whole-number rating from 1 to 5' });
    }

    const book = db.select().from(books).where(eq(books.id, id)).get();
    if (!book) return res.status(404).json({ error: 'Book not found' });
    if (book.ratings || book.overallRating) {
      return res.status(409).json({ error: 'This book has already been rated and the rating is locked' });
    }

    const overallRating = calculateOverallRating(ratings);
    const ratingsJson = JSON.stringify(ratings);

    // Update book in books table
    db.update(books)
      .set({ ratings: ratingsJson, overallRating })
      .where(eq(books.id, id))
      .run();

    // Update corresponding book_finished events in events table
    const finishedEvents = db.select().from(events)
      .where(eq(events.eventType, 'book_finished'))
      .all();

    for (const event of finishedEvents) {
      const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      if (data.bookId === id) {
        const updatedData = { ...data, ratings, overallRating };
        db.update(events)
          .set({ data: JSON.stringify(updatedData) })
          .where(eq(events.id, event.id))
          .run();
      }
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Error rating book:', error);
    res.status(500).json({ error: String(error) });
  }
});

function ensureLanguagesSeeded() {
  const existing = db.select().from(languages).all();
  const byId = new Set(existing.map(l => l.id));
  const now = new Date().toISOString();

  if (!byId.has('spanish')) {
    const legacy = db.select().from(spanishState).get();
    db.insert(languages).values({
      id: 'spanish',
      name: 'Spanish',
      nativeName: 'Español',
      currentLevel: legacy?.currentLevel ?? 45,
      createdAt: now,
    }).run();
  }

  if (!byId.has('german')) {
    db.insert(languages).values({
      id: 'german',
      name: 'German',
      nativeName: 'Deutsch',
      currentLevel: 1,
      createdAt: now,
    }).run();
  }

  const order = new Map<string, number>([['spanish', 0], ['german', 1]]);
  return db.select().from(languages).all().sort((a, b) => {
    const oa = order.get(a.id) ?? 2;
    const ob = order.get(b.id) ?? 2;
    if (oa !== ob) return oa - ob;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

// Languages
app.get('/api/languages', (req, res) => {
  res.json(ensureLanguagesSeeded());
});

app.post('/api/languages', (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const nativeName = String(req.body?.nativeName ?? '').trim() || name;
  const rawLevel = req.body?.currentLevel;
  const currentLevel = rawLevel === undefined ? 1 : Number(rawLevel);
  if (!name) return res.status(400).json({ error: 'Language name is required' });
  if (!Number.isInteger(currentLevel) || currentLevel < 1) {
    return res.status(400).json({ error: 'Level must be a whole number of 1 or higher' });
  }

  ensureLanguagesSeeded();
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || crypto.randomUUID();
  const existing = db.select().from(languages).where(eq(languages.id, slug)).get();
  if (existing) {
    return res.status(409).json({ error: `${name} is already added` });
  }

  const row = {
    id: slug,
    name,
    nativeName,
    currentLevel,
    createdAt: new Date().toISOString(),
  };
  db.insert(languages).values(row).run();
  res.json(row);
});

app.post('/api/languages/:id/level-up', (req, res) => {
  ensureLanguagesSeeded();
  const lang = db.select().from(languages).where(eq(languages.id, req.params.id)).get();
  if (!lang) return res.status(404).json({ error: 'Language not found' });

  const newLevel = lang.currentLevel + 1;
  db.update(languages).set({ currentLevel: newLevel }).where(eq(languages.id, lang.id)).run();
  if (lang.id === 'spanish') {
    const legacy = db.select().from(spanishState).get();
    if (legacy) db.update(spanishState).set({ currentLevel: newLevel }).where(eq(spanishState.id, 1)).run();
  }
  res.json({ ...lang, currentLevel: newLevel });
});

app.patch('/api/languages/:id', (req, res) => {
  ensureLanguagesSeeded();
  const lang = db.select().from(languages).where(eq(languages.id, req.params.id)).get();
  if (!lang) return res.status(404).json({ error: 'Language not found' });

  const level = Number(req.body?.currentLevel);
  if (!Number.isInteger(level) || level < 1) {
    return res.status(400).json({ error: 'Level must be a whole number of 1 or higher' });
  }
  db.update(languages).set({ currentLevel: level }).where(eq(languages.id, lang.id)).run();
  if (lang.id === 'spanish') {
    const legacy = db.select().from(spanishState).get();
    if (legacy) db.update(spanishState).set({ currentLevel: level }).where(eq(spanishState.id, 1)).run();
  }
  res.json({ ...lang, currentLevel: level });
});

// Spanish state (kept for backwards compatibility)
app.get('/api/spanish', (req, res) => {
  const langs = ensureLanguagesSeeded();
  const spanish = langs.find(l => l.id === 'spanish');
  res.json({ id: 1, currentLevel: spanish?.currentLevel ?? 45 });
});

app.post('/api/spanish/level-up', (req, res) => {
  ensureLanguagesSeeded();
  const spanish = db.select().from(languages).where(eq(languages.id, 'spanish')).get();
  const newLevel = (spanish?.currentLevel || 1) + 1;
  db.update(languages).set({ currentLevel: newLevel }).where(eq(languages.id, 'spanish')).run();
  const legacy = db.select().from(spanishState).get();
  if (legacy) db.update(spanishState).set({ currentLevel: newLevel }).where(eq(spanishState.id, 1)).run();
  res.json({ currentLevel: newLevel });
});

app.post('/api/spanish/reset', (req, res) => {
  ensureLanguagesSeeded();
  db.update(languages).set({ currentLevel: 45 }).where(eq(languages.id, 'spanish')).run();
  const legacy = db.select().from(spanishState).get();
  if (legacy) db.update(spanishState).set({ currentLevel: 45 }).where(eq(spanishState.id, 1)).run();
  res.json({ success: true, currentLevel: 45 });
});

// Book summaries
app.get('/api/books/summaries', (req, res) => {
  try {
    const finishedEvents = db.select().from(events)
      .where(eq(events.eventType, 'book_finished'))
      .all();

    const allBooksList = db.select().from(books).all();
    const booksMap = new Map(allBooksList.map(b => [b.id, b]));

    const summaries = finishedEvents
      .map(event => {
        const data = typeof event.data === 'string' 
          ? JSON.parse(event.data) 
          : event.data;
        const matchingBook = data.bookId ? booksMap.get(data.bookId) : null;
        const ratings = data.ratings || (matchingBook?.ratings ? JSON.parse(matchingBook.ratings) : null);
        const overallRating = data.overallRating ?? matchingBook?.overallRating ?? null;

        return {
          id: event.id,
          bookId: data.bookId || null,
          timestamp: event.timestamp,
          title: data.title || matchingBook?.title || 'Unknown Title',
          author: data.author || matchingBook?.author || 'Unknown Author',
          description: data.description || '',
          coverUrl: data.coverUrl || null,
          ratings,
          overallRating
        };
      })
      .filter(s => s.description);

    res.json(summaries);
  } catch (error) {
    res.status(500).json({ error: String(error) });
  }
});

// Book search via Google Books API (registered before app.listen)
app.get('/api/books/search', async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || typeof q !== 'string' || !q.trim()) {
      return res.status(400).json({ error: 'Query required' });
    }

    const apiKey = process.env.GOOGLE_BOOKS_API_KEY;
    const keyParam = apiKey ? `&key=${encodeURIComponent(apiKey)}` : '';
    const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q.trim())}&maxResults=8${keyParam}`;

    const response = await fetch(url);
    const data = await response.json().catch(() => null);

    if (!response.ok || data?.error) {
      const msg = data?.error?.message || `Google Books request failed (${response.status})`;
      console.error('Google API error:', msg);
      return res.status(response.status >= 400 ? response.status : 502).json({ error: msg });
    }

    if (!data?.items) {
      return res.json([]);
    }

    const booksResult = data.items
      .filter((item: any) => item.volumeInfo?.title && item.volumeInfo?.authors)
      .map((item: any) => ({
        title: item.volumeInfo.title,
        author: item.volumeInfo.authors[0],
        coverUrl: item.volumeInfo.imageLinks?.thumbnail?.replace('http://', 'https://') || null,
        googleBooksId: item.id,
        allAuthors: item.volumeInfo.authors || [],
      }));

    res.json(booksResult);
  } catch (error) {
    console.error('Books search error:', error);
    res.status(500).json({ error: String(error) });
  }
});

registerProjectRoutes(app);
registerStudyRoutes(app);
registerReviewRoutes(app);
registerWorkoutRoutes(app);

const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, () => {
  console.log(`🔥 Forge API running on http://localhost:${PORT}`);
});