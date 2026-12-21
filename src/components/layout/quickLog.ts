import type { Book } from '../../domains/reading';
import type { StudyCategory } from '../../domains/study';
import type { Language } from '../../domains/language';
import { formatDuration } from '../../domains/study';
import { MUSCLE_GROUPS, OTHER_ACTIVITIES, REST_DAY } from '../../domains/fitness';
import type { WorkoutPart } from '../../domains/fitness';

/**
 * Parses command-palette input into quick-log actions. Pure: the palette supplies
 * the context and decides how to run each action.
 *
 *   read                         log today's reading for the current book
 *   train chest tri              log a workout (prefixes are fine; "rest" for a rest day)
 *   study dsa 45m two pointers   log 45 minutes in a category, with notes
 *   study dsa                    start that category's timer
 *   speak why I'm learning ML    log a speaking topic under the current skill
 *   language german              log language practice (e.g. Spanish, German)
 *   journal felt sharp today     add a paragraph to today's journal
 */

export type QuickAction =
  | { type: 'read'; book: Book }
  | { type: 'train'; parts: WorkoutPart[] }
  | { type: 'study-log'; category: StudyCategory; durationSec: number; notes: string }
  | { type: 'study-start'; category: StudyCategory }
  | { type: 'speak'; topic: string }
  | { type: 'language'; language: Language }
  | { type: 'journal'; text: string };

export interface QuickItem {
  key: string;
  label: string;
  /** Short grey text on the right */
  detail?: string;
  /** Runs this action on Enter */
  action?: QuickAction;
  /** Replaces the input with this text on Enter (autocomplete) */
  fill?: string;
}

export const COMMANDS = [
  { name: 'read', usage: 'read', help: "Log today's reading" },
  { name: 'train', usage: 'train chest triceps', help: 'Log a workout' },
  { name: 'study', usage: 'study <category> 45m', help: 'Log study time or start a timer' },
  { name: 'speak', usage: 'speak <topic>', help: 'Log a speaking practice' },
  { name: 'language', usage: 'language <name>', help: 'Log language practice' },
  { name: 'journal', usage: 'journal <text>', help: "Add to today's journal" },
] as const;

export interface QuickContext {
  activeBook: Book | null;
  categories: StudyCategory[];
  languages: Language[];
}

const WORKOUT_PARTS: WorkoutPart[] = [...MUSCLE_GROUPS, ...OTHER_ACTIVITIES, REST_DAY];

/** "45", "45m", "1.5h", "1h30", "1h 30m" -> seconds, plus whatever follows. */
export function parseDuration(text: string): { sec: number; rest: string } | null {
  let m = text.match(/^(\d+)\s*h(?:rs?|ours?)?\s*(\d+)\s*m?(?:ins?|inutes?)?(?=\s|$)\s*(.*)$/i);
  if (m) return { sec: Number(m[1]) * 3600 + Number(m[2]) * 60, rest: m[3] };
  m = text.match(/^(\d+(?:\.\d+)?)\s*h(?:rs?|ours?)?(?=\s|$)\s*(.*)$/i);
  if (m) return { sec: Math.round(Number(m[1]) * 3600), rest: m[2] };
  m = text.match(/^(\d+)\s*(?:m|mins?|minutes?)?(?=\s|$)\s*(.*)$/i);
  if (m) return { sec: Number(m[1]) * 60, rest: m[2] };
  return null;
}

const MAX_STUDY_SEC = 12 * 3600;

