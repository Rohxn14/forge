import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, Languages, Pencil, Plus } from 'lucide-react';
import { useForgeStore } from '../../../store/useForgeStore';
import { languageDomain } from '../../../domains/language';
import type { Language } from '../../../domains/language';
import { localDateKey } from '../../../engine/challenge';
import { BackButton } from '../../ui/BackButton';

const CELEBRATION: Record<string, string> = {
  spanish: '¡Excelente!',
  german: 'Wunderbar!',
};

export function LanguageScreen() {
  const { completeTask, setScreen, showToast } = useForgeStore();
  const [languages, setLanguages] = useState<Language[]>([]);
  const [practicedTodayIds, setPracticedTodayIds] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Add-language form
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newNative, setNewNative] = useState('');
  const [newLevel, setNewLevel] = useState('1');
  const [savingNew, setSavingNew] = useState(false);

  // Inline level editor inside a language view
  const [editingLevel, setEditingLevel] = useState(false);
  const [levelInput, setLevelInput] = useState('');

  const load = useCallback(async () => {
    try {
      const [langs, logs] = await Promise.all([
        languageDomain.getLanguages(),
        languageDomain.getLogs(),
      ]);
      setLanguages(langs);
      setPracticedTodayIds(languageDomain.practicedIdsOnDate(logs, localDateKey()));
    } catch {
      showToast('Could not load languages. Is the server running?', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  const selected = languages.find(l => l.id === selectedId) ?? null;

  const handleAddLanguage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const parsedLevel = Number(newLevel) || 1;
    if (!Number.isInteger(parsedLevel) || parsedLevel < 1) {
      showToast('Starting level must be 1 or higher', 'error');
      return;
    }

    setSavingNew(true);
    try {
      const created = await languageDomain.addLanguage(trimmed, newNative.trim() || undefined, parsedLevel);
      setLanguages(prev => [...prev, created]);
      setNewName('');
      setNewNative('');
      setNewLevel('1');
      setAdding(false);
      setSelectedId(created.id);
      showToast(`${created.name} added`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add language', 'error');
    } finally {
      setSavingNew(false);
    }
  };

  const handleCompletePractice = async () => {
    if (!selected) return;
    try {
      await languageDomain.logPractice(selected);
      await completeTask('spanish');
      setPracticedTodayIds(prev => new Set(prev).add(selected.id));
      showToast(`${selected.name} practice completed! ✓`);
      setTimeout(() => setScreen('home'), 900);
    } catch (error) {
      console.error('Error completing practice:', error);
      showToast('Failed to complete practice', 'error');
    }
  };

  const handleLevelUp = async () => {
    if (!selected) return;
    try {
      const updated = await languageDomain.levelUp(selected);
      setLanguages(prev => prev.map(l => (l.id === updated.id ? updated : l)));
      const praise = CELEBRATION[selected.id] ?? 'Level up!';
      showToast(`${praise} ${selected.name} Level ${updated.currentLevel}! 🎉`);
    } catch (error) {
      console.error('Error leveling up:', error);
      showToast('Failed to level up', 'error');
    }
  };

  const handleSaveLevel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const next = Number(levelInput);
    if (!Number.isInteger(next) || next < 1) {
      showToast('Level must be a whole number of 1 or higher', 'error');
      return;
    }
    try {
      const updated = await languageDomain.setLevel(selected.id, next);
      setLanguages(prev => prev.map(l => (l.id === updated.id ? updated : l)));
      setEditingLevel(false);
      showToast(`${selected.name} level updated to ${updated.currentLevel}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update level', 'error');
    }
  };

  if (isLoading) {
    return <div className="container"><p>Loading…</p></div>;
  }

  if (selected) {
    const practicedToday = practicedTodayIds.has(selected.id);
    return (
      <div className="container screen-fade">
        <button
          className="btn btn-ghost"
          onClick={() => { setSelectedId(null); setEditingLevel(false); }}
          style={{ marginBottom: 'var(--space-sm)', padding: '6px 10px' }}
        >
          <ArrowLeft size={16} /> Languages
        </button>

        <div className="page-header">
          <div className="eyebrow">Language · {selected.name}</div>
          <h1 style={{ marginBottom: 4 }}>{selected.nativeName}</h1>
          <p style={{ margin: 0 }}>Complete your daily {selected.name} practice on Duolingo</p>
        </div>

        {/* Current Level Display */}
        <div
          className="card pulse-fire"
          style={{
            background: 'rgba(255, 106, 43, 0.06)',
            borderColor: 'var(--accent-ring)',
            padding: 'var(--space-xl)',
            marginBottom: 'var(--space-md)',
            textAlign: 'center',
            position: 'relative',
          }}
        >
          <button
            className="icon-btn"
            style={{ position: 'absolute', top: 12, right: 12 }}
            title="Set level manually"
            aria-label={`Edit ${selected.name} level`}
            onClick={() => {
              setLevelInput(String(selected.currentLevel));
              setEditingLevel(v => !v);
            }}
          >
            <Pencil size={15} />
          </button>

          <p style={{
            color: 'var(--text-muted)',
            fontSize: 13,
            marginBottom: 'var(--space-xs)',
            textTransform: 'uppercase',
            letterSpacing: '0.1em',
            fontWeight: 600,
          }}>
            Duolingo Level
          </p>
          <div style={{
            fontFamily: 'var(--font-display)',
            fontSize: 72,
            fontWeight: 700,
            lineHeight: 1,
            color: 'var(--text)',
          }}>
            {selected.currentLevel}
          </div>

          {editingLevel && (
            <form onSubmit={handleSaveLevel} style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 16 }}>
              <input
                type="number"
                min={1}
                value={levelInput}
                onChange={e => setLevelInput(e.target.value)}
                style={{ width: 100, textAlign: 'center' }}
                autoFocus
              />
              <button type="submit" className="btn btn-fire btn-sm">Save</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingLevel(false)}>Cancel</button>
            </form>
          )}
        </div>

        {/* Complete Daily Practice */}
        <div className="card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-md)' }}>
          <h2 style={{ marginBottom: 8 }}>Today's practice</h2>
          <p style={{ marginBottom: 'var(--space-md)' }}>
            Complete your {selected.name} lesson on Duolingo, then click below to mark today's practice complete.
          </p>

          <button
            onClick={handleCompletePractice}
            disabled={practicedToday}
            className="btn btn-fire"
            style={{ width: '100%', padding: 14, opacity: practicedToday ? 0.55 : 1 }}
          >
            {practicedToday ? '✓ Practice completed today' : `Mark ${selected.name} practice complete`}
          </button>
        </div>

        {/* Level Up Section */}
        <div className="card" style={{ padding: 'var(--space-lg)', borderColor: 'rgba(110, 168, 255, 0.3)', background: 'rgba(110, 168, 255, 0.04)' }}>
          <h3 style={{ color: 'var(--cool)', marginBottom: 6 }}>Gained a level on Duolingo?</h3>
          <p style={{ marginBottom: 'var(--space-md)', fontSize: 14 }}>
            When you advance to the next level in {selected.name} on Duolingo, click this button to update your level here.
          </p>
          <button onClick={handleLevelUp} className="btn btn-ice" style={{ width: '100%' }}>
            I Leveled Up on Duolingo
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="container screen-fade">
      <BackButton />

      <div className="page-header">
        <div className="eyebrow">Daily task</div>
        <h1 style={{ marginBottom: 4 }}>Language</h1>
        <p style={{ margin: 0 }}>
          Choose a language to practice or update your level. Completing any language counts for today.
        </p>
      </div>

      <div className="project-grid">
        {languages.map(lang => {
          const done = practicedTodayIds.has(lang.id);
          return (
            <button
              key={lang.id}
              className="card card-interactive cat-card"
              onClick={() => setSelectedId(lang.id)}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#22d3ee', fontWeight: 600, fontSize: 13 }}>
                  <Languages size={16} /> {lang.nativeName}
                </span>
                {done && (
                  <span className="badge badge-success">
                    <Check size={12} /> Done today
                  </span>
                )}
              </div>
              <h3 style={{ margin: '4px 0 0' }}>{lang.name}</h3>
              <div className="cat-total" style={{ marginTop: 4 }}>Level {lang.currentLevel}</div>
              <div className="cat-meta">Open {lang.name} practice &amp; level</div>
            </button>
          );
        })}

        {!adding ? (
          <button
            className="card card-interactive cat-card add"
            onClick={() => setAdding(true)}
          >
            <Plus size={22} />
            <strong>Add language</strong>
            <span style={{ fontSize: 13, color: 'var(--text-faint)' }}>French, Japanese, or any language</span>
          </button>
        ) : (
          <form className="card" onSubmit={handleAddLanguage} style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
            <strong style={{ fontSize: 15 }}>Add a language</strong>
            <input
              type="text"
              placeholder="Language (e.g. French)"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              autoFocus
              required
            />
            <input
              type="text"
              placeholder="Native name (optional, e.g. Français)"
              value={newNative}
              onChange={e => setNewNative(e.target.value)}
            />
            <input
              type="number"
              min={1}
              placeholder="Starting level (default 1)"
              value={newLevel}
              onChange={e => setNewLevel(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="btn btn-fire btn-sm" disabled={savingNew}>
                {savingNew ? 'Adding…' : 'Add'}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAdding(false)}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
