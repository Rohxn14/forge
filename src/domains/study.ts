import { api } from '../api/client';

export interface StudyCategory {
  id: string;
  name: string;
  createdAt: string;
  /** Set when this target is a project from the Projects page rather than a study category. */
  projectId?: string;
}

/** Projects are timed like categories, under the id `project:<projectId>`. */
export const PROJECT_PREFIX = 'project:';
export const projectTargetId = (projectId: string) => `${PROJECT_PREFIX}${projectId}`;
export const projectIdOf = (targetId: string | null | undefined): string | null =>
  targetId?.startsWith(PROJECT_PREFIX) ? targetId.slice(PROJECT_PREFIX.length) : null;

export interface StudySession {
  id: string;
  timestamp: string;
  categoryId: string | null;
  categoryName: string;
  topic: string;
  subTopic: string;
  durationSec: number;
  details: string;
  planned: string;
  /** Saved automatically from a timer left paused overnight */
  autoSaved: boolean;
}

/** Capitalize the first letter of every word in a study topic. */
export function normalizeTopicTitle(raw: string): string {
  return raw.trim().replace(/(^|\s)([a-z])/g, (m) => m.toUpperCase());
}

/** Seconds recorded on a study event; older events stored `hoursStudied` instead. */
export function sessionSeconds(data: { durationSec?: number; hoursStudied?: number } | null | undefined): number {
  if (!data) return 0;
  if (typeof data.durationSec === 'number') return data.durationSec;
  return Math.round((data.hoursStudied || 0) * 3600);
}

/** 3725 -> "1h 2m", 95 -> "1m", 40 -> "40s" */
export function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return `${m}m`;
  return `${sec}s`;
}

const parse = (e: any) => (typeof e.data === 'string' ? JSON.parse(e.data) : e.data);

export const studyDomain = {
  getCategories(): Promise<StudyCategory[]> {
    return api.getStudyCategories();
  },
  /** Every project as a study target, with its status, so the caller can choose which to show. */
  async getProjectTargets(): Promise<(StudyCategory & { status: string })[]> {
    const rows: { id: string; name: string; status: string; createdAt: string }[] = await api.getProjects();
    return rows.map(p => ({ id: projectTargetId(p.id), name: p.name, createdAt: p.createdAt, projectId: p.id, status: p.status }));
  },
  /** What the command palette can log against: study categories plus active projects. */
  async getTargets(): Promise<StudyCategory[]> {
    const [cats, projects] = await Promise.all([this.getCategories(), this.getProjectTargets()]);
    return [...cats, ...projects.filter(p => p.status === 'active')];
  },
  createCategory(name: string): Promise<StudyCategory> {
    return api.createStudyCategory(name);
  },
  renameCategory(id: string, name: string) {
    return api.renameStudyCategory(id, name);
  },
  deleteCategory(id: string) {
    return api.deleteStudyCategory(id);
  },

  async logSession(input: {
    category: { id: string; name: string };
    durationSec: number;
    topic?: string;
    subTopic?: string;
    details: string;
    planned: string;
    startedAt: number;
    /** Defaults to now */
    timestamp?: string;
    autoSaved?: boolean;
  }): Promise<void> {
    const projectId = projectIdOf(input.category.id);
    const topic = !projectId ? normalizeTopicTitle(input.topic ?? input.details ?? '') : '';
    const subTopic = !projectId ? (input.subTopic?.trim() ?? '') : '';
    await api.createEvent({
      id: crypto.randomUUID(),
      timestamp: input.timestamp ?? new Date().toISOString(),
      domain: 'study',
      eventType: 'study_session',
      data: projectId
        ? {
            categoryId: input.category.id,
            category: input.category.name,
            projectId,
            durationSec: input.durationSec,
            details: input.details,
            planned: input.planned,
            startedAt: new Date(input.startedAt).toISOString(),
            ...(input.autoSaved ? { autoSaved: true } : {}),
          }
        : {
            categoryId: input.category.id,
            category: input.category.name,
            ...(topic ? { topic } : {}),
            ...(subTopic ? { subTopic } : {}),
            durationSec: input.durationSec,
            startedAt: new Date(input.startedAt).toISOString(),
            ...(input.autoSaved ? { autoSaved: true } : {}),
          },
      metadata: { source: input.autoSaved ? 'auto-saved' : 'timer' },
    });
  },

  async getSessions(): Promise<StudySession[]> {
    const events = await api.getEvents('study');
    return events
      .filter((e: any) => e.eventType === 'study_session')
      .map((e: any) => {
        const d = parse(e);
        const isProj = !!(d.projectId || projectIdOf(d.categoryId));
        return {
          id: e.id,
          timestamp: e.timestamp,
          categoryId: d.categoryId ?? null,
          categoryName: d.category ?? 'Uncategorized',
          topic: !isProj ? (typeof d.topic === 'string' ? d.topic : (d.details ?? '')) : '',
          subTopic: !isProj && typeof d.subTopic === 'string' ? d.subTopic : '',
          durationSec: sessionSeconds(d),
          details: isProj ? (d.details ?? '') : (d.topic ?? d.details ?? ''),
          planned: isProj ? (d.planned ?? '') : '',
          autoSaved: !!d.autoSaved,
        } satisfies StudySession;
      })
      .sort((a: StudySession, b: StudySession) => b.timestamp.localeCompare(a.timestamp));
  },

  async getLogs() {
    return api.getEvents('study');
  },
};
