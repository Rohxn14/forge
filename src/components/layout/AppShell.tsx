import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Flame, Search } from 'lucide-react';
import { useForgeStore } from '../../store/useForgeStore';
import { TOP_NAV } from './nav';
import { formatClock } from '../../timer/useTimer';
import { enforceRunCap, rolloverPausedStudyTimers, useStudyTimers } from '../../timer/studyTimers';
import type { ActiveStudyTimer } from '../../timer/studyTimers';
import { formatDuration } from '../../domains/study';
import { challengeEngine } from '../../engine/challenge';
import { CommandPalette } from './CommandPalette';

const FAVICON_IDLE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%23ff6a2b'/%3E%3Cstop offset='1' stop-color='%23ffb347'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='32' height='32' rx='8' fill='url(%23g)'/%3E%3Cpath d='M16 6c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z' fill='white'/%3E%3C/svg%3E";
const FAVICON_RUNNING = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%23ff6a2b'/%3E%3Cstop offset='1' stop-color='%23ffb347'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='32' height='32' rx='8' fill='url(%23g)'/%3E%3Cpath d='M16 6c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z' fill='white'/%3E%3Ccircle cx='24.5' cy='24.5' r='7.5' fill='%230b0d11'/%3E%3Ccircle cx='24.5' cy='24.5' r='5.5' fill='%233ecf8e'/%3E%3C/svg%3E";

/** Screens that belong to a top-bar section, so the right tab stays highlighted */
const SECTION_OF: Record<string, string> = {
  timeline: 'domain-timeline',
  reading: 'home',
  speaking: 'home',
  study: 'home',
  fitness: 'home',
  language: 'home',
  spanish: 'home',
  reflection: 'home',
};

/** Shows the running study timer, or paused timer(s), clickable to jump straight into Study. */
function RunningTimers({
  timers,
  onOpenStudy,
}: {
  timers: ActiveStudyTimer[];
  onOpenStudy: (categoryId?: string | null) => void;
}) {
  const running = timers.find(t => t.running);
  const paused = timers.filter(t => !t.running);
  if (!running && paused.length === 0) return null;

  const tip = [
    running && `Running: ${running.categoryName}`,
    paused.length > 0 && `Paused: ${paused.map(p => p.categoryName).join(', ')}`,
  ].filter(Boolean).join(' · ');

  const targetCategoryId = running
    ? running.categoryId
    : paused.length === 1
      ? paused[0].categoryId
      : null;

  return (
    <button
      type="button"
      className="topbar-timer"
      onClick={() => onOpenStudy(targetCategoryId)}
      aria-label={tip}
      data-tip={tip}
      data-tip-align="end"
    >
      <span className={`timer-dot ${running ? 'on' : ''}`} />
      {running ? (
        <>
          <span className="label">{running.categoryName}</span>
          <span className="digits">{formatClock(running.elapsedMs)}</span>
          {paused.length > 0 && <span className="paused-extra">+{paused.length}</span>}
        </>
      ) : (
        <span>{paused.length} paused</span>
      )}
    </button>
  );
}

/** Keeps the Forge tab icon and adds the green status dot only while a timer is running. */
function useTabTimerIndicator(timers: ActiveStudyTimer[]) {
  const isRunning = timers.some(t => t.running);

  useEffect(() => {
    const href = isRunning ? FAVICON_RUNNING : FAVICON_IDLE;
    let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.type = 'image/svg+xml';
    if (link.href !== href) link.href = href;
  }, [isRunning]);
}

/**
 * Study timer housekeeping, on load and every 15 seconds: pause timers that have
 * run 2 hours unattended, then save timers left paused on earlier days.
 */
function useStudyTimerHousekeeping() {
  const { showToast, loadToday } = useForgeStore();
  useEffect(() => {
    const run = () => {
      const currentDate = useForgeStore.getState().currentDay?.date;
      if (currentDate && currentDate !== challengeEngine.getTodayKey()) {
        loadToday().catch(() => {});
      }
      const capped = enforceRunCap();
      return rolloverPausedStudyTimers()
        .then(saved => {
          const parts: string[] = [];
          if (capped.length) parts.push(`Paused ${capped.join(', ')} after 2h`);
          if (saved.length > 0) {
            const dates = [...new Set(saved.map(s => s.date))];
            const what = saved.map(s => `${formatDuration(s.durationSec)} of ${s.categoryName}`).join(', ');
            parts.push(`Saved paused study (${dates.join(', ')}): ${what}`);
          }
          if (parts.length > 0) showToast(parts.join(' · '), 'info');
        })
        .catch(err => {
          if (capped.length) showToast(`${capped.join(', ')} timer paused after 2 hours of running`, 'info');
          console.error('Study timer rollover failed:', err);
        });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') run();
    };
    run();
    const id = setInterval(run, 15_000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [showToast, loadToday]);
}

export function AppShell({ children }: { children: ReactNode }) {
  const { currentScreen, studyAnalyticsOrigin, setScreen, openStudyCategory } = useForgeStore();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const timers = useStudyTimers();
  const hasTimer = timers.length > 0;
  const active = currentScreen === 'study-analytics'
    ? (studyAnalyticsOrigin === 'study' ? 'home' : 'analytics')
    : (SECTION_OF[currentScreen] ?? currentScreen);
  useStudyTimerHousekeeping();
  useTabTimerIndicator(timers);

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
        <div className={`topbar-inner ${hasTimer ? 'has-timer' : ''}`}>
          <div className="topbar-brand" onClick={() => setScreen('home')} title="Today">
            <span className="logo"><Flame size={16} /></span>
            <span className="topbar-brand-text">Forge</span>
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

          <RunningTimers timers={timers} onOpenStudy={openStudyCategory} />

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