const clip = (s: string, n = 48) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function parseQuickLog(input: string, ctx: QuickContext): QuickItem[] {
  const q = input.trimStart();
  if (!q) return [];
  const space = q.search(/\s/);
  const word = (space === -1 ? q : q.slice(0, space)).toLowerCase();
  const rest = space === -1 ? '' : q.slice(space).trim();
  const command = COMMANDS.find(c => c.name === word);

  // Still typing the command word: offer to complete it.
  if (!command || (space === -1 && command.name !== 'read')) {
    if (space !== -1) return [];
    return COMMANDS.filter(c => c.name.startsWith(word))
      .map(c => ({ key: `cmd-${c.name}`, label: c.usage, detail: c.help, fill: `${c.name} ` }));
  }

  switch (command.name) {
    case 'read':
      return ctx.activeBook
        ? [{ key: 'read', label: `Log today's reading: ${ctx.activeBook.title}`, detail: 'Read', action: { type: 'read', book: ctx.activeBook } }]
        : [{ key: 'read-none', label: 'No book in progress. Start one on the Read screen first.' }];

    case 'language': {
      const lower = rest.toLowerCase();
      const matches = lower
        ? ctx.languages.filter(l => l.name.toLowerCase().startsWith(lower) || l.id.startsWith(lower))
        : ctx.languages;
      if (matches.length === 0) {
        return [{ key: 'lang-none', label: `No matching language (${ctx.languages.map(l => l.name).join(', ')})` }];
      }
      return matches.map(l => ({
        key: `lang-${l.id}`,
        label: `Log ${l.name} practice`,
        detail: 'Language',
        action: { type: 'language', language: l },
      }));
    }

    case 'train': {
      const tokens = rest.toLowerCase().split(/[\s,+&]+/).filter(Boolean);
      if (tokens.length === 0) {
        return [{ key: 'train-help', label: `Name what you trained: ${WORKOUT_PARTS.map(p => p.toLowerCase()).join(', ')}` }];
      }
      const parts: WorkoutPart[] = [];
      const unknown: string[] = [];
      for (const t of tokens) {
        const hit = WORKOUT_PARTS.find(p => p.toLowerCase().startsWith(t));
        if (!hit) unknown.push(t);
        else if (!parts.includes(hit)) parts.push(hit);
      }
      if (unknown.length) return [{ key: 'train-unknown', label: `Not a muscle group: ${unknown.join(', ')}` }];
      if (parts.includes(REST_DAY) && parts.length > 1) return [{ key: 'train-rest', label: 'A rest day goes on its own' }];
      return [{ key: 'train', label: `Log workout: ${parts.join(' + ')}`, detail: 'Train', action: { type: 'train', parts } }];
    }

    case 'study': {
      if (ctx.categories.length === 0) return [{ key: 'study-none', label: 'Create a study category on the Study screen, or mark a project active, first.' }];
      const lower = rest.toLowerCase();
      // Longest category name the input starts with, so "ML Ops" wins over "ML".
      const category = [...ctx.categories]
        .sort((a, b) => b.name.length - a.name.length)
        .find(c => lower === c.name.toLowerCase() || lower.startsWith(`${c.name.toLowerCase()} `));
      if (!category) {
        return ctx.categories
          .filter(c => c.name.toLowerCase().includes(lower))
          .map(c => ({ key: `study-pick-${c.id}`, label: `study ${c.name}`, detail: c.projectId ? 'Pick project' : 'Pick category', fill: `study ${c.name} ` }));
      }
      const after = rest.slice(category.name.length).trim();
      if (!after) {
        return [
          { key: 'study-start', label: `Start the ${category.name} timer`, detail: 'Study', action: { type: 'study-start', category } },
          { key: 'study-hint', label: `Or add a duration to log time: study ${category.name} 45m` },
        ];
      }
      const d = parseDuration(after);
      if (!d) return [{ key: 'study-bad', label: 'Start with a duration, like 45m, 1.5h or 1h30' }];
      if (d.sec <= 0 || d.sec > MAX_STUDY_SEC) return [{ key: 'study-range', label: 'Duration must be between 1 minute and 12 hours' }];
      const notes = d.rest.trim();
      return [{
        key: 'study-log',
        label: `Log ${formatDuration(d.sec)} of ${category.name}${notes ? `: ${clip(notes)}` : ''}`,
        detail: 'Study',
        action: { type: 'study-log', category, durationSec: d.sec, notes },
      }];
    }

    case 'speak':
      return rest
        ? [{ key: 'speak', label: `Log speaking: ${clip(rest)}`, detail: 'Speak', action: { type: 'speak', topic: rest } }]
        : [{ key: 'speak-help', label: 'Type the topic you spoke about' }];

    case 'journal':
      return rest
        ? [{ key: 'journal', label: `Add to today's journal: ${clip(rest)}`, detail: 'Journal', action: { type: 'journal', text: rest } }]
        : [{ key: 'journal-help', label: 'Type what you want to add to today\'s entry' }];
  }
}
