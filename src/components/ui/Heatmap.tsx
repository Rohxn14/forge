import { useState } from 'react';
import { TASK_NAMES } from '../../engine/challenge';
import type { DayData } from '../../engine/challenge';
import { addDays, mondayOf } from '../../domains/reviews';

/** Shade steps, light to strong. Step 4 is reserved for a fully completed day. */
const LEVELS = ['No tasks', '1–2 tasks', '3–4 tasks', '5–6 tasks', 'Day complete'];
const ROW_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];

function levelOf(day: DayData | undefined): number {
  if (!day) return 0;
  if (day.completed) return 4;
  const done = TASK_NAMES.filter(t => day.tasks[t]).length;
  return done === 0 ? 0 : done <= 2 ? 1 : done <= 4 ? 2 : 3;
}

const fmt = (key: string, opts: Intl.DateTimeFormatOptions) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
};

interface Props {
  days: DayData[];
  /** Inclusive local date keys */
  from: string;
  to: string;
  today: string;
}

/** GitHub-style calendar: one column per week (Mon–Sun), one cell per day, shaded by tasks done. */
export function Heatmap({ days, from, to, today }: Props) {
  const [hover, setHover] = useState<{ key: string; x: number; y: number } | null>(null);
  const byDate = new Map(days.map(d => [d.date, d]));

  const weeks: string[][] = [];
  for (let monday = mondayOf(from); monday <= to; monday = addDays(monday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
  }

  const describe = (key: string) => {
    const day = byDate.get(key);
    const when = fmt(key, { weekday: 'short', month: 'short', day: 'numeric' });
    if (key > today) return `${when}: upcoming`;
    if (!day) return `${when}: nothing logged`;
    const done = TASK_NAMES.filter(t => day.tasks[t]).length;
    return `${when}: ${day.completed ? 'day complete' : `${done} of ${TASK_NAMES.length} tasks`}`;
  };

  const showTip = (el: HTMLElement, key: string) => {
    const hostEl = el.closest('.heatmap') as HTMLElement | null;
    if (!hostEl) return;
    const r = el.getBoundingClientRect();
    const host = hostEl.getBoundingClientRect();
    const rawX = r.left - host.left + r.width / 2;
    const pad = Math.min(110, host.width / 2 - 8);
    const clampedX = Math.max(pad, Math.min(host.width - pad, rawX));
    setHover({ key, x: clampedX, y: r.top - host.top });
  };

  return (
    <div className="heatmap">
      <div className="heatmap-scroll" onScroll={() => setHover(null)}>
        <div className="heatmap-grid" role="group" aria-label="Daily task completion">
          <div className="heatmap-rowlabels" aria-hidden>
            <span />
            {ROW_LABELS.map((l, i) => <span key={i}>{l}</span>)}
          </div>
          {weeks.map((week, wi) => {
            const firstOfMonth = week.find(k => k.endsWith('-01') && k >= from && k <= to);
            const showMonth = wi === 0 || !!firstOfMonth;
            return (
              <div key={week[0]} className="heatmap-col">
                <span className="heatmap-month" aria-hidden>
                  {showMonth ? fmt(firstOfMonth ?? (week[0] < from ? from : week[0]), { month: 'short' }) : ''}
                </span>
                {week.map(key => {
                  if (key < from || key > to) return <span key={key} className="heatmap-cell out" aria-hidden />;
                  const future = key > today;
                  const level = future ? -1 : levelOf(byDate.get(key));
                  return (
                    <span
                      key={key}
                      role="img"
                      tabIndex={0}
                      title={describe(key)}
                      className={`heatmap-cell ${future ? 'future' : `l${level}`} ${key === today ? 'today' : ''}`}
                      aria-label={describe(key)}
                      onMouseEnter={e => showTip(e.currentTarget, key)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={e => showTip(e.currentTarget, key)}
                      onBlur={() => setHover(null)}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {hover && (
        <div className="heatmap-tip" style={{ left: hover.x, top: hover.y }} role="tooltip">{describe(hover.key)}</div>
      )}

      <div className="heatmap-legend">
        <span>Less</span>
        {LEVELS.map((label, i) => <span key={label} className={`heatmap-cell l${i}`} title={label} aria-label={label} />)}
        <span>Day complete</span>
      </div>
    </div>
  );
}
