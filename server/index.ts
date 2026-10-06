import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import { db } from '../src/db';
import { challenge, days, events, books, spanishState, speakingState } from '../src/db/schema';
import { eq } from 'drizzle-orm';
import { registerProjectRoutes } from './projects';

const app = express();
app.use(cors());
app.use(express.json());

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
    
    // Delete existing challenge if any
    db.delete(challenge).run();
    
    // Insert new challenge
    db.insert(challenge).values({
      id: 1,
      startDate,
      identityName,
      identityStatement,
      identityPrinciples,
    }).run();
    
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
  const { id, title, author, totalPages, status, createdAt, ratings, overallRating } = req.body;
  const ratingsJson = ratings ? JSON.stringify(ratings) : null;
  db.insert(books).values({
    id,
    title,
    author,
    totalPages,
    status,
    createdAt,
    ratings: ratingsJson,
    overallRating: overallRating ?? null,
  }).run();
  res.json({ success: true });
});

app.patch('/api/books/:id', (req, res) => {
  const { status, ratings, overallRating } = req.body;
  const updateData: any = {};
  if (status !== undefined) updateData.status = status;
  if (ratings !== undefined) updateData.ratings = ratings ? JSON.stringify(ratings) : null;
  if (overallRating !== undefined) updateData.overallRating = overallRating;

  db.update(books).set(updateData).where(eq(books.id, req.params.id)).run();
  res.json({ success: true });
});

app.post('/api/books/:id/rate', (req, res) => {
  try {
    const { id } = req.params;
    const { ratings, overallRating } = req.body;

    if (!ratings || overallRating === undefined) {
      return res.status(400).json({ error: 'Ratings and overallRating required' });
    }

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

// Spanish state
app.get('/api/spanish', (req, res) => {
  let state = db.select().from(spanishState).get();
  if (!state) {
    db.insert(spanishState).values({ id: 1, currentLevel: 45 }).run();
    state = { id: 1, currentLevel: 45 };
  }
  res.json(state);
});

app.post('/api/spanish/level-up', (req, res) => {
  const current = db.select().from(spanishState).get();
  const newLevel = (current?.currentLevel || 1) + 1;
  db.update(spanishState).set({ currentLevel: newLevel }).where(eq(spanishState.id, 1)).run();
  res.json({ currentLevel: newLevel });
});

app.post('/api/spanish/reset', (req, res) => {
  db.update(spanishState).set({ currentLevel: 45 }).where(eq(spanishState.id, 1)).run();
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

// Speaking state
app.get('/api/speaking', (req, res) => {
  let state = db.select().from(speakingState).get();
  if (!state) {
    db.insert(speakingState).values({ id: 1, currentLevel: 1 }).run();
    state = { id: 1, currentLevel: 1 };
  }
  res.json(state);
});

app.post('/api/speaking/level-up', (req, res) => {
  const current = db.select().from(speakingState).get();
  const newLevel = (current?.currentLevel || 1) + 1;
  db.update(speakingState).set({ currentLevel: newLevel }).where(eq(speakingState.id, 1)).run();
  res.json({ currentLevel: newLevel });
});

registerProjectRoutes(app);

const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, () => {
  console.log(`🔥 Forge API running on http://localhost:${PORT}`);
});


// Book search via Google Books API
app.get('/api/books/search', async (req, res) => {
  try {
    const { q } = req.query;
    
    if (!q || typeof q !== 'string') {
      return res.status(400).json({ error: 'Query required' });
    }

    const apiKey = process.env.GOOGLE_BOOKS_API_KEY;
    const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=8&key=${apiKey}`;
    
    const response = await fetch(url);
    const data = await response.json();

    if (data.error) {
      console.error('Google API error:', data.error.message);
      return res.status(400).json({ error: data.error.message });
    }

    if (!data.items) {
      return res.json([]);
    }

    const books = data.items
      .filter((item: any) => item.volumeInfo?.title && item.volumeInfo?.authors)
      .map((item: any) => ({
        title: item.volumeInfo.title,
        author: item.volumeInfo.authors[0],
        coverUrl: item.volumeInfo.imageLinks?.thumbnail?.replace('http://', 'https://') || null,
        googleBooksId: item.id,
        allAuthors: item.volumeInfo.authors || []
      }));

    res.json(books);
  } catch (error) {
    console.error('Books search error:', error);
    res.status(500).json({ error: String(error) });
  }
});