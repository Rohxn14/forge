import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Flame, Search } from 'lucide-react';
import { useForgeStore } from '../../store/useForgeStore';
import { TOP_NAV } from './nav';
import { formatClock } from '../../timer/useTimer';
import { enforceRunCap, rolloverPausedStudyTimers, useStudyTimers } from '../../timer/studyTimers';
import { formatDuration } from '../../domains/study';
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

/** Shows the running study timer, or how many are paused, so none is forgotten. */
function RunningTimers({ onOpen }: { onOpen: (screen: string) => void }) {
  const timers = useStudyTimers();
  const running = timers.find(t => t.running);
  const paused = timers.filter(t => !t.running);
  if (!running && paused.length === 0) return null;

  const tip = [
    running && `Running: ${running.categoryName}`,
    paused.length > 0 && `Paused: ${paused.map(p => p.categoryName).join(', ')}`,
  ].filter(Boolean).join(' · ');

  return (
    <button className="topbar-timer" onClick={() => onOpen('study')} aria-label={tip} data-tip={tip}>
      <span className={`timer-dot ${running ? 'on' : ''}`} />
      {running ? (
        <>
          <span className="label">{running.categoryName}</span>
          <span className="digits">{formatClock(running.elapsedMs)}</span>
          {paused.length > 0 && <span className="label">+{paused.length} paused</span>}
        </>
      ) : (
        <span>{paused.length} paused</span>
      )}
    </button>
  );
}

/**
 * Study timer housekeeping, on load and every 15 seconds: pause timers that have
 * run 2 hours unattended, then save timers left paused on earlier days.
 */
function useStudyTimerHousekeeping() {
  const { showToast } = useForgeStore();
  useEffect(() => {
    const run = () => {
      const capped = enforceRunCap();
      if (capped.length) showToast(`${capped.join(', ')} timer paused after 2 hours of running`, 'info');
      return rolloverPausedStudyTimers()
      .then(saved => {
        if (saved.length === 0) return;
        const what = saved.map(s => `${formatDuration(s.durationSec)} of ${s.categoryName}`).join(', ');
        showToast(`Saved paused study time from ${saved[0].date}: ${what}`, 'info');
      })
      .catch(err => console.error('Study timer rollover failed:', err));
    };
    run();
    const id = setInterval(run, 15_000);
    return () => clearInterval(id);
  }, [showToast]);
}

export function AppShell({ children }: { children: ReactNode }) {
  const { currentScreen, setScreen } = useForgeStore();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const active = SECTION_OF[currentScreen] ?? currentScreen;
  useStudyTimerHousekeeping();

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
          <div className="topbar-brand" onClick={() => setScreen('home')} title="Today">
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
                aria-label={e.label}
                data-tip={e.label}
              >
                <e.icon size={16} />
                <span>{e.label}</span>
              </button>
            ))}
          </nav>

          <RunningTimers onOpen={setScreen} />

          <button className="topbar-search" onClick={() => setPaletteOpen(true)} aria-label="Jump to… (Ctrl K)" data-tip="Jump to… (Ctrl K)" data-tip-align="end">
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
