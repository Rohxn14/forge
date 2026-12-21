import { api } from '../api/client';
import { localDateKey } from '../engine/challenge';

export interface Language {
  id: string;
  name: string;
  nativeName: string;
  currentLevel: number;
  createdAt: string;
}

export interface LanguageEvent {
  id: string;
  timestamp: string;
  domain: string;
  eventType: string;
  data: unknown;
  metadata?: unknown;
}

function parseData(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return (JSON.parse(raw) as Record<string, unknown>) ?? {};
    } catch {
      return {};
    }
  }
  return raw as Record<string, unknown>;
}

export const languageDomain = {
  async getLanguages(): Promise<Language[]> {
    return api.getLanguages();
  },

  async addLanguage(name: string, nativeName?: string, currentLevel = 1): Promise<Language> {
    return api.createLanguage({ name, nativeName, currentLevel });
  },

  async logPractice(language: Pick<Language, 'id' | 'name'>): Promise<void> {
    await api.createEvent({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      domain: 'language',
      eventType: 'practice_completed',
      data: { languageId: language.id, languageName: language.name },
      metadata: { source: 'manual' },
    });
  },

  async levelUp(language: Pick<Language, 'id' | 'name'>): Promise<Language> {
    const updated: Language = await api.languageLevelUp(language.id);

    await api.createEvent({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      domain: 'language',
      eventType: 'level_up',
      data: {
        languageId: language.id,
        languageName: language.name,
        level: updated.currentLevel,
      },
      metadata: { source: 'manual' },
    });

    return updated;
  },

  async setLevel(languageId: string, level: number): Promise<Language> {
    return api.updateLanguageLevel(languageId, level);
  },

  async getLogs(): Promise<LanguageEvent[]> {
    const [langEvents, legacySpanish] = await Promise.all([
      api.getEvents('language'),
      api.getEvents('spanish'),
    ]);
    return [...(langEvents as LanguageEvent[]), ...(legacySpanish as LanguageEvent[])];
  },

  /** Language IDs with at least one practice logged on `todayKey` (local YYYY-MM-DD). */
  practicedIdsOnDate(logs: LanguageEvent[], dateKey: string): Set<string> {
    const ids = new Set<string>();
    for (const ev of logs) {
      if (ev.eventType !== 'practice_completed') continue;
      const meta = parseData(ev.metadata);
      if (meta.archived) continue;
      const ms = Date.parse(ev.timestamp);
      const evDate = Number.isNaN(ms) ? ev.timestamp.slice(0, 10) : localDateKey(ms);
      if (evDate !== dateKey) continue;
      const data = parseData(ev.data);
      const id = typeof data.languageId === 'string' && data.languageId ? data.languageId : 'spanish';
      ids.add(id);
    }
    return ids;
  },
};
