import { useEffect, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Ban } from 'lucide-react';
import { useForgeStore } from '../../store/useForgeStore';
import { challengeEngine } from '../../engine/challenge';
import type { DayData } from '../../engine/challenge';
import { api } from '../../api/client';
import { TODAY_TASKS } from '../layout/nav';

const TOTAL_TASKS = 7;

export function HomeScreen() {
  const { identity, currentDay, challengeStartDate, loadToday, setScreen, toggleNoJunkDopamine } = useForgeStore();
  const [allDays, setAllDays] = useState<DayData[]>([]);

  useEffect(() => {
    loadToday();
    api.getAllDays().then(setAllDays).catch(error => console.error('Error loading all days:', error));
  }, [loadToday]);

  if (!currentDay || !identity || !challengeStartDate) {
    return <div className="container"><p>Loading…</p></div>;
  }

  const dayNumber = challengeEngine.getDayNumber(challengeStartDate, allDays);
  const doneCount = Object.values(currentDay.tasks).filter(Boolean).length;
  const percent = Math.round((doneCount / TOTAL_TASKS) * 100);
  const next = TODAY_TASKS.find(t => t.task && !currentDay.tasks[t.task]);
  const onlyReflectionLeft = doneCount === TOTAL_TASKS && !currentDay.completed;

  const R = 48;
  const C = 2 * Math.PI * R;

  return (
    <div className="container screen-fade">
      <section className="hero">
        <div>
          <div className="day">Day {dayNumber} <small>/ 75</small></div>
          <p className="statement">
            <strong style={{ color: 'var(--text)' }}>{identity.name}</strong>
            {identity.statement ? ` — ${identity.statement}` : ''}
          </p>
        </div>
        <div className="ring" role="img" aria-label={`${doneCount} of ${TOTAL_TASKS} tasks done`}>
          <svg width="112" height="112" viewBox="0 0 112 112">
            <circle cx="56" cy="56" r={R} fill="none" stroke="var(--border)" strokeWidth="8" />
            <circle
              cx="56" cy="56" r={R} fill="none" stroke="var(--accent)" strokeWidth="8" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - percent / 100)}
              style={{ transition: 'stroke-dashoffset 0.6s ease' }}
            />
          </svg>
          <div className="ring-label"><div>{doneCount}/{TOTAL_TASKS}<small>tasks done</small></div></div>
        </div>
      </section>

      {currentDay.completed ? (
        <div className="banner-complete"><CheckCircle2 size={20} /> Day complete. You honored your identity today.</div>
      ) : onlyReflectionLeft ? (
        <div className="banner-hint" onClick={() => setScreen('reflection')} style={{ cursor: 'pointer' }}>
          All tasks are checked, but today still needs a journal entry. <ArrowRight size={16} />
        </div>
      ) : next ? (
        <div className="banner-hint" onClick={() => setScreen(next.screen)} style={{ cursor: 'pointer' }}>
          Up next: <strong>{next.label}</strong> <ArrowRight size={16} />
        </div>
      ) : null}

      <div className="section-title" style={{ marginTop: 0 }}>Today</div>
      <div className="task-grid">
        {TODAY_TASKS.map(t => {
          const done = !!t.task && currentDay.tasks[t.task];
          return (
            <button key={t.screen} className={`task-tile ${done ? 'done' : ''}`} onClick={() => setScreen(t.screen)}>
              <span className="icon"><t.icon size={20} /></span>
              <span className="meta">
                <div className="title">{t.label}</div>
                <div className="sub">{done ? 'Done' : t.subtitle}</div>
              </span>
              <span className="check"><Check size={14} /></span>
            </button>
          );
        })}

        <button className={`task-tile ${currentDay.tasks.noJunkDopamine ? 'done' : ''}`} onClick={toggleNoJunkDopamine}>
          <span className="icon"><Ban size={20} /></span>
          <span className="meta">
            <div className="title">No junk dopamine</div>
            <div className="sub">{currentDay.tasks.noJunkDopamine ? 'Held the line' : 'Tap to confirm'}</div>
          </span>
          <span className="check"><Check size={14} /></span>
        </button>
      </div>
    </div>
  );
}
