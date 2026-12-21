import path from 'node:path';
import { randomUUID } from 'node:crypto';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import * as schema from '../src/db/schema';
import { localDateKey } from '../src/engine/challenge';
import { addDays, openPeriod } from '../src/domains/reviews';

const SANDBOX_DB = path.resolve(process.cwd(), 'forge.sandbox.db');
const PROD_DB = path.resolve(process.cwd(), 'forge.db');

if (SANDBOX_DB === PROD_DB) {
  throw new Error('Refusing to seed production forge.db');
}

const sqlite = new Database(SANDBOX_DB);
const db = drizzle(sqlite, { schema });
migrate(db, { migrationsFolder: path.resolve(process.cwd(), 'src/db/migrations') });

// Wipe sandbox tables so re-seeding is clean and repeatable.
db.delete(schema.events).run();
db.delete(schema.days).run();
db.delete(schema.studyCategories).run();
db.delete(schema.reviews).run();
db.delete(schema.challenge).run();

function atLocal(dateKey: string, hour: number, minute = 0): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute, 0, 0);
}

const today = localDateKey();
const openWeek = openPeriod('weekly', today);
const openMonth = openPeriod('monthly', today);
const challengeStart = openMonth.start;

db.insert(schema.challenge).values({
  id: 1,
  startDate: challengeStart,
  identityName: 'Sandbox Builder',
  identityStatement: 'I show up consistently in the hours that matter.',
  identityPrinciples: 'Protect Q1 focus\nLog honest run windows',
}).run();

const categories = [
  { id: 'cat-dsa', name: 'DSA', createdAt: new Date().toISOString(), archived: false },
  { id: 'cat-sql', name: 'SQL', createdAt: new Date().toISOString(), archived: false },
  { id: 'cat-aiml', name: 'AI/ML', createdAt: new Date().toISOString(), archived: false },
  { id: 'cat-apt', name: 'Aptitude', createdAt: new Date().toISOString(), archived: false },
];
for (const c of categories) db.insert(schema.studyCategories).values(c).run();

const catById = new Map(categories.map(c => [c.id, c.name]));

type SegSpec = { sh: number; sm: number; eh: number; em: number };

function insertStudySession(
  dateKey: string,
  categoryId: string,
  topic: string,
  segs: SegSpec[],
  opts: { includeSegments?: boolean; autoSaved?: boolean } = {},
) {
  const includeSegments = opts.includeSegments ?? true;
  const isoSegments = segs.map(s => ({
    start: atLocal(dateKey, s.sh, s.sm).toISOString(),
    end: atLocal(dateKey, s.eh, s.em).toISOString(),
  }));
  const durationSec = isoSegments.reduce(
    (sum, s) => sum + Math.round((Date.parse(s.end) - Date.parse(s.start)) / 1000),
    0,
  );
  const startedAt = isoSegments[0].start;
  const timestamp = isoSegments[isoSegments.length - 1].end;

  db.insert(schema.events).values({
    id: randomUUID(),
    timestamp,
    domain: 'study',
    eventType: 'study_session',
    data: JSON.stringify({
      categoryId,
      category: catById.get(categoryId) ?? 'Study',
      topic,
      durationSec,
      startedAt,
      ...(includeSegments ? { segments: isoSegments } : {}),
      ...(opts.autoSaved ? { autoSaved: true } : {}),
    }),
    metadata: JSON.stringify({ source: opts.autoSaved ? 'auto-saved' : 'timer' }),
  }).run();
}

// Seed daily rows from openMonth.start through today.
const studyDates = new Set<string>();
const seedDay = (dateKey: string, completed: boolean) => {
  db.insert(schema.days).values({
    date: dateKey,
    tasks: JSON.stringify({
      read: completed,
      speak: completed,
      study: studyDates.has(dateKey),
      train: completed,
      spanish: completed,
      journal: completed,
    }),
    reflection: completed ? 'Sandbox day entry.' : '',
    completed,
  }).run();
};

