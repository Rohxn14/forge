import { useMemo } from 'react';
import { ArrowUpRight, BarChart3 } from 'lucide-react';
import { localDateKey } from '../../engine/challenge';
import { formatDuration } from '../../domains/study';
import type { StudyCategory, StudySession } from '../../domains/study';
import { addDays, mondayOf } from '../../domains/reviews';
import { buildTopicColorMap, resolveStudySessions } from '../../domains/analytics';

interface Props {
  sessions: StudySession[];
  categories: StudyCategory[];
  projects: { id: string; name: string }[];
  onOpen: () => void;
}

export function StudyAnalyticsBar({ sessions, categories, projects, onOpen }: Props) {
  const todayKey = localDateKey();
  const weekStart = mondayOf(todayKey);
  const monthStart = `${todayKey.slice(0, 7)}-01`;

  const summary = useMemo(() => {
    const resolved = resolveStudySessions(sessions, categories, projects);
    let totalSec = 0;
    let weekSec = 0;
    let monthSec = 0;
    const catTotals = new Map<string, number>();

    for (const s of resolved) {
      totalSec += s.durationSec;
      if (s.dateKey >= weekStart && s.dateKey <= todayKey) weekSec += s.durationSec;
      if (s.dateKey >= monthStart && s.dateKey <= todayKey) monthSec += s.durationSec;
      catTotals.set(s.resolvedCategoryName, (catTotals.get(s.resolvedCategoryName) ?? 0) + s.durationSec);
    }

    const sortedCats = [...catTotals.entries()].sort((a, b) => b[1] - a[1]);
    const colorMap = buildTopicColorMap(sortedCats.map(([k]) => k));
    const topSlices = sortedCats.map(([name, sec]) => ({
      name,
      sec,
      pct: totalSec > 0 ? (sec / totalSec) * 100 : 0,
      color: colorMap.get(name) ?? '#646e84',
    }));

    // 7-day mini stacked bars colored by category
    const last7Days = Array.from({ length: 7 }, (_, i) => addDays(todayKey, i - 6));
    const daySegments = last7Days.map(dk => {
      const daySess = resolved.filter(s => s.dateKey === dk);
      const dayTotal = daySess.reduce((a, s) => a + s.durationSec, 0);
      const byCat = new Map<string, number>();
      for (const s of daySess) {
        byCat.set(s.resolvedCategoryName, (byCat.get(s.resolvedCategoryName) ?? 0) + s.durationSec);
      }
      const segments = [...byCat.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([name, sec]) => ({
          name,
          sec,
          color: colorMap.get(name) ?? '#646e84',
        }));
      return { dateKey: dk, totalSec: dayTotal, segments };
    });
    const maxDaySec = Math.max(1, ...daySegments.map(d => d.totalSec));

    return {
      totalSec,
      weekSec,
      monthSec,
      sessionCount: resolved.length,
      categoryCount: sortedCats.length,
      topSlices,
      daySegments,
      maxDaySec,
    };
  }, [sessions, categories, projects, weekStart, monthStart, todayKey]);

  return (
    <button
      type="button"
      className="card card-interactive study-analytics-bar"
      onClick={onOpen}
    >
      <div className="study-bar-top">
        <div className="study-bar-brand">
          <span className="domain-icon" style={{ background: 'var(--cool-soft)', color: 'var(--cool)' }}>
            <BarChart3 size={20} />
          </span>
          <div>
            <div className="study-bar-title">
              <span>Study Analytics</span>
              <span className="badge badge-cool">Categories &amp; Trends</span>
            </div>
            <div className="study-bar-sub">
              {summary.sessionCount === 0
                ? 'Open category-colored day, week, month & year graphs'
                : `${summary.sessionCount} sessions · ${summary.categoryCount} categories · Filter by day, week, month & year`}
            </div>
          </div>
        </div>

        <div className="study-bar-metrics">
          <div className="study-bar-stat">
            <span className="study-bar-stat-label">This week</span>
            <span className="study-bar-stat-val">{formatDuration(summary.weekSec)}</span>
          </div>
          <div className="study-bar-stat">
            <span className="study-bar-stat-label">This month</span>
            <span className="study-bar-stat-val">{formatDuration(summary.monthSec)}</span>
          </div>
          <div className="study-bar-stat">
            <span className="study-bar-stat-label">All time</span>
            <span className="study-bar-stat-val" style={{ color: 'var(--cool)' }}>
              {formatDuration(summary.totalSec)}
            </span>
          </div>

          <div className="study-bar-spark" aria-hidden title="Last 7 days by category">
            {summary.daySegments.map(day => (
              <div key={day.dateKey} className="study-bar-spark-col">
                {day.totalSec > 0 ? (
                  <div
                    className="study-bar-spark-stack"
                    style={{ height: `${Math.max(18, Math.round((day.totalSec / summary.maxDaySec) * 100))}%` }}
                  >
                    {day.segments.map(seg => (
                      <span
                        key={seg.name}
                        style={{
                          flexGrow: seg.sec,
                          background: seg.color,
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="study-bar-spark-empty" />
                )}
              </div>
            ))}
          </div>

          <span className="study-bar-cta">
            Graphs <ArrowUpRight size={15} />
          </span>
        </div>
      </div>

      {summary.topSlices.length > 0 && (
        <div className="topic-strip-wrap">
          <div className="topic-strip" aria-hidden>
            {summary.topSlices.map(sl => (
              <span
                key={sl.name}
                style={{ flexGrow: Math.max(sl.sec, 1), minWidth: '4px', background: sl.color }}
                title={`${sl.name}: ${formatDuration(sl.sec)}`}
              />
            ))}
          </div>
          <div className="topic-pills-inline">
            {summary.topSlices.map(sl => (
              <span key={sl.name} className="topic-mini-pill">
                <span className="analytics-dot" style={{ background: sl.color }} />
                <span>{sl.name}</span>
                <span style={{ color: 'var(--text-faint)' }}>{formatDuration(sl.sec)}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </button>
  );
}
