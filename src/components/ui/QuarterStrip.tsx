import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { formatDuration } from '../../domains/study';
import type { StudySession } from '../../domains/study';
import type { ActiveStudyTimer } from '../../timer/studyTimers';
import { addDays } from '../../domains/reviews';
import {
  STUDY_QUARTERS,
  computeDateWindowQuarters,
  earliestTrackedDate,
} from '../../domains/studyQuarters';
import type { QuarterPeriodSummary } from '../../domains/studyQuarters';

const toLocalDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const fmtShortDate = (key: string, includeWeekday: boolean) => {
  const dt = toLocalDate(key);
  return includeWeekday
    ? dt.toLocaleDateString(undefined, { weekday: 'short' })
    : String(dt.getDate());
};

const fmtFullDate = (key: string) =>
  toLocalDate(key).toLocaleDateString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric',
  });

const fmtDayHeading = (dateKey: string, todayKey: string) => {
  if (dateKey === todayKey) {
    return `Today · ${toLocalDate(dateKey).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
  }
  if (dateKey === addDays(todayKey, -1)) {
    return `Yesterday · ${toLocalDate(dateKey).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
  }
  return fmtFullDate(dateKey);
};

/** Rounds averages cleanly to whole minutes so zero reads "0m" instead of "0s". */
const fmtAvg = (sec: number): string => {
  if (!Number.isFinite(sec) || sec < 30) return '0m';
  return formatDuration(Math.round(sec / 60) * 60);
};

const LEGEND_STEPS = ['<5m', '5–30m', '30–75m', '75–120m', '2h+'];

/** Next local quarter boundary (09:00, 12:00, 15:00, 18:00, 21:00, or next day's 09:00). */
function msUntilNextQuarterBoundary(nowMs = Date.now()): number {
  const dt = new Date(nowMs);
  const hours = [9, 12, 15, 18, 21];
  for (const h of hours) {
    const candidate = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), h, 0, 1, 0);
    if (candidate.getTime() > nowMs) return candidate.getTime() - nowMs;
  }
  const tomorrow = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1, 9, 0, 1, 0);
  return Math.max(1000, tomorrow.getTime() - nowMs);
}

/**
 * Quiet Q1–Q4 (9 AM – 9 PM) breakdown for weekly and monthly reviews.
 * Uses a light-green to strong-bright-green scale to show active windows
 * without breaking down by subject/category.
 */
