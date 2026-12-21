import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { BackButton } from '../ui/BackButton';
import { useForgeStore } from '../../store/useForgeStore';
import { api } from '../../api/client';
import { BookRatingDisplay } from '../ui/BookRatingDisplay';
import { formatDuration, sessionSeconds } from '../../domains/study';
import type { BookRating } from '../../domains/ratingMetrics';

interface LogEvent {
  id: string;
  timestamp: string;
  domain: string;
  eventType: string;
  data: unknown;
  metadata?: unknown;
}

type EventPayload = Record<string, unknown>;

function parseJson(raw: unknown): EventPayload {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return (JSON.parse(raw) as EventPayload) ?? {};
    } catch {
      return {};
    }
  }
  return raw as EventPayload;
}

/** Archived events stay in the database (the Library reads them) but are hidden from the log. */
function isArchived(event: LogEvent): boolean {
  return Boolean(parseJson(event.metadata).archived);
}

const DOMAINS = [
  { id: 'all', label: 'All Logs', color: '#98a2b8' },
  { id: 'reading', label: 'Reading', color: '#ff6a2b' },
  { id: 'fitness', label: 'Fitness', color: '#3ecf8e' },
  { id: 'language', label: 'Language', color: '#22d3ee' },
  { id: 'speaking', label: 'Speaking', color: '#c084fc' },
  { id: 'study', label: 'Study', color: '#6ea8ff' },
] as const;

const normalizeDomain = (d: string) => (d === 'spanish' ? 'language' : d);

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' ? v : 0);

