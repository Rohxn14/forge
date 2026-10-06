import Database from 'better-sqlite3';

const db = new Database('forge.db');

console.log('--- BEFORE RESET ---');
console.log('Books count:', db.prepare('SELECT COUNT(*) as count FROM books').get());
console.log('Reading events count:', db.prepare("SELECT COUNT(*) as count FROM events WHERE domain = 'reading'").get());
console.log('Non-reading events count:', db.prepare("SELECT COUNT(*) as count FROM events WHERE domain != 'reading'").get());
console.log('Days count:', db.prepare('SELECT COUNT(*) as count FROM days').get());
console.log('Challenge count:', db.prepare('SELECT COUNT(*) as count FROM challenge').get());
console.log('Spanish state:', db.prepare('SELECT * FROM spanish_state').all());
console.log('Speaking state:', db.prepare('SELECT * FROM speaking_state').all());

// Perform reset
console.log('\n--- PERFORMING RESET ---');

// 1. Delete non-reading events
const deleteEventsResult = db.prepare("DELETE FROM events WHERE domain != 'reading'").run();
console.log(`Deleted ${deleteEventsResult.changes} non-reading events.`);

// 2. Delete all daily tasks/reflections
const deleteDaysResult = db.prepare('DELETE FROM days').run();
console.log(`Deleted ${deleteDaysResult.changes} days entries.`);

// 3. Delete challenge data
const deleteChallengeResult = db.prepare('DELETE FROM challenge').run();
console.log(`Deleted ${deleteChallengeResult.changes} challenge entries.`);

// 4. Reset spanish_state
const deleteSpanishResult = db.prepare('DELETE FROM spanish_state').run();
console.log(`Deleted ${deleteSpanishResult.changes} spanish_state entries.`);

// 5. Reset speaking_state
const deleteSpeakingResult = db.prepare('DELETE FROM speaking_state').run();
console.log(`Deleted ${deleteSpeakingResult.changes} speaking_state entries.`);

console.log('\n--- AFTER RESET ---');
console.log('Books retained:', db.prepare('SELECT COUNT(*) as count FROM books').get());
console.log('Reading events retained:', db.prepare("SELECT COUNT(*) as count FROM events WHERE domain = 'reading'").get());
console.log('Remaining total events:', db.prepare('SELECT COUNT(*) as count FROM events').get());
console.log('Remaining days:', db.prepare('SELECT COUNT(*) as count FROM days').get());
console.log('Remaining challenge:', db.prepare('SELECT COUNT(*) as count FROM challenge').get());
