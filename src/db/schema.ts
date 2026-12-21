import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';

export const events = sqliteTable('events', {
  id: text('id').primaryKey(),
  timestamp: text('timestamp').notNull(),
  domain: text('domain').notNull(),
  eventType: text('event_type').notNull(),
  data: text('data').notNull(),        // JSON stored as string
  metadata: text('metadata'),           // JSON stored as string
});

export const days = sqliteTable('days', {
  date: text('date').primaryKey(),
  tasks: text('tasks').notNull(),       // JSON string
  reflection: text('reflection').notNull().default(''),
  completed: integer('completed', { mode: 'boolean' })
    .notNull()
    .default(false),
});

export const challenge = sqliteTable('challenge', {
  id: integer('id').primaryKey(),
  startDate: text('start_date').notNull(),
  identityName: text('identity_name'),
  identityStatement: text('identity_statement'),
  identityPrinciples: text('identity_principles'),
});

export const books = sqliteTable('books', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  author: text('author').notNull(),
  status: text('status').notNull(),
  createdAt: text('created_at').notNull(),
  ratings: text('ratings'),
  overallRating: real('overall_rating'),
  coverUrl: text('cover_url'),
});

// A project plus every place it lives (local folders, GitHub, Kaggle, ...).
// `locations` is a JSON array of { id, kind, label, value }; `tags` a JSON array of strings.
export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  status: text('status').notNull().default('active'),
  tags: text('tags').notNull().default('[]'),
  locations: text('locations').notNull().default('[]'),
  notes: text('notes').notNull().default(''),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  lastOpenedAt: text('last_opened_at'),
});

// User-created study categories. Archived ones are hidden but kept so old sessions still resolve.
export const studyCategories = sqliteTable('study_categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: text('created_at').notNull(),
  archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
});

export const spanishState = sqliteTable('spanish_state', {
  id: integer('id').primaryKey(),
  currentLevel: integer('current_level').notNull().default(1),
});

export const languages = sqliteTable('languages', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  nativeName: text('native_name').notNull(),
  currentLevel: integer('current_level').notNull().default(1),
  createdAt: text('created_at').notNull(),
});


// One training session: a plan workout logged set by set, a sport, or a rest day.
// `sets` is a JSON object of exercise id -> [{ kg, reps, done }] (see src/domains/workouts.ts).
// Finishing a session writes one `workout_logged` event (its id goes in `eventId`), which is
// what reviews, the timeline and the daily Train task read.
export const workoutSessions = sqliteTable('workout_sessions', {
  id: text('id').primaryKey(),
  date: text('date').notNull(),               // local YYYY-MM-DD the session was started
  kind: text('kind').notNull(),               // 'plan' | 'sport' | 'rest'
  cycleId: text('cycle_id'),                  // workout_cycles.id when kind === 'plan'
  cycleTitle: text('cycle_title'),            // snapshot of cycle title when session was logged
  workout: text('workout'),                   // plan workout id, e.g. 'push'
  sport: text('sport'),                       // e.g. 'Badminton'
  variant: text('variant'),                   // Legs B main lift: 'deadlift' | 'rdl'
  easy: integer('easy', { mode: 'boolean' }).notNull().default(false),
  sets: text('sets').notNull().default('{}'),
  durationMin: integer('duration_min'),
  notes: text('notes').notNull().default(''),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  completedAt: text('completed_at'),
  eventId: text('event_id'),
});

// User-editable training cycles (each cycle has a title and a rotation of workouts).
export const workoutCycles = sqliteTable('workout_cycles', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  workouts: text('workouts').notNull().default('[]'),
  active: integer('active', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// Weekly and monthly reviews. `id` is "weekly:<monday>" or "monthly:<YYYY-MM>".
// `answers` is a JSON object of prompt key -> text. `lifts` (weekly only) is a JSON
// array of { exercise, weight, reps }: the last set of each lift done that week, in kg.
export const reviews = sqliteTable('reviews', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(),
  periodStart: text('period_start').notNull(),
  periodEnd: text('period_end').notNull(),
  answers: text('answers').notNull().default('{}'),
  rating: integer('rating'),
  lifts: text('lifts').notNull().default('[]'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});
