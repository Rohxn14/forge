import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, PenLine, Search, Shuffle } from 'lucide-react';
import { useForgeStore } from '../../store/useForgeStore';
import { api } from '../../api/client';
import { challengeEngine } from '../../engine/challenge';
import type { DayData } from '../../engine/challenge';
import { addDays, mondayOf } from '../../domains/reviews';
import { BackButton } from '../ui/BackButton';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const toDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** "2026-10" -> "2026-11" (or -1 for the month before) */
function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const wordCount = (text: string) => text.trim().split(/\s+/).length;

/** A month calendar of your journal. Days with an entry are highlighted; click one to read it. */
export function JournalScreen() {
  const { currentDay, setScreen, showToast } = useForgeStore();
  const [days, setDays] = useState<DayData[] | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const today = challengeEngine.getTodayKey();

  useEffect(() => {
    api.getAllDays()
      .then((all: DayData[]) => setDays(all))
      .catch(() => showToast('Could not load your journal. Is the server running?', 'error'));
  }, [showToast]);

  const entries = useMemo(() => new Map(
    (days ?? []).filter(d => d.reflection.trim()).map(d => [d.date, d]),
  ), [days]);

  const keys = [...entries.keys()].sort();
  const firstMonth = (keys[0] ?? today).slice(0, 7);
  const thisMonth = today.slice(0, 7);
  // Open on the month of the latest entry until the user navigates.
  const shown = month ?? (keys.at(-1) ?? today).slice(0, 7);

  const monthStart = `${shown}-01`;
  const monthEnd = addDays(`${shiftMonth(shown, 1)}-01`, -1);
  const weeks: string[][] = [];
  for (let monday = mondayOf(monthStart); monday <= monthEnd; monday = addDays(monday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
  }
  const inMonth = keys.filter(k => k.startsWith(shown)).length;

  const entry = selected ? entries.get(selected) ?? null : null;
  const totalWords = [...entries.values()].reduce((n, d) => n + wordCount(d.reflection), 0);

  const go = (by: number) => { setMonth(shiftMonth(shown, by)); setSelected(null); };

  const searchMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return [...entries.values()]
      .filter(d => d.reflection.toLowerCase().includes(q) || d.date.includes(q))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [entries, query]);

  const revisitRandom = () => {
    const pool = keys.length > 1 ? keys.filter(k => k !== selected) : keys;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!pick) return;
    setQuery('');
    setMonth(pick.slice(0, 7));
    setSelected(pick);
  };

  return (
    <div className="container screen-fade">
      <BackButton />
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">Insights</div>
          <h1 style={{ marginBottom: 4 }}>Journal</h1>
          <p style={{ margin: 0 }}>{entries.size} entr{entries.size === 1 ? 'y' : 'ies'} · {totalWords.toLocaleString()} words</p>
        </div>
        <button className="btn btn-fire" onClick={() => setScreen('reflection')}>
          <PenLine size={16} /> {currentDay?.reflection.trim() ? "Edit today's entry" : "Write today's entry"}
        </button>
      </div>

      {days === null ? <p>Loading…</p> : (
        <>
          {entries.size > 0 && (
            <div className="toolbar" style={{ marginBottom: 'var(--space-md)' }}>
              <div className="search-box">
                <Search size={15} />
                <input
                  type="search"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Search past entries by keyword or date…"
                  aria-label="Search journal entries"
                />
              </div>
              <button type="button" className="btn btn-ice" onClick={revisitRandom}>
                <Shuffle size={15} /> Revisit random
              </button>
            </div>
          )}

          {query.trim() ? (
            searchMatches.length === 0 ? (
              <div className="card" style={{ textAlign: 'center', padding: 'var(--space-lg)' }}>
                <p style={{ margin: 0 }}>No entries match "{query.trim()}".</p>
              </div>
            ) : (
              <div className="session-list">
                {searchMatches.map(m => (
                  <button
                    key={m.date}
                    type="button"
                    className="card card-interactive journal-entry"
                    style={{ textAlign: 'left', font: 'inherit', color: 'inherit', width: '100%' }}
                    onClick={() => { setQuery(''); setMonth(m.date.slice(0, 7)); setSelected(m.date); }}
                  >
                    <div className="session-top">
                      <strong>{toDate(m.date).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</strong>
                      {m.date === today && <span className="badge badge-accent">Today</span>}
                      <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-faint)' }}>{wordCount(m.reflection)} words</span>
                    </div>
                    <p className="journal-text" style={{ marginBottom: 0 }}>{m.reflection.trim()}</p>
                  </button>
                ))}
              </div>
            )
          ) : (
            <>
              <div className="card cal">
            <div className="cal-head">
              <button className="icon-btn" onClick={() => go(-1)} disabled={shown <= firstMonth} aria-label="Previous month"><ChevronLeft size={18} /></button>
              <div style={{ textAlign: 'center' }}>
                <strong>{toDate(monthStart).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
                <div className="cat-meta">{inMonth} entr{inMonth === 1 ? 'y' : 'ies'}</div>
              </div>
              <button className="icon-btn" onClick={() => go(1)} disabled={shown >= thisMonth} aria-label="Next month"><ChevronRight size={18} /></button>
            </div>

            <div className="cal-grid">
              {WEEKDAYS.map(w => <span key={w} className="cal-weekday">{w}</span>)}
              {weeks.flat().map(key => {
                if (key < monthStart || key > monthEnd) return <span key={key} />;
                const has = entries.has(key);
                const label = toDate(key).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
                return (
                  <button
                    key={key}
                    className={`cal-day ${has ? 'has' : ''} ${key === selected ? 'on' : ''} ${key === today ? 'today' : ''}`}
                    disabled={!has}
                    aria-pressed={key === selected}
                    aria-label={has ? `${label}: read entry` : `${label}: no entry`}
                    onClick={() => setSelected(key === selected ? null : key)}
                  >
                    {Number(key.slice(8))}
                  </button>
                );
              })}
            </div>
          </div>

          {entries.size === 0 ? (
            <p style={{ marginTop: 'var(--space-md)' }}>No entries yet. Every day's reflection shows up here once you save it.</p>
          ) : entry ? (
            <article className="card journal-entry" style={{ marginTop: 'var(--space-md)' }}>
              <div className="session-top">
                <strong>{toDate(entry.date).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</strong>
                {entry.date === today && <span className="badge badge-accent">Today</span>}
                {entry.completed && <span className="badge badge-success">Day complete</span>}
                <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-faint)' }}>{wordCount(entry.reflection)} words</span>
              </div>
              <p className="journal-text">{entry.reflection.trim()}</p>
            </article>
          ) : (
            <p style={{ marginTop: 'var(--space-md)' }}>Pick a highlighted day to read that entry.</p>
          )}
            </>
          )}
        </>
      )}
    </div>
  );
}
