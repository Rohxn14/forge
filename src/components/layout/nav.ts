import {
  BookOpen, Mic, GraduationCap, Dumbbell, Languages, PenLine, Sun,
  FolderKanban, ScrollText, BarChart3, Library, UserRound,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { TaskName } from '../../engine/challenge';

export interface NavEntry {
  screen: string;
  label: string;
  icon: LucideIcon;
  /** Daily task this screen completes, used for status dots */
  task?: TaskName;
  subtitle?: string;
}

export const TODAY_TASKS: NavEntry[] = [
  { screen: 'reading', label: 'Read', icon: BookOpen, task: 'read', subtitle: 'Log reading time' },
  { screen: 'speaking', label: 'Speak', icon: Mic, task: 'speak', subtitle: 'Practice out loud' },
  { screen: 'study', label: 'Study', icon: GraduationCap, task: 'study', subtitle: 'Deep-work session' },
  { screen: 'fitness', label: 'Train', icon: Dumbbell, task: 'train', subtitle: 'Log a workout' },
  { screen: 'spanish', label: 'Spanish', icon: Languages, task: 'spanish', subtitle: 'Language practice' },
  { screen: 'reflection', label: 'Journal', icon: PenLine, task: 'journal', subtitle: 'Reflect on the day' },
];

export const HOME_ENTRY: NavEntry = { screen: 'home', label: 'Today', icon: Sun };

export const WORKSPACE: NavEntry[] = [
  { screen: 'projects', label: 'Projects', icon: FolderKanban },
  { screen: 'book-library', label: 'Library', icon: Library },
];

export const INSIGHTS: NavEntry[] = [
  { screen: 'domain-timeline', label: 'Logs', icon: ScrollText },
  { screen: 'analytics', label: 'Analytics', icon: BarChart3 },
  { screen: 'identity-view', label: 'Identity', icon: UserRound },
];

/** Items shown in the top navigation bar. Daily tasks are reached from Today. */
export const TOP_NAV: NavEntry[] = [
  HOME_ENTRY,
  ...WORKSPACE,
  INSIGHTS[1], // Analytics
  INSIGHTS[0], // Logs
  INSIGHTS[2], // Identity
];

export const ALL_ENTRIES: (NavEntry & { group: string })[] = [
  { ...HOME_ENTRY, group: 'Today' },
  ...TODAY_TASKS.map(e => ({ ...e, group: 'Tasks' })),
  ...WORKSPACE.map(e => ({ ...e, group: 'Workspace' })),
  ...INSIGHTS.map(e => ({ ...e, group: 'Insights' })),
];