export function DomainTimelineScreen() {
  const [allEvents, setAllEvents] = useState<LogEvent[]>([]);
  const [selectedDomain, setSelectedDomain] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const { showToast } = useForgeStore();

  useEffect(() => {
    let active = true;
    (async () => {
      setIsLoading(true);
      try {
        const raw = (await api.getEvents()) as LogEvent[];
        const sorted = raw
          .filter(e => !isArchived(e))
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        if (active) setAllEvents(sorted);
      } catch {
        if (active) showToast('Could not load logs. Is the server running?', 'error');
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => { active = false; };
  }, [showToast]);

  const domainCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allEvents.length };
    for (const event of allEvents) {
      const dom = normalizeDomain(event.domain);
      counts[dom] = (counts[dom] || 0) + 1;
    }
    return counts;
  }, [allEvents]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allEvents.filter(event => {
      const dom = normalizeDomain(event.domain);
      if (selectedDomain !== 'all' && dom !== selectedDomain) return false;
      if (!q) return true;
      const dataStr = typeof event.data === 'string'
        ? event.data.toLowerCase()
        : JSON.stringify(event.data).toLowerCase();
      return (
        dom.toLowerCase().includes(q)
        || event.domain.toLowerCase().includes(q)
        || event.eventType.toLowerCase().includes(q)
        || dataStr.includes(q)
      );
    });
  }, [allEvents, selectedDomain, searchQuery]);

  const getDomainMeta = (domain: string) => {
    const normalized = normalizeDomain(domain);
    return DOMAINS.find(d => d.id === normalized) ?? { id: normalized, label: normalized, color: '#98a2b8' };
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (isToday) return `Today · ${time}`;
    return `${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} · ${time}`;
  };

  const renderCompactRow = (event: LogEvent) => {
    const data = parseJson(event.data);
    const meta = getDomainMeta(event.domain);
    const ts = formatTimestamp(event.timestamp);

    let headline = event.eventType.replace(/_/g, ' ');
    let badgeText: string | null = null;
    let secondary: string | null = null;
    let extraNode: React.ReactNode = null;

    switch (event.eventType) {
      case 'study_session': {
        const cat = str(data.category) || 'Study';
        const sec = sessionSeconds(data as { durationSec?: number; hoursStudied?: number });
        const topic = str(data.topic) || str(data.details);
        const sub = str(data.subTopic);
        const planned = str(data.planned);
        headline = cat;
        if (sec > 0) badgeText = formatDuration(sec);
        const parts = [topic, sub && `(${sub})`, planned && planned !== topic && `Planned: ${planned}`].filter(Boolean);
        secondary = parts.length ? parts.join(' · ') : null;
        break;
      }

      case 'workout_logged': {
        const wType = str(data.workoutType) || 'Workout';
        const sec = num(data.durationSec) || num(data.durationMin) * 60;
        const notes = str(data.notes);
        const muscles = Array.isArray(data.muscles)
          ? data.muscles.map((m: unknown) => String(m)).filter(Boolean).join(', ')
          : '';
        const cycleTitle = str(data.cycleTitle);
        headline = `${wType} completed`;
        if (cycleTitle) badgeText = cycleTitle;
        else if (sec > 0) badgeText = formatDuration(sec);
        secondary = notes || (muscles && muscles !== wType ? muscles : null);
        break;
      }

      case 'reading_session': {
        headline = 'Read today';
        const title = str(data.title);
        if (title) secondary = title;
        break;
      }

      case 'book_started': {
        const title = str(data.title) || 'Book';
        const author = str(data.author);
        headline = `Started ${title}`;
        secondary = author ? `by ${author}` : null;
        break;
      }

      case 'book_finished': {
        const title = str(data.title) || 'Finished Book';
        const author = str(data.author);
        const desc = str(data.description);
        const ratings = data.ratings as Partial<BookRating> | undefined;
        const overall = typeof data.overallRating === 'number' ? data.overallRating : undefined;
        headline = `Finished ${title}`;
        secondary = [author && `by ${author}`, desc && `"${desc}"`].filter(Boolean).join(' — ') || null;
        if (ratings || overall !== undefined) {
          extraNode = <BookRatingDisplay ratings={ratings} overallRating={overall} compact />;
        }
        break;
      }

      case 'topic_completed': {
        const topic = str(data.topic);
        const diff = num(data.difficulty);
        headline = topic || 'Speaking topic completed';
        if (diff > 0) badgeText = `${'★'.repeat(diff)}`;
        break;
      }

      case 'practice_completed': {
        const lang = str(data.languageName) || 'Spanish';
        headline = `Practiced ${lang}`;
        break;
      }

      case 'level_up': {
        const level = num(data.level);
        const lang = str(data.languageName) || (event.domain === 'spanish' ? 'Spanish' : '');
        headline = lang ? `${lang} · Reached Level ${level}` : `Reached Level ${level}`;
        badgeText = 'Level up';
        break;
      }

      default: {
        const pairs = Object.entries(data).slice(0, 4).map(([k, v]) => `${k}: ${String(v)}`);
        secondary = pairs.length ? pairs.join(' · ') : null;
      }
    }

    return (
      <div
        key={event.id}
        className="card log-row"
        style={{ borderLeftColor: meta.color }}
      >
        <div className="log-row-main">
          <span className="log-domain-tag" style={{ color: meta.color }}>
            <span className="analytics-dot" style={{ background: meta.color }} />
            {meta.label}
          </span>
          <span className="log-headline">{headline}</span>
          {badgeText && <span className="badge">{badgeText}</span>}
          {extraNode}
          <span className="log-time">{ts}</span>
        </div>
        {secondary && <div className="log-sub">{secondary}</div>}
      </div>
    );
  };

  return (
    <div className="container screen-fade">
      <BackButton />

      <div
        className="page-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', marginBottom: 'var(--space-md)' }}
      >
        <div>
          <div className="eyebrow">History</div>
          <h1 style={{ marginBottom: 4 }}>Detailed Logs</h1>
          <p style={{ margin: 0 }}>Compact activity ledger across every domain.</p>
        </div>

        <div className="badge" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {filteredEvents.length === allEvents.length
            ? `${allEvents.length} events`
            : `${filteredEvents.length} of ${allEvents.length} events`}
        </div>
      </div>

      <div className="toolbar" style={{ marginBottom: 'var(--space-md)' }}>
        <div className="search-box">
          <Search size={15} />
          <input
            type="search"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search logs by keyword, book, topic, workout…"
            aria-label="Search logs"
          />
        </div>

        <div className="chips">
          {DOMAINS.map(domain => {
            const count = domainCounts[domain.id] || 0;
            const on = selectedDomain === domain.id;
            return (
              <button
                key={domain.id}
                className={`chip ${on ? 'on' : ''}`}
                onClick={() => setSelectedDomain(domain.id)}
              >
                {domain.label} <span style={{ opacity: 0.7, marginLeft: 4 }}>{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <p>Loading logs…</p>
      ) : filteredEvents.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 'var(--space-lg)' }}>
          <p style={{ margin: 0 }}>No log entries match your current filter.</p>
        </div>
      ) : (
        <div className="log-list">
          {filteredEvents.map(renderCompactRow)}
        </div>
      )}
    </div>
  );
}
