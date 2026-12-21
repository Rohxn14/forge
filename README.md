# 🔥 Forge

**A local-first tracker for a 75-day (expanding to 150-day) identity challenge.**

You write down who you want to become. Forge then holds you to six daily tasks, each tied to a domain of your life: read, speak, study, train, Spanish and journal. A day only counts when all six are done and you've written a reflection. Miss a day and you lose a day off the count.

Everything lives in one SQLite file on your machine. Nothing is sent anywhere except book-search queries to Google Books.

---

## Features

### The challenge
- **Identity setup.** On first launch you define a name, an identity statement and a set of principles. You can edit these later from the Identity screen without losing any history.
- **Six daily tasks.** Each task is completed from its own screen by logging real activity, not by ticking a box on the home page.
- **Strict day counting.** Your day number is your streak through yesterday, plus one (75-day target, automatically expanding to `/ 150` once you pass Day 75). Each completed day adds one to the streak; each missed day takes one off (never below zero) instead of resetting it. Days roll over at local midnight.

### Domains

| Task | Screen | What you log |
| --- | --- | --- |
| **Read** | Reading | Reading sessions against your current book. You can only have one active book at a time, and starting another pauses it. |
| **Speak** | Speaking | Practice topics across four skills: Clarity, Argumentation, Storytelling and Persuasion. Each skill has a framework and a self-check, and topic difficulty rises as you complete more. |
| **Study** | Study | Timed deep-work sessions in categories you create. You can keep several timers at once, but only one runs. |
| **Train** | Fitness | Workouts from customizable cycles (with exercise search, set tracking, lift progression, and muscle volume), sports, or rest days. |
| **Language** | Language | Daily practice and Duolingo level tracking across Spanish, German, and any language you add. |
| **Journal** | Reflection | The daily reflection that closes out the day. |

### Study timers
- Timers show in the top bar, so a running or paused session is always visible.
- A timer that runs for 2 hours unattended is paused automatically.
- A timer left paused overnight is saved to the day it ran on, and that day's study task is marked done.

### Library
- Search for books through Google Books and get covers automatically, or add them by hand.
- Each book moves through wishlist → shelf → active → paused → completed. A book can only be deleted while it's still on your wishlist or shelf.
- When you finish a book you write a summary and rate it on five metrics: writing, ideas, structure, engagement and impact. Ratings are **locked once saved**, and only the overall score is shown afterwards. The metrics are defined in [`src/domains/ratingMetrics.ts`](src/domains/ratingMetrics.ts).
- The **Library** tab shows every book you've finished, shelved, or wishlisted as a cover, title, author and status. Click one to see its summary, move it to your shelf, or rate it if you haven't yet.

### Projects
- One place for every project you're working on, with each project linking to all the places it lives: local folders, GitHub, GitLab, Kaggle or any URL.
- Add a folder with the native folder picker, or **scan a directory** to find every git repo inside it and import them in one go. The GitHub or GitLab remote is detected from the repo.
- Open a project's folder in your file manager or in VS Code directly from Forge.

### Reviews
- **Weekly review.** Weeks run Monday to Sunday. Each Sunday a review of that week opens and stays open until the next Sunday replaces it. It shows the week's numbers next to the week before, asks four questions and a 1–10 rating, and includes the **lift log**.
- **Lift log.** Tick each exercise you did that week from a list grouped by muscle, and enter the weight (kg) and reps of your last set. Groups you trained that week come first, your previous numbers are shown and pre-filled, and you can add exercises that aren't on the list. The list lives in [`src/domains/lifts.ts`](src/domains/lifts.ts).
- **Monthly review.** On the 1st, a review of the previous month opens and stays open for the whole month. It adds a calendar of the month and how each lift changed across that month's weekly reviews.
- A review can be edited while it's open. Once it closes it's read-only. Home shows a banner while a review is waiting.