// Today: only seed quarters that have already started relative to current local time
// so future quarters never show study time.
const now = new Date();
const nowMin = now.getHours() * 60 + now.getMinutes();
const clampedEnd = (h: number, m: number): { eh: number; em: number } | null => {
  const endMin = Math.min(h * 60 + m, nowMin - 2);
  return endMin > 0 ? { eh: Math.floor(endMin / 60), em: endMin % 60 } : null;
};
const addTodayIfStarted = (
  categoryId: string,
  topic: string,
  segs: SegSpec[],
) => {
  const valid: SegSpec[] = [];
  for (const s of segs) {
    const startMin = s.sh * 60 + s.sm;
    if (startMin >= nowMin - 5) continue;
    const end = clampedEnd(s.eh, s.em);
    if (!end) continue;
    if (end.eh * 60 + end.em > startMin) {
      valid.push({ sh: s.sh, sm: s.sm, eh: end.eh, em: end.em });
    }
  }
  if (valid.length > 0) {
    insertStudySession(today, categoryId, topic, valid);
    studyDates.add(today);
  }
};

addTodayIfStarted('cat-sql', 'Window Functions', [
  { sh: 9, sm: 15, eh: 10, em: 10 },
  { sh: 10, sm: 25, eh: 11, em: 5 },
]);
addTodayIfStarted('cat-dsa', 'Sliding Window', [
  { sh: 13, sm: 10, eh: 13, em: 55 },
]);
addTodayIfStarted('cat-aiml', 'Tool Use', [
  { sh: 15, sm: 20, eh: 16, em: 10 },
]);
addTodayIfStarted('cat-apt', 'Evening Review', [
  { sh: 18, sm: 30, eh: 19, em: 20 },
]);

// Open Weekly Review (Mon..Sun): strong Q1, moderate Q2, weak Q3, solid Q4 + 1 off-hours session.
const weekDays = Array.from({ length: 7 }, (_, i) => addDays(openWeek.start, i));
const weekPlan: { dayIdx: number; cat: string; topic: string; segs: SegSpec[]; includeSegments?: boolean }[] = [
  // Mon: Q1, Q2, Q4
  { dayIdx: 0, cat: 'cat-dsa', topic: 'Graphs', segs: [{ sh: 9, sm: 10, eh: 10, em: 30 }, { sh: 10, sm: 45, eh: 11, em: 30 }] },
  { dayIdx: 0, cat: 'cat-sql', topic: 'Joins', segs: [{ sh: 12, sm: 30, eh: 13, em: 20 }] },
  { dayIdx: 0, cat: 'cat-aiml', topic: 'Evals', segs: [{ sh: 18, sm: 15, eh: 19, em: 30 }] },
  // Tue: Q1, Q4
  { dayIdx: 1, cat: 'cat-sql', topic: 'CTEs', segs: [{ sh: 9, sm: 30, eh: 11, em: 0 }] },
  { dayIdx: 1, cat: 'cat-apt', topic: 'Probability', segs: [{ sh: 19, sm: 0, eh: 20, em: 10 }] },
  // Wed: Q1, Q2 (crosses into Q3), Q4 + off-hours
  { dayIdx: 2, cat: 'cat-dsa', topic: 'Trees', segs: [{ sh: 9, sm: 0, eh: 10, em: 45 }] },
  { dayIdx: 2, cat: 'cat-aiml', topic: 'RAG', segs: [{ sh: 14, sm: 20, eh: 15, em: 35 }] },
  { dayIdx: 2, cat: 'cat-sql', topic: 'Indexes', segs: [{ sh: 18, sm: 40, eh: 19, em: 25 }, { sh: 21, sm: 30, eh: 22, em: 15 }] },
  // Thu: Q1, Q2
  { dayIdx: 3, cat: 'cat-dsa', topic: 'DP', segs: [{ sh: 9, sm: 45, eh: 11, em: 15 }] },
  { dayIdx: 3, cat: 'cat-apt', topic: 'Verbal', segs: [{ sh: 12, sm: 15, eh: 13, em: 0 }] },
  // Fri: Q1, Q4
  { dayIdx: 4, cat: 'cat-aiml', topic: 'Agents', segs: [{ sh: 9, sm: 20, eh: 10, em: 50 }] },
  { dayIdx: 4, cat: 'cat-dsa', topic: 'Heap', segs: [{ sh: 18, sm: 10, eh: 19, em: 5 }] },
  // Sat: Q1, Q2, Q4 + 1 legacy session without segments
  { dayIdx: 5, cat: 'cat-sql', topic: 'JSON', segs: [{ sh: 10, sm: 0, eh: 11, em: 40 }] },
  { dayIdx: 5, cat: 'cat-dsa', topic: 'Greedy', segs: [{ sh: 13, sm: 0, eh: 13, em: 45 }] },
  { dayIdx: 5, cat: 'cat-aiml', topic: 'Legacy Note', segs: [{ sh: 17, sm: 0, eh: 17, em: 40 }], includeSegments: false },
  { dayIdx: 5, cat: 'cat-aiml', topic: 'Prompting', segs: [{ sh: 19, sm: 10, eh: 20, em: 20 }] },
  // Sun: off-hours morning only (tests off-hours + weak Sunday)
  { dayIdx: 6, cat: 'cat-apt', topic: 'Puzzles', segs: [{ sh: 7, sm: 30, eh: 8, em: 20 }] },
];

