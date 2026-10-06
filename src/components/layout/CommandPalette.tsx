import { useEffect, useMemo, useRef, useState } from 'react';
import { FolderKanban } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ALL_ENTRIES } from './nav';
import { openLocation, useProjects } from '../../projects/registry';
import { useForgeStore } from '../../store/useForgeStore';

interface Item {
  key: string;
  label: string;
  group: string;
  icon: LucideIcon;
  run: () => void;
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const { setScreen, showToast } = useForgeStore();
  const { projects } = useProjects();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), []);

  const items = useMemo<Item[]>(() => {
    const nav: Item[] = ALL_ENTRIES.map(e => ({
      key: e.screen, label: e.label, group: e.group, icon: e.icon, run: () => setScreen(e.screen),
    }));
    const proj: Item[] = projects.filter(p => p.locations.length > 0).map(p => ({
      key: `project-${p.id}`, label: p.name, group: 'Project', icon: FolderKanban,
      run: () => { openLocation(p, p.locations[0]).catch(e => showToast(e instanceof Error ? e.message : 'Could not open', 'error')); },
    }));
    const q = query.trim().toLowerCase();
    return [...nav, ...proj].filter(i => i.label.toLowerCase().includes(q));
  }, [query, projects, setScreen, showToast]);

  const choose = (item?: Item) => {
    if (!item) return;
    item.run();
    onClose();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(i => Math.min(i + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(i => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') choose(items[index]);
  };

  return (
    <div className="palette-backdrop" onMouseDown={onClose}>
      <div className="palette" role="dialog" aria-label="Command palette" onMouseDown={e => e.stopPropagation()} onKeyDown={onKeyDown}>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={e => { setQuery(e.target.value); setIndex(0); }}
          placeholder="Jump to a screen or project…"
        />
        {items.length === 0 ? (
          <div className="empty">No matches</div>
        ) : (
          <ul>
            {items.map((item, i) => (
              <li key={item.key} className={i === index ? 'selected' : ''} onMouseEnter={() => setIndex(i)} onClick={() => choose(item)}>
                <item.icon size={16} />
                {item.label}
                <span className="group">{item.group}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