export function QuarterReviewSection({
  summary,
  kind,
}: {
  summary: QuarterPeriodSummary;
  kind: 'weekly' | 'monthly';
}) {
  const [hover, setHover] = useState<{ label: string; x: number; y: number } | null>(null);
  const isWeekly = kind === 'weekly';

  const showTip = (el: HTMLElement, label: string) => {
    const hostEl = el.closest('.q-card') as HTMLElement | null;
    if (!hostEl) return;
    const r = el.getBoundingClientRect();
    const host = hostEl.getBoundingClientRect();
    const rawX = r.left - host.left + r.width / 2;
    const pad = Math.min(110, host.width / 2 - 8);
    const clampedX = Math.max(pad, Math.min(host.width - pad, rawX));
    setHover({ label, x: clampedX, y: r.top - host.top });
  };

  return (
    <>
      <div className="section-title">Study windows (Q1–Q4)</div>
      <div className="card q-card">
        <div className="q-head">
          <span className="q-subtitle">9 AM – 9 PM in 3-hour quarters · bars show % of days with 5m+ active clock</span>
          {summary.offHoursSec >= 60 && (
            <span className="q-meta">
              Off-hours: {formatDuration(summary.offHoursSec)}
              {summary.offHoursDays > 0 ? ` (${summary.offHoursDays}d)` : ''}
            </span>
          )}
        </div>

        {/* Summary bars per quarter */}
        <div className="q-bars">
          {summary.quarters.map(q => {
            const pct = q.denominatorDays > 0 ? Math.min(100, q.consistencyPct) : 0;
            return (
              <div key={q.id} className="q-bar-row">
                <div className="q-bar-label">
                  <strong>{q.id}</strong>
                  <span>{q.shortRange}</span>
                </div>
                <div className="q-bar-track" aria-hidden title={`${q.id}: ${pct}% of days active (${q.activeDays}/${q.denominatorDays}d)`}>
                  <div
                    className={`q-bar-fill q-g${q.level}`}
                    style={{ width: q.activeDays > 0 ? `${Math.max(pct, 6)}%` : '0%' }}
                  />
                </div>
                <div className="q-bar-stats">
                  <span className="q-days">
                    {q.activeDays}/{q.denominatorDays}d
                  </span>
                  <span className="q-sub">
                    {q.totalSec > 0 ? `${formatDuration(q.totalSec)} · avg/run ${formatDuration(q.avgRunSec)}` : '—'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Quarter-wise matrix grid */}
        <div className="q-matrix-wrap" onScroll={() => setHover(null)}>
          <div
            className={`q-matrix ${isWeekly ? 'weekly' : 'monthly'}`}
            style={{ gridTemplateColumns: `32px repeat(${summary.days.length}, minmax(${isWeekly ? '24px' : '14px'}, 1fr))` }}
            role="group"
            aria-label="Quarter-wise study activity grid"
          >
            <div className="q-matrix-corner" />
            {summary.days.map(day => (
              <div key={day.dateKey} className="q-col-label" title={fmtFullDate(day.dateKey)}>
                {fmtShortDate(day.dateKey, isWeekly)}
              </div>
            ))}

            {STUDY_QUARTERS.map(q => (
              <div key={q.id} className="q-matrix-row">
                <div className="q-row-label" title={q.rangeLabel}>{q.id}</div>
                {summary.days.map(day => {
                  const sec = day.quarters[q.index];
                  const level = day.future ? -1 : day.levels[q.index];
                  const tip = day.future
                    ? `${fmtFullDate(day.dateKey)} · ${q.id}: upcoming`
                    : `${fmtFullDate(day.dateKey)} · ${q.id} (${q.shortRange}): ${sec > 0 ? formatDuration(sec) : 'inactive'}`;
                  return (
                    <span
                      key={`${q.id}-${day.dateKey}`}
                      role="img"
                      tabIndex={0}
                      title={tip}
                      aria-label={tip}
                      className={`q-cell ${day.future ? 'future' : `q-g${level}`}`}
                      onMouseEnter={e => showTip(e.currentTarget, tip)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={e => showTip(e.currentTarget, tip)}
                      onBlur={() => setHover(null)}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {hover && (
          <div className="heatmap-tip" style={{ left: hover.x, top: hover.y }} role="tooltip">
            {hover.label}
          </div>
        )}

        <div className="q-foot">
          <div className="q-legend">
            <span>Cell:</span>
            {LEGEND_STEPS.map((label, i) => (
              <span key={label} className={`q-cell q-g${i}`} title={label} aria-label={label} />
            ))}
            <span>2h+</span>
          </div>
          {summary.trackedSessionCount === 0 && (
            <span className="q-note">No timed study runs recorded in this period yet.</span>
          )}
          {summary.untrackedSessionCount > 0 && (
            <span className="q-note">
              Excludes {summary.untrackedSessionCount} session{summary.untrackedSessionCount === 1 ? '' : 's'} logged without run times.
            </span>
          )}
        </div>
      </div>
    </>
  );
}

/**
 * Compact day-by-day quarter panel embedded on the back face of the
 * "Studied today" flip card. Shows 4 date-wise boxes (time spent only),
 * arrows & swipe (up to 1 week back), and tracking-aware averages.
 */
export function StudiedTodayPanel({
  sessions,
  timers,
  todayKey,
  challengeStart,
  onClose,
}: {
  sessions: StudySession[];
  timers: ActiveStudyTimer[];
  todayKey: string;
  challengeStart?: string;
  onClose: () => void;
}) {
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [clockTick, setClockTick] = useState(() => Date.now());
  const prevTodayRef = useRef(todayKey);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  const minDate = addDays(todayKey, -6);

  // Keep selectedDate following today on rollover and never stranded before minDate.
  useEffect(() => {
    const prevToday = prevTodayRef.current;
    prevTodayRef.current = todayKey;
    setSelectedDate(cur => {
      if (cur === prevToday || cur > todayKey) return todayKey;
      if (cur < minDate) return minDate;
      return cur;
    });
  }, [todayKey, minDate]);

  const hasRunning = timers.some(t => t.running);

  // Tick every second while a timer is running, and at 09/12/15/18/21 boundaries when idle.
  useEffect(() => {
    if (hasRunning) {
      const id = setInterval(() => setClockTick(Date.now()), 1000);
      return () => clearInterval(id);
    }
    let id: ReturnType<typeof setTimeout>;
    const schedule = () => {
      id = setTimeout(() => {
        setClockTick(Date.now());
        schedule();
      }, msUntilNextQuarterBoundary());
    };
    schedule();
    return () => clearTimeout(id);
  }, [hasRunning]);

  const nowMs = clockTick;

  // Floor averages at the earliest segment-tracked date (or challengeStart) so day 1 isn't divided by 7.
  const effectiveStart = useMemo(() => {
    const firstSeg = earliestTrackedDate(sessions, timers);
    if (firstSeg && challengeStart) return firstSeg > challengeStart ? firstSeg : challengeStart;
    return firstSeg ?? challengeStart ?? todayKey;
  }, [sessions, timers, challengeStart, todayKey]);

  const last7Summary = useMemo(
    () => computeDateWindowQuarters(sessions, timers, minDate, todayKey, todayKey, nowMs, effectiveStart),
    [sessions, timers, minDate, todayKey, nowMs, effectiveStart],
  );

  const activeDay = useMemo(() => {
    const found = last7Summary.days.find(d => d.dateKey === selectedDate);
    if (found) return found;
    return computeDateWindowQuarters(sessions, timers, selectedDate, selectedDate, todayKey, nowMs, effectiveStart).days[0];
  }, [last7Summary, sessions, timers, selectedDate, todayKey, nowMs, effectiveStart]);

  const canGoBack = selectedDate > minDate;
  const canGoNext = selectedDate < todayKey;
  const stepBack = () => {
    if (!canGoBack) return;
    setSelectedDate(d => {
      const prev = addDays(d, -1);
      return prev < minDate ? minDate : prev;
    });
  };
  const stepForward = () => {
    if (!canGoNext) return;
    setSelectedDate(d => {
      const next = addDays(d, 1);
      return next > todayKey ? todayKey : next;
    });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    swipeStart.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeStart.current) return;
    const dx = e.clientX - swipeStart.current.x;
    const dy = e.clientY - swipeStart.current.y;
    swipeStart.current = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      if (dx > 0) stepBack();
      else stepForward();
    }
  };
  const onPointerCancel = () => { swipeStart.current = null; };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); stepBack(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); stepForward(); }
  };

  const heading = fmtDayHeading(selectedDate, todayKey);
  const headingTotal = activeDay.totalTrackedSec;
  const avgLabel = last7Summary.elapsedDays > 0 ? `${last7Summary.elapsedDays}d avg` : 'Avg';

  return (
    <div
      className="card q-panel"
      role="region"
      aria-label="Study time by quarter"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onKeyDown={onKeyDown}
    >
      {/* Top toolbar */}
      <div className="q-panel-top">
        <div className="q-nav">
          <button type="button" className="icon-btn q-arrow" onClick={stepBack} disabled={!canGoBack} aria-label="Previous day">
            <ChevronLeft size={15} />
          </button>
          <span className="q-nav-label">
            <strong>{heading}</strong>
            <span className="q-nav-total">{headingTotal > 0 ? formatDuration(headingTotal) : '0m'}</span>
          </span>
          <button type="button" className="icon-btn q-arrow" onClick={stepForward} disabled={!canGoNext} aria-label="Next day">
            <ChevronRight size={15} />
          </button>
        </div>

        <button type="button" className="icon-btn q-close" onClick={onClose} aria-label="Flip back to Studied today" title="Back to Studied today">
          <X size={14} />
        </button>
      </div>

      {/* 4 clean quarter boxes — time spent only */}
      <div className="q-boxes">
        {STUDY_QUARTERS.map(q => {
          const dayBox = activeDay.quarters[q.index];
          const isFuture = dayBox.status === 'future';
          const avgSec = last7Summary.quarterAvgSec[q.index];
          const hasElapsed = last7Summary.quarterElapsedDays[q.index] > 0;

          return (
            <div key={q.id} className={`q-box ${isFuture ? 'future' : ''}`}>
              <div className={`q-box-bar ${isFuture ? 'q-g0' : `q-g${dayBox.level}`}`} />
              <div className="q-box-head">
                <span className="q-box-id">{q.id}</span>
                <span className="q-box-range">{q.shortRange}</span>
              </div>
              <div className="q-box-val">
                {isFuture ? '—' : dayBox.sec > 0 ? formatDuration(dayBox.sec) : '0m'}
              </div>
              <div className="q-box-avg">
                {hasElapsed ? `avg ${fmtAvg(avgSec)}` : '—'}
              </div>
            </div>
          );
        })}
      </div>

      {/* Averages footer */}
      <div className="q-panel-foot">
        <span>{avgLabel} <strong>{fmtAvg(last7Summary.dailyAvgSec)}</strong>/d</span>
        <span>Qtr avg <strong>{fmtAvg(last7Summary.overallQuarterAvgSec)}</strong>/qtr</span>
        {activeDay.offHoursSec >= 60 && (
          <span className="q-foot-muted">Off-hrs {formatDuration(activeDay.offHoursSec)}</span>
        )}
        {activeDay.untrackedCount > 0 && (
          <span className="q-foot-muted">{activeDay.untrackedCount} untracked</span>
        )}
      </div>
    </div>
  );
}