for (const item of weekPlan) {
  const dk = weekDays[item.dayIdx];
  if (dk === today) continue;
  insertStudySession(dk, item.cat, item.topic, item.segs, { includeSegments: item.includeSegments });
  studyDates.add(dk);
}

// Open Monthly Review (previous calendar month): varied Q1–Q4 pattern so gradients pop.
let cursor = openMonth.start;
let dayCounter = 0;
const fillSyntheticDay = (dk: string, idx: number) => {
  // Q1: almost every weekday + most weekends (strong bright green)
  if (idx % 6 !== 5) {
    insertStudySession(dk, idx % 2 === 0 ? 'cat-dsa' : 'cat-sql', 'Core Practice', [
      { sh: 9, sm: 15 + (idx % 20), eh: 10, em: 45 },
    ]);
    studyDates.add(dk);
  }
  // Q2: about half the days (medium green)
  if (idx % 2 === 0) {
    insertStudySession(dk, 'cat-sql', 'Queries', [
      { sh: 12, sm: 30, eh: 13, em: 15 + (idx % 30) },
    ]);
    studyDates.add(dk);
  }
  // Q3: sparse (light green)
  if (idx % 5 === 0) {
    insertStudySession(dk, 'cat-apt', 'Revision', [
      { sh: 15, sm: 30, eh: 16, em: 10 },
    ]);
    studyDates.add(dk);
  }
  // Q4: strong most days (bright green)
  if (idx % 3 !== 2) {
    insertStudySession(dk, 'cat-aiml', 'Papers & Build', [
      { sh: 18, sm: 30, eh: 19, em: 30 + (idx % 45) },
    ]);
    studyDates.add(dk);
  }
  // Occasional off-hours
  if (idx % 9 === 0) {
    insertStudySession(dk, 'cat-apt', 'Late Reading', [
      { sh: 21, sm: 15, eh: 22, em: 0 },
    ]);
  }
};

while (cursor <= openMonth.end) {
  if (!studyDates.has(cursor)) {
    fillSyntheticDay(cursor, dayCounter);
    if (dayCounter === 4) {
      insertStudySession(cursor, 'cat-dsa', 'Legacy Session', [
        { sh: 14, sm: 0, eh: 14, em: 30 },
      ], { includeSegments: false });
    }
  }
  dayCounter++;
  cursor = addDays(cursor, 1);
}

// Fill any gap between the end of openWeek and yesterday so the 7-day window is always populated.
let gapCursor = addDays(openWeek.end, 1);
while (gapCursor < today) {
  if (!studyDates.has(gapCursor)) {
    fillSyntheticDay(gapCursor, dayCounter++);
  }
  gapCursor = addDays(gapCursor, 1);
}

// Fill days table cleanly.
let d = challengeStart;
let i = 0;
while (d <= today) {
  const isToday = d === today;
  seedDay(d, !isToday && studyDates.has(d) && i % 4 !== 3);
  d = addDays(d, 1);
  i++;
}

console.log(`Seeded sandbox DB at ${SANDBOX_DB}`);
console.log(`  Today:         ${today}`);
console.log(`  Open week:     ${openWeek.start} .. ${openWeek.end}`);
console.log(`  Open month:    ${openMonth.start} .. ${openMonth.end}`);
const countRow = sqlite.prepare("SELECT count(*) as c FROM events WHERE domain = 'study'").get() as { c: number };
console.log(`  Study events:  ${countRow.c}`);
sqlite.close();
