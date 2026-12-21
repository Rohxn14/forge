import { useEffect, useMemo, useRef, useState } from 'react';
import { FolderKanban, Zap, CornerDownLeft } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ALL_ENTRIES } from './nav';
import { openLocation, useProjects } from '../../projects/registry';
import { useForgeStore } from '../../store/useForgeStore';
import { COMMANDS, parseQuickLog } from './quickLog';
import type { QuickAction, QuickContext } from './quickLog';
import { readingDomain } from '../../domains/reading';
import { studyDomain, formatDuration } from '../../domains/study';
import { fitnessDomain } from '../../domains/fitness';
import { speakingDomain } from '../../domains/speaking';
import { languageDomain } from '../../domains/language';
import { STUDY_SESSIONS_CHANGED, startStudyTimer } from '../../timer/studyTimers';

interface Item {
  key: string;
  label: string;
  group: string;
  icon: LucideIcon;
  /** Navigate or run; absent for hint rows */
  run?: () => void;
  /** Replace the input text instead of closing */
  fill?: string;
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const { setScreen, openStudyCategory, showToast, completeTask, saveReflection } = useForgeStore();
  const { projects } = useProjects();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const [ctx, setCtx] = useState<QuickContext>({ activeBook: null, categories: [], languages: [] });
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), []);

  // What quick-log needs to know: the book being read, study categories, and languages.
  useEffect(() => {
    Promise.all([readingDomain.getActiveBook(), studyDomain.getTargets(), languageDomain.getLanguages()])
      .then(([activeBook, categories, languages]) => setCtx({ activeBook, categories, languages }))
      .catch(() => { /* quick-log then shows "start a book" / "create a category" hints */ });
  }, []);

  /** Performs a quick-log action and returns the toast message. */
  const perform = async (a: QuickAction): Promise<string> => {
    switch (a.type) {
      case 'read':
        await readingDomain.logSession(a.book.id);
        await completeTask('read');
        return `Reading logged: ${a.book.title} ✓`;
      case 'train':
        await fitnessDomain.logWorkout(a.parts);
        await completeTask('train');
        return `${a.parts.join(' + ')} logged ✓`;
      case 'study-log':
        await studyDomain.logSession({
          category: a.category, durationSec: a.durationSec, details: a.notes, planned: '',
          startedAt: Date.now() - a.durationSec * 1000,
        });
        await completeTask('study');
        window.dispatchEvent(new Event(STUDY_SESSIONS_CHANGED));
        return `Saved ${formatDuration(a.durationSec)} in ${a.category.name} ✓`;
      case 'study-start': {
        const status = startStudyTimer(a.category);
        if (status === 'limit') {
          throw new Error('You can keep up to 4 active or paused sessions at once.');
        }
        openStudyCategory(a.category.id);
        return status === 'resumed'
          ? `${a.category.name} timer resumed`
          : `${a.category.name} timer started`;
      }
      case 'speak': {
        const skill = await speakingDomain.getCurrentSkill();
        await speakingDomain.completeTopic(skill.id, a.topic);
        await completeTask('speak');
        return `Speaking practice logged (${skill.name}) ✓`;
      }
      case 'language':
        await languageDomain.logPractice(a.language);
        await completeTask('spanish');
        return `${a.language.name} practice logged ✓`;
      case 'journal': {
        const current = useForgeStore.getState().currentDay?.reflection.trim() ?? '';
        await saveReflection(current ? `${current}\n\n${a.text}` : a.text);
        return "Added to today's journal ✓";
      }
    }
  };

  const items = useMemo<Item[]>(() => {
    const quick: Item[] = parseQuickLog(query, ctx).map(q => ({
      key: q.key,
      label: q.label,
      group: q.detail ?? '',
      icon: q.fill ? CornerDownLeft : Zap,
      fill: q.fill,
      run: q.action ? () => {
        const action = q.action!;
        setBusy(true);
        perform(action)
          .then(msg => { showToast(msg); onClose(); })
          .catch(e => { showToast(e instanceof Error ? e.message : 'Could not log that', 'error'); setBusy(false); });
      } : undefined,
    }));

    const nav: Item[] = ALL_ENTRIES.map(e => ({
      key: e.screen, label: e.label, group: e.group, icon: e.icon, run: () => { setScreen(e.screen); onClose(); },
    }));
    const proj: Item[] = projects.filter(p => p.locations.length > 0).map(p => ({
      key: `project-${p.id}`, label: p.name, group: 'Project', icon: FolderKanban,
      run: () => {
        openLocation(p, p.locations[0]).catch(e => showToast(e instanceof Error ? e.message : 'Could not open', 'error'));
        onClose();
      },
    }));
    const q = query.trim().toLowerCase();
    return [...quick, ...[...nav, ...proj].filter(i => i.label.toLowerCase().includes(q))];
    // perform reads fresh store state; listing it would rebuild items every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, ctx, projects, setScreen, showToast, onClose]);

  const choose = (item?: Item) => {
    if (!item || busy) return;
    if (item.fill !== undefined) {
      setQuery(item.fill);
      setIndex(0);
      inputRef.current?.focus();
      return;
    }
    item.run?.();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(i => Math.min(i + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(i => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') choose(items[index]);
    else if (e.key === 'Tab' && items[index]?.fill !== undefined) { e.preventDefault(); choose(items[index]); }
  };

  return (
    <div className="palette-backdrop" onMouseDown={onClose}>
      <div className="palette" role="dialog" aria-label="Command palette" onMouseDown={e => e.stopPropagation()} onKeyDown={onKeyDown}>
        <input
          ref={inputRef}
          type="text"
          value={query}
          disabled={busy}
          onChange={e => { setQuery(e.target.value); setIndex(0); }}
          placeholder="Jump to a screen or project, or log: read, train chest…"
        />
        {items.length === 0 ? (
          <div className="empty">No matches</div>
        ) : (
          <ul>
            {items.map((item, i) => {
              const hint = !item.run && item.fill === undefined;
              return (
                <li key={item.key} className={`${i === index ? 'selected' : ''} ${hint ? 'hint' : ''}`}
                  onMouseEnter={() => setIndex(i)} onClick={() => choose(item)}>
                  <item.icon size={16} />
                  {item.label}
                  {item.group && <span className="group">{item.group}</span>}
                </li>
              );
            })}
          </ul>
        )}
        {!query.trim() && (
          <div className="palette-foot">
            Quick log: {COMMANDS.map(c => c.usage).join(' · ')}
          </div>
        )}
      </div>
    </div>
  );
}
