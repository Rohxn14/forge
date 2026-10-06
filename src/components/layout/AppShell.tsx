import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Flame, Search } from 'lucide-react';
import { useForgeStore } from '../../store/useForgeStore';
import { TOP_NAV } from './nav';
import { CommandPalette } from './CommandPalette';

/** Screens that belong to a top-bar section, so the right tab stays highlighted */
const SECTION_OF: Record<string, string> = {
  timeline: 'domain-timeline',
  reading: 'home',
  speaking: 'home',
  study: 'home',
  fitness: 'home',
  spanish: 'home',
  reflection: 'home',
};

export function AppShell({ children }: { children: ReactNode }) {
  const { currentScreen, setScreen } = useForgeStore();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const active = SECTION_OF[currentScreen] ?? currentScreen;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(o => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-brand" onClick={() => setScreen('home')}>
            <span className="logo"><Flame size={16} /></span>
            Forge
          </div>

          <nav className="topbar-nav" aria-label="Main">
            {TOP_NAV.map(e => (
              <button
                key={e.screen}
                className={`nav-item ${active === e.screen ? 'active' : ''}`}
                onClick={() => setScreen(e.screen)}
                aria-current={active === e.screen ? 'page' : undefined}
              >
                <e.icon size={16} />
                <span>{e.label}</span>
              </button>
            ))}
          </nav>

          <button className="topbar-search" onClick={() => setPaletteOpen(true)} aria-label="Jump to…">
            <Search size={14} />
            <span className="topbar-search-text">Jump to…</span>
            <span className="kbd">Ctrl K</span>
          </button>
        </div>
      </header>

      <main className="shell-main">{children}</main>

      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}
