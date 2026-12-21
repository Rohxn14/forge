export interface DayData {
  date: string;
  tasks: {
    read: boolean;
    speak: boolean;
    study: boolean;
    train: boolean;
    spanish: boolean;
    journal: boolean;
  };
  reflection: string;
  completed: boolean;
}

export const TASK_NAMES = [
  'read',
  'speak',
  'study',
  'train',
  'spanish',
  'journal',
] as const;

export type TaskName = typeof TASK_NAMES[number];

/** Local calendar date as "YYYY-MM-DD". */
export function localDateKey(ms: number = Date.now()): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Streak from the start date through yesterday. A completed day adds one; a missed day
 * takes one off (never below zero) rather than resetting it. `longest` is the peak reached.
 */
function streakBeforeToday(startDate: string, allDays: DayData[]): { streak: number; longest: number } {
  const completed = new Set(allDays.filter(d => d.completed).map(d => d.date));
  const today = localDateKey();
  const [y, m, d] = startDate.split('-').map(Number);
  const cursor = new Date(y, m - 1, d);

  let streak = 0;
  let longest = 0;
  for (let key = startDate; key < today; key = localDateKey(cursor.getTime())) {
    streak = completed.has(key) ? streak + 1 : Math.max(0, streak - 1);
    longest = Math.max(longest, streak);
    cursor.setDate(cursor.getDate() + 1);
  }
  return { streak, longest };
}

export const challengeEngine = {
  getTodayKey(): string {
    return localDateKey(); // "2025-01-10", in the user's timezone
  },

  /**
   * Today's day number: the streak through yesterday, plus one.
   * Completing today doesn't advance the count; that happens at local midnight.
   * Each missed past day costs one day instead of restarting the count.
   * Starts as a 75-day challenge and expands to 150 once Day 76+ is reached.
   */
  getDayNumber(startDate: string, allDays: DayData[]): number {
    return Math.min(streakBeforeToday(startDate, allDays).streak + 1, 150);
  },

  getTargetDays(dayNumber: number): number {
    return dayNumber > 75 ? 150 : 75;
  },

  /**
   * Current and longest streak. Today counts once it's completed; an unfinished
   * today isn't a miss yet, so it doesn't cost anything until midnight.
   */
  getStreak(startDate: string, allDays: DayData[]): { current: number; longest: number } {
    const { streak, longest } = streakBeforeToday(startDate, allDays);
    const todayDone = allDays.some(d => d.date === localDateKey() && d.completed);
    const current = todayDone ? streak + 1 : streak;
    return { current, longest: Math.max(longest, current) };
  },

  createEmptyDay(date: string): DayData {
    return {
      date,
      tasks: {
        read: false,
        speak: false,
        study: false,
        train: false,
        spanish: false,
        journal: false,
      },
      reflection: '',
      completed: false,
    };
  },

  checkDayCompletion(day: DayData): boolean {
    const allTasksComplete = TASK_NAMES.every(task => day.tasks[task] === true);
    const hasReflection = day.reflection.trim().length > 0;
    return allTasksComplete && hasReflection;
  },

  completeTask(day: DayData, taskName: TaskName): DayData {
    const updated = {
      ...day,
      tasks: {
        ...day.tasks,
        [taskName]: true,
      },
    };
    updated.completed = this.checkDayCompletion(updated);
    return updated;
  },

  saveReflection(day: DayData, text: string): DayData {
    const updated = {
      ...day,
      reflection: text,
      tasks: {
        ...day.tasks,
        journal: text.trim().length > 0,
      },
    };
    updated.completed = this.checkDayCompletion(updated);
    return updated;
  },
};