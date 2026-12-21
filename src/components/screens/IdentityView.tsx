import { useState, useEffect, useCallback } from 'react';
import { useForgeStore } from '../../store/useForgeStore';
import { api } from '../../api/client';
import { challengeEngine } from '../../engine/challenge';
import type { DayData } from '../../engine/challenge';
import { formatDuration, sessionSeconds } from '../../domains/study';
import { BackButton } from '../ui/BackButton';

interface RawEvent {
  id: string;
  domain: string;
  eventType: string;
  data: unknown;
}

interface IdentityStats {
  currentStreak: number;
  longestStreak: number;
  totalDays: number;
  completedDays: number;
  eventsByDomain: Record<string, number>;
  totalStudySeconds: number;
  booksFinished: number;
}

function parseData(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try { return (JSON.parse(raw) as Record<string, unknown>) ?? {}; } catch { return {}; }
  }
  return raw as Record<string, unknown>;
}

export function IdentityViewScreen() {
  const [stats, setStats] = useState<IdentityStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { identity, challengeStartDate, updateIdentity, showToast } = useForgeStore();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState({ name: '', statement: '', principles: '' });

  const loadStats = useCallback(async () => {
    setIsLoading(true);
    try {
      const [allDays, allEvents] = (await Promise.all([
        api.getAllDays(),
        api.getEvents(),
      ])) as [DayData[], RawEvent[]];

      const { current: currentStreak, longest: longestStreak } = challengeStartDate
        ? challengeEngine.getStreak(challengeStartDate, allDays)
        : { current: 0, longest: 0 };

      const eventsByDomain: Record<string, number> = {};
      for (const event of allEvents) {
        const dom = event.domain === 'spanish' ? 'language' : event.domain;
        eventsByDomain[dom] = (eventsByDomain[dom] || 0) + 1;
      }

      const studyEvents = allEvents.filter(e => e.domain === 'study');
      const totalStudySeconds = studyEvents.reduce((sum, e) => sum + sessionSeconds(parseData(e.data)), 0);

      const booksFinished = new Set(
        allEvents
          .filter(e => e.domain === 'reading' && e.eventType === 'book_finished')
          .map(e => String(parseData(e.data).bookId ?? e.id)),
      ).size;

      setStats({
        currentStreak,
        longestStreak,
        totalDays: allDays.length,
        completedDays: allDays.filter(d => d.completed).length,
        eventsByDomain,
        totalStudySeconds,
        booksFinished,
      });
    } catch (error) {
      console.error('Error loading stats:', error);
    } finally {
      setIsLoading(false);
    }
  }, [challengeStartDate]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const startEditing = () => {
    setDraft({
      name: identity?.name ?? '',
      statement: identity?.statement ?? '',
      principles: identity?.principles ?? '',
    });
    setEditing(true);
  };

  const saveIdentity = async () => {
    if (!draft.name.trim() || !draft.statement.trim()) {
      showToast('Name and statement are required', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateIdentity(draft.name.trim(), draft.statement.trim(), draft.principles.trim());
      setEditing(false);
      showToast('Identity updated');
    } catch {
      showToast('Could not save identity. Is the server running?', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (isLoading || !stats) {
    return (
      <div className="container screen-fade">
        <p>Loading…</p>
      </div>
    );
  }

  const completionPct = stats.totalDays > 0 ? Math.round((stats.completedDays / stats.totalDays) * 100) : 0;

  return (
    <div className="container screen-fade">
      <BackButton />

      <div className="page-header">
        <div className="eyebrow">Who you are becoming</div>
        <h1 style={{ marginBottom: 4 }}>Identity</h1>
        <p style={{ margin: 0 }}>Your north star and lifetime momentum</p>
      </div>

      {identity && !editing && (
        <div
          className="card"
          style={{
            padding: 'var(--space-lg)',
            marginBottom: 'var(--space-lg)',
            background: 'radial-gradient(500px 160px at 0% 0%, var(--accent-soft), transparent 70%), var(--surface)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
            <h2 style={{ marginBottom: 'var(--space-xs)' }}>{identity.name}</h2>
            <button className="btn btn-ice btn-sm" onClick={startEditing}>Edit</button>
          </div>
          <p style={{ color: 'var(--text)', fontSize: 16.5, whiteSpace: 'pre-wrap', marginBottom: 0 }}>{identity.statement}</p>
          {identity.principles && (
            <>
              <div className="section-title" style={{ marginTop: 'var(--space-md)' }}>Principles</div>
              <p style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>{identity.principles}</p>
            </>
          )}
        </div>
      )}

      {identity && editing && (
        <div className="card form-grid" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-lg)', maxWidth: 720 }}>
          <label>Identity name
            <input type="text" className="input" autoFocus value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="e.g., The Builder" />
          </label>
          <label>Identity statement
            <textarea className="input" rows={4} value={draft.statement} onChange={e => setDraft({ ...draft, statement: e.target.value })} placeholder="I am someone who..." />
          </label>
          <label>Principles (optional)
            <textarea className="input" rows={4} value={draft.principles} onChange={e => setDraft({ ...draft, principles: e.target.value })} placeholder="Core principles that guide this identity..." />
          </label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-fire" onClick={saveIdentity} disabled={saving}>{saving ? 'Saving…' : 'Save identity'}</button>
            <button className="btn btn-ice" onClick={() => setDraft({ name: '', statement: '', principles: '' })}>Clear all fields</button>
            <button className="btn btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
          </div>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-faint)' }}>Your streak, start date and logged history are not affected.</p>
        </div>
      )}

      <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginBottom: 'var(--space-lg)' }}>
        <div className="card stat-tile" style={{ borderColor: 'var(--accent-ring)' }}>
          <div className="stat-label">Current streak</div>
          <div className="stat-value" style={{ color: 'var(--accent)' }}>{stats.currentStreak} <small style={{ fontSize: 14, color: 'var(--text-faint)' }}>days</small></div>
        </div>

        <div className="card stat-tile">
          <div className="stat-label">Longest streak</div>
          <div className="stat-value">{stats.longestStreak} <small style={{ fontSize: 14, color: 'var(--text-faint)' }}>days</small></div>
        </div>

        <div className="card stat-tile">
          <div className="stat-label">Completion rate</div>
          <div className="stat-value" style={{ color: 'var(--cool)' }}>{completionPct}%</div>
          <div className="stat-sub">{stats.completedDays} / {stats.totalDays} days</div>
        </div>
      </div>

      <div className="section-title" style={{ marginTop: 0 }}>Lifetime totals</div>
      <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
        <div className="card stat-tile">
          <div className="stat-label">Reading</div>
          <div className="stat-value">{stats.eventsByDomain.reading || 0}</div>
          <div className="stat-sub">{stats.booksFinished} books finished</div>
        </div>

        <div className="card stat-tile">
          <div className="stat-label">Workouts</div>
          <div className="stat-value">{stats.eventsByDomain.fitness || 0}</div>
        </div>

        <div className="card stat-tile">
          <div className="stat-label">Study sessions</div>
          <div className="stat-value">{stats.eventsByDomain.study || 0}</div>
          <div className="stat-sub">{formatDuration(stats.totalStudySeconds)} total</div>
        </div>

        <div className="card stat-tile">
          <div className="stat-label">Language</div>
          <div className="stat-value">{stats.eventsByDomain.language || 0}</div>
        </div>

        <div className="card stat-tile">
          <div className="stat-label">Speaking practice</div>
          <div className="stat-value">{stats.eventsByDomain.speaking || 0}</div>
        </div>
      </div>
    </div>
  );
}