### Insights
- **Heatmap:** the Home screen shows your 75 days as a calendar of dots, shaded by how many tasks you did each day.
- **Journal** (from the Past entries button on the Journal task, or Ctrl+K): a month calendar of your reflections. Days with an entry are highlighted, and clicking one shows that entry.
- **Analytics:** completion rate, current streak, total study time and books finished.
- **Logs:** a searchable timeline of every event across all domains.

### Command palette
Press **Ctrl+K** to jump to any screen or open any project, or to log without leaving the page:

| Type | What it does |
| --- | --- |
| `read` | Log today's reading for your current book |
| `train chest tri` | Log a workout. Prefixes work, and `train rest` logs a rest day |
| `study dsa 45m two pointers` | Log 45 minutes in a study category, with optional notes. Also accepts `1.5h` and `1h30` |
| `study dsa` | Start that category's timer |
| `speak <topic>` | Log a speaking practice under your current skill |
| `language <name>` | Log practice for a language (e.g. `language german`) |
| `journal <text>` | Add a paragraph to today's journal entry |

Each one completes that day's task, the same as logging it from the task's own screen.

---

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Zustand, Recharts, lucide-react |
| Backend | Express 5, run with `tsx` and `nodemon` |
| Database | SQLite via `better-sqlite3` and Drizzle ORM, with migrations from `drizzle-kit` |

---

## Getting started

### Requirements
- Node.js 20 or later
- Optionally, a [Google Books API key](https://developers.google.com/books/docs/v1/using#APIKey) for book search

### Install and run

```bash
npm install
npm run dev:full
```

`dev:full` starts the API on **http://localhost:3001** and the app on **http://localhost:5173**. Open the app URL and you'll be taken to identity setup.

The database file `forge.db` is created in the project root the first time the server starts, and any pending migrations are applied then too.

### Environment variables

Create a `.env` file in the project root:

```env
# Needed for book search in the Library. Everything else works without it.
GOOGLE_BOOKS_API_KEY=your-key-here

# Optional. Defaults to 3001. The frontend currently expects 3001.
PORT=3001
```

`.env` and `forge.db` are both gitignored.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev:full` | Start the API and the frontend together |
| `npm run dev` | Frontend only (Vite) |
| `npm run server` | API only, restarting on changes |
| `npm run build` | Type-check and build the frontend to `dist/` |
| `npm run db:generate` | Generate a migration from changes to `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations without starting the server |
| `npm run db:studio` | Browse the database in Drizzle Studio |

---

## Project structure

```
server/
  index.ts           Express API: challenge, days, events, books, Spanish
  projects.ts        Project registry, folder scanning, open-in-editor
  study.ts           Study categories
  reviews.ts         Weekly and monthly reviews
  folderPicker.ts    Native "select folder" dialog
src/
  engine/            Challenge rules: day numbering and completion
  domains/           One module per domain (reading, speaking, study, ...)
  timer/             Study timer state and housekeeping
  store/             Zustand store (current day, screen, toasts)
  components/
    layout/          App shell, navigation, command palette
    screens/         Home, Journal, Reviews, Analytics, Logs, Library, Projects, Identity
    screens/domains/ One screen per daily task
    ui/              Shared components
  db/
    schema.ts        Drizzle schema
    migrations/      Generated SQL migrations
```

### Data model
- **`challenge`** holds the start date and your identity (name, statement, principles).
- **`days`** has one row per date, with the six task flags, the reflection and whether the day is complete.
- **`events`** is an append-only log of everything you do. Each event has a `domain`, an `eventType` and a JSON `data` payload. The Logs and Analytics screens are built from it.
- **`reviews`** has one row per weekly or monthly review, with the answers, the rating and (for weeks) the lifts.
- **`books`**, **`projects`**, **`study_categories`** and **`spanish_state`** hold the state for their screens.

### Changing the schema
Edit `src/db/schema.ts`, then run `npm run db:generate`. The server applies the new migration the next time it starts. Don't change the database by hand.

---

## Backing up

All your data is in `forge.db`. To back it up, stop the server and copy the file. Files named `forge.backup-*.db` are already gitignored, so you can keep copies in the project folder.
