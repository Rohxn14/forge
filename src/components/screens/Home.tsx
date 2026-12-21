import { useEffect, useState } from 'react';
import { ArrowRight, CalendarCheck2, Check, CheckCircle2 } from 'lucide-react';
import { useForgeStore } from '../../store/useForgeStore';
import { challengeEngine, TASK_NAMES } from '../../engine/challenge';
import type { DayData } from '../../engine/challenge';
import { api } from '../../api/client';
import { TODAY_TASKS } from '../layout/nav';
import { Heatmap } from '../ui/Heatmap';
import { addDays, openPeriod, reviewsDomain } from '../../domains/reviews';
import type { Review } from '../../domains/reviews';

const TOTAL_TASKS = TASK_NAMES.length;

export function HomeScreen() {
  const { identity, currentDay, challengeStartDate, loadToday, setScreen, openReview } = useForgeStore();
  const [allDays, setAllDays] = useState<DayData[]>([]);
  const [reviews, setReviews] = useState<Review[] | null>(null);

  useEffect(() => {
    loadToday();
    api.getAllDays().then(setAllDays).catch(error => console.error('Error loading all days:', error));
    reviewsDomain.getAll().then(setReviews).catch(error => console.error('Error loading reviews:', error));
  }, [loadToday]);

  // Roll over to the new day at local midnight if the app is left open.
  useEffect(() => {
    const next = new Date();
    next.setHours(24, 0, 1, 0);
    const id = setTimeout(() => {
      loadToday();
      api.getAllDays().then(setAllDays).catch(error => console.error('Error loading all days:', error));
    }, next.getTime() - Date.now());
    return () => clearTimeout(id);
  }, [loadToday, currentDay?.date]);

  if (!currentDay || !identity || !challengeStartDate) {
    return <div className="container"><p>Loading…</p></div>;
  }

  const dayNumber = challengeEngine.getDayNumber(challengeStartDate, allDays);
  const targetDays = challengeEngine.getTargetDays(dayNumber);
  // Count only current tasks; older day records may carry retired keys.
  const doneCount = TASK_NAMES.filter(t => currentDay.tasks[t]).length;
  const percent = Math.round((doneCount / TOTAL_TASKS) * 100);
  const next = TODAY_TASKS.find(t => t.task && !currentDay.tasks[t.task]);
  const onlyReflectionLeft = doneCount === TOTAL_TASKS && !currentDay.completed;

  // Reviews that are open and not yet written
  const today = currentDay.date;
  const dueReviews = reviews === null ? [] : (['weekly', 'monthly'] as const)
    .map(kind => openPeriod(kind, today))
    .filter(p => p.end >= challengeStartDate && !reviews.some(r => r.id === p.id));

  // The active challenge window (75 or 150 days), stretched to today if past it.
  const lastDay = addDays(challengeStartDate, targetDays - 1);
  const heatmapTo = today > lastDay ? today : lastDay;
  const heatDays = [...allDays.filter(d => d.date !== today), currentDay];

  const R = 48;
  const C = 2 * Math.PI * R;

  return (
    <div className="container screen-fade">
      <section className="hero">
        <div>
          <div className="day">Day {dayNumber} <small>/ {targetDays}</small></div>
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

      {dueReviews.map(p => (
        <button key={p.id} className="review-due" onClick={() => openReview(p.id)}>
          <CalendarCheck2 size={18} />
          <span>
            <strong>{p.kind === 'monthly' ? `Your ${p.label} review` : p.end === today ? "This week's review" : "Last week's review"}</strong>
            {' is ready'}{p.kind === 'weekly' ? ` · ${p.label}` : ''}
          </span>
          <ArrowRight size={16} style={{ marginLeft: 'auto' }} />
        </button>
      ))}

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

      </div>

      <div className="section-title">Your {today > lastDay ? 'challenge' : `${targetDays} days`}</div>
      <div className="card">
        <Heatmap days={heatDays} from={challengeStartDate} to={heatmapTo} today={today} />
      </div>
    </div>
  );
}
