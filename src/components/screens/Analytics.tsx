import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Brush,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Dumbbell,
  GraduationCap,
  Languages,
  Mic,
  Sparkles,
} from 'lucide-react';
import { BackButton } from '../ui/BackButton';
import { useForgeStore } from '../../store/useForgeStore';
import { api } from '../../api/client';
import { challengeEngine, localDateKey } from '../../engine/challenge';
import type { DayData } from '../../engine/challenge';
import { formatDuration, sessionSeconds, studyDomain } from '../../domains/study';
import type { StudyCategory, StudySession } from '../../domains/study';
import { findExercise, findWorkout, workoutsApi } from '../../domains/workouts';
import type { WorkoutCycle, WorkoutSession } from '../../domains/workouts';
import { PLAN } from '../../domains/trainingPlan';
import {
  buildOverallSeries,
  buildTopicColorMap,
  eventDateKey,
  isArchivedEvent,
  parseEventData,
  resolveStudySessions,
} from '../../domains/analytics';
import type { OverallPeriodPoint, RawAnalyticsEvent } from '../../domains/analytics';

type OverallGranularity = 'week' | 'month' | 'year';

interface TooltipEntry {
  dataKey?: string | number;
  name?: string;
  value?: number | string;
  color?: string;
  payload?: OverallPeriodPoint;
}

const DOMAIN_META: Record<string, { label: string; color: string; icon: typeof GraduationCap }> = {
  study: { label: 'Study', color: '#6ea8ff', icon: GraduationCap },
  reading: { label: 'Reading', color: '#ff6a2b', icon: BookOpen },
  fitness: { label: 'Fitness', color: '#3ecf8e', icon: Dumbbell },
  speaking: { label: 'Speaking', color: '#c084fc', icon: Mic },
  language: { label: 'Language', color: '#22d3ee', icon: Languages },
};

function ChartTooltip({
  active,
  payload,
  formatter,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  formatter?: (name: string, value: number, row: OverallPeriodPoint) => string;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  return (
    <div className="analytics-tooltip">
      <div className="analytics-tooltip-title">{row?.tooltipLabel ?? row?.label}</div>
      <div className="analytics-tooltip-rows">
        {payload.map((entry) => (
          <div key={String(entry.dataKey ?? entry.name)} className="analytics-tooltip-row">
            <span className="analytics-dot" style={{ background: entry.color }} />
            <span className="analytics-tooltip-name">{entry.name}</span>
            <span className="analytics-tooltip-val">
              {formatter && row ? formatter(String(entry.name ?? ''), Number(entry.value ?? 0), row) : entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AnalyticsScreen() {
  const { challengeStartDate, openStudyAnalytics, showToast } = useForgeStore();
  const [allDays, setAllDays] = useState<DayData[]>([]);
  const [events, setEvents] = useState<RawAnalyticsEvent[]>([]);
  const [studySessions, setStudySessions] = useState<StudySession[]>([]);
  const [studyCategories, setStudyCategories] = useState<StudyCategory[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [workoutSessions, setWorkoutSessions] = useState<WorkoutSession[]>([]);
  const [workoutCycles, setWorkoutCycles] = useState<WorkoutCycle[]>([]);
  const [cycleFilter, setCycleFilter] = useState<string>('all');
  const [workoutDateFilter, setWorkoutDateFilter] = useState<string>('');
  const [granularity, setGranularity] = useState<OverallGranularity>('week');
  const [isLoading, setIsLoading] = useState(true);

  const todayKey = localDateKey();

  useEffect(() => {
    let active = true;
    (async () => {
      setIsLoading(true);
      try {
        const [days, allEvents, sessions, cats, projs, wSessions, wCycles] = await Promise.all([
          api.getAllDays(),
          api.getEvents(),
          studyDomain.getSessions(),
          studyDomain.getCategories(),
          api.getProjects(),
          workoutsApi.list(),
          workoutsApi.listCycles(),
        ]);
        if (!active) return;
        setAllDays(days);
        setEvents(allEvents);
        setStudySessions(sessions);
        setStudyCategories(cats);
        setProjects(projs);
        setWorkoutSessions(wSessions);
        setWorkoutCycles(wCycles);
      } catch {
        if (active) showToast('Could not load analytics data. Is the server running?', 'error');
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => { active = false; };
  }, [showToast]);

  const activeEvents = useMemo(() => events.filter(e => !isArchivedEvent(e)), [events]);

  const totalDays = allDays.length;
  const completedDays = allDays.filter(d => d.completed).length;
  const completionRate = totalDays > 0 ? Math.round((completedDays / totalDays) * 100) : 0;

  const streak = challengeStartDate
    ? challengeEngine.getStreak(challengeStartDate, allDays)
    : { current: 0, longest: 0 };

  const studyEvents = useMemo(
    () => activeEvents.filter(e =>
      e.domain === 'study' &&
      e.eventType === 'study_session' &&
      eventDateKey(e.timestamp) <= todayKey,
    ),
    [activeEvents, todayKey],
  );

  const totalStudySeconds = useMemo(
    () => studyEvents.reduce((sum, e) => sum + sessionSeconds(parseEventData(e.data)), 0),
    [studyEvents],
  );

  const resolvedStudy = useMemo(
    () => resolveStudySessions(studySessions, studyCategories, projects),
    [studySessions, studyCategories, projects],
  );

  const studyCategoryPreview = useMemo(() => {
    const totals = new Map<string, number>();
    for (const s of resolvedStudy) {
      totals.set(s.resolvedCategoryName, (totals.get(s.resolvedCategoryName) ?? 0) + s.durationSec);
    }
    const sorted = [...totals.entries()].sort((a, b) => b[1] - a[1]);
    const colors = buildTopicColorMap(sorted.map(([k]) => k));
    const total = sorted.reduce((acc, [, v]) => acc + v, 0);
    return {
      distinctCategories: sorted.length,
      totalSec: total,
      slices: sorted.map(([name, sec]) => ({
        name,
        sec,
        pct: total > 0 ? (sec / total) * 100 : 0,
        color: colors.get(name) ?? '#646e84',
      })),
    };
  }, [resolvedStudy]);

  const readingEvents = activeEvents.filter(e => e.domain === 'reading' && e.eventType === 'reading_session');
  const booksFinished = useMemo(() => new Set(
    activeEvents
      .filter(e => e.domain === 'reading' && e.eventType === 'book_finished')
      .map(e => parseEventData(e.data).bookId ?? e.id),
  ).size, [activeEvents]);

  const series = useMemo(
    () => buildOverallSeries(allDays, activeEvents, granularity, todayKey, challengeStartDate),
    [allDays, activeEvents, granularity, todayKey, challengeStartDate],
  );

  const allKnownWorkouts = useMemo(
    () => [...workoutCycles.flatMap(c => c.workouts), ...PLAN],
    [workoutCycles],
  );

  const cycleOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of workoutCycles) map.set(c.id, c.title);
    for (const s of workoutSessions) {
      if (s.cycleId && s.cycleTitle && !map.has(s.cycleId)) map.set(s.cycleId, s.cycleTitle);
    }
    return [...map.entries()].map(([id, title]) => ({ id, title }));
  }, [workoutCycles, workoutSessions]);

  const filteredWorkouts = useMemo(() => {
    return workoutSessions
      .filter(s => s.completedAt || s.kind !== 'plan')
      .filter(s => {
        if (cycleFilter !== 'all') {
          if (s.kind !== 'plan') return false;
          if ((s.cycleId ?? 'shoulder-block') !== cycleFilter) return false;
        }
        if (workoutDateFilter && s.date !== workoutDateFilter) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [workoutSessions, cycleFilter, workoutDateFilter]);

  const domainSummaries = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const ev of activeEvents) {
      if (eventDateKey(ev.timestamp) > todayKey) continue;
      if (ev.domain === 'fitness' && ev.eventType === 'workout_logged') {
        const d = parseEventData(ev.data);
        const parts = Array.isArray(d.muscles) ? d.muscles.map(String) : String(d.workoutType ?? '').split(' + ');
        if (d.workoutType === 'Rest' || (parts.length === 1 && parts[0] === 'Rest')) continue;
      }
      const key = ev.domain === 'spanish' ? 'language' : ev.domain;
      counts[key] = (counts[key] || 0) + 1;
    }
    // Always surface Study first so its drill-down stands out cleanly.
    const keys = Object.keys(counts).sort((a, b) => {
      if (a === 'study') return -1;
      if (b === 'study') return 1;
      return (counts[b] ?? 0) - (counts[a] ?? 0);
    });
    return keys.map(domain => ({
      domain,
      count: counts[domain],
      meta: DOMAIN_META[domain] ?? { label: domain, color: '#98a2b8', icon: BarChart3 },
    }));
  }, [activeEvents, todayKey]);

  if (isLoading) {
    return (
      <div className="container screen-fade">
        <p>Loading analytics…</p>
      </div>
    );
  }

  return (
    <div className="container screen-fade">
      <BackButton />

      <div
        className="page-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}
      >
        <div>
          <div className="eyebrow">Insights</div>
          <h1 style={{ marginBottom: 4 }}>Analytics</h1>
          <p style={{ margin: 0 }}>
            Weekwise, monthwise, and yearwise progress across your challenge. Click Study below for deep topic analytics.
          </p>
        </div>

        <div className="chips" role="tablist" aria-label="Timeframe">
          {([
            { id: 'week', label: 'Weekwise' },
            { id: 'month', label: 'Monthwise' },
            { id: 'year', label: 'Yearwise' },
          ] as const).map(opt => (
            <button
              key={opt.id}
              role="tab"
              aria-selected={granularity === opt.id}
              className={`chip ${granularity === opt.id ? 'on' : ''}`}
              onClick={() => setGranularity(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Summary */}
      <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginBottom: 'var(--space-lg)' }}>
        <div className="card stat-tile" style={{ borderColor: 'var(--accent-ring)' }}>
          <div className="stat-label">Completion rate</div>
          <div className="stat-value" style={{ color: 'var(--accent)' }}>{completionRate}%</div>
          <div className="stat-sub">{completedDays} of {totalDays} days complete</div>
        </div>

        <div className="card stat-tile">
          <div className="stat-label">Current streak</div>
          <div className="stat-value">{streak.current} <small style={{ fontSize: 14, color: 'var(--text-faint)' }}>days</small></div>
          <div className="stat-sub">Best {streak.longest}d · −1 per missed day</div>
        </div>

        <div className="card stat-tile">
          <div className="stat-label">Total study time</div>
          <div className="stat-value" style={{ color: 'var(--cool)' }}>{formatDuration(totalStudySeconds)}</div>
          <div className="stat-sub">{studyEvents.length} sessions · {studyCategoryPreview.distinctCategories} categories</div>
        </div>

        <div className="card stat-tile">
          <div className="stat-label">Books finished</div>
          <div className="stat-value" style={{ color: 'var(--success)' }}>{booksFinished}</div>
          <div className="stat-sub">{readingEvents.length} reading sessions logged</div>
        </div>
      </div>

      {/* Time-series Charts Grid */}
      <div className="analytics-chart-grid">
        <div className="card chart-card">
          <div className="chart-head">
            <div>
              <h3>Consistency &amp; Completion</h3>
              <p className="chart-sub">
                {granularity === 'week' ? 'Weekly' : granularity === 'month' ? 'Monthly' : 'Yearly'} completion rate (%) and completed days
              </p>
            </div>
          </div>
          <div className="chart-wrap">
            {series.length === 0 ? (
              <div className="chart-empty">No daily records yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={series} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="forgeAccentGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ff6a2b" stopOpacity={0.42} />
                      <stop offset="95%" stopColor="#ff6a2b" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis dataKey="label" minTickGap={24} interval="preserveStartEnd" tick={{ fill: '#98a2b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis width={48} domain={[0, 100]} unit="%" tick={{ fill: '#98a2b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ stroke: 'rgba(255,255,255,0.12)' }}
                    content={
                      <ChartTooltip
                        formatter={(_name, val, row) => `${val}% (${row.daysCompleted}/${row.daysTotal} days)`}
                      />
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="completionRate"
                    name="Completion Rate"
                    stroke="#ff6a2b"
                    strokeWidth={2.5}
                    fill="url(#forgeAccentGrad)"
                    activeDot={{ r: 5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="card chart-card">
          <div className="chart-head">
            <div>
              <h3>Study Hours Over Time</h3>
              <p className="chart-sub">
                Hours logged per {granularity} ({series.reduce((s, p) => s + p.studySessions, 0)} sessions)
              </p>
            </div>
            <button
              className="btn btn-ice"
              style={{ padding: '6px 12px', fontSize: '12px' }}
              onClick={() => openStudyAnalytics('analytics')}
            >
              <Sparkles size={14} /> Study dashboard
            </button>
          </div>
          <div className="chart-wrap">
            {series.length === 0 ? (
              <div className="chart-empty">No study sessions yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={series} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis dataKey="label" minTickGap={24} interval="preserveStartEnd" tick={{ fill: '#98a2b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis width={48} unit="h" tick={{ fill: '#98a2b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
                    content={
                      <ChartTooltip
                        formatter={(_name, _val, row) => `${formatDuration(row.studyMinutes * 60)} (${row.studySessions} sessions)`}
                      />
                    }
                  />
                  <Bar dataKey="studyHours" name="Study Time" fill="#6ea8ff" radius={[6, 6, 0, 0]} maxBarSize={44} />
                  {series.length > 42 && (
                    <Brush dataKey="label" height={20} stroke="#6ea8ff" fill="#10131a" travellerWidth={8} />
                  )}
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Domain Activity Stacked Chart */}
      <div className="card chart-card" style={{ marginBottom: 'var(--space-lg)' }}>
        <div className="chart-head">
          <div>
            <h3>Domain Activity Breakdown</h3>
            <p className="chart-sub">
              Logged events across Study, Reading, Fitness, Speaking, and Language ({granularity === 'week' ? 'weekwise' : granularity === 'month' ? 'monthwise' : 'yearwise'})
            </p>
          </div>
        </div>
        <div className="chart-wrap">
          {series.length === 0 ? (
            <div className="chart-empty">No domain events logged yet.</div>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={series} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="label" minTickGap={24} interval="preserveStartEnd" tick={{ fill: '#98a2b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis width={44} allowDecimals={false} tick={{ fill: '#98a2b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }} content={<ChartTooltip />} />
                <Bar dataKey="studySessions" name="Study" stackId="dom" fill={DOMAIN_META.study.color} maxBarSize={44} />
                <Bar dataKey="readingSessions" name="Reading" stackId="dom" fill={DOMAIN_META.reading.color} maxBarSize={44} />
                <Bar dataKey="workouts" name="Fitness" stackId="dom" fill={DOMAIN_META.fitness.color} maxBarSize={44} />
                <Bar dataKey="speakingTopics" name="Speaking" stackId="dom" fill={DOMAIN_META.speaking.color} maxBarSize={44} />
                <Bar dataKey="languagePractices" name="Language" stackId="dom" fill={DOMAIN_META.language.color} radius={[6, 6, 0, 0]} maxBarSize={44} />
                {series.length > 42 && (
                  <Brush dataKey="label" height={20} stroke="#6ea8ff" fill="#10131a" travellerWidth={8} />
                )}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Activity by Domain */}
      <div className="section-title" style={{ marginTop: 0 }}>Activity by domain</div>
      <div className="domain-activity-list">
        {domainSummaries.map(({ domain, count, meta }) => {
          const Icon = meta.icon;
          const isStudy = domain === 'study';

          if (isStudy) {
            return (
              <button
                key={domain}
                className="card card-interactive domain-row domain-row-study"
                onClick={() => openStudyAnalytics('analytics')}
              >
                <div className="domain-row-top">
                  <div className="domain-row-left">
                    <span className="domain-icon" style={{ background: 'var(--cool-soft)', color: 'var(--cool)' }}>
                      <Icon size={20} />
                    </span>
                    <div>
                      <div className="domain-row-title">
                        <span>Study</span>
                        <span className="badge badge-cool">Interactive Dashboard</span>
                      </div>
                      <div className="domain-row-sub">
                        {formatDuration(studyCategoryPreview.totalSec)} across {studyCategoryPreview.distinctCategories} categories · Weekly, monthly &amp; yearly graphs
                      </div>
                    </div>
                  </div>

                  <div className="domain-row-right">
                    <div className="domain-count" style={{ color: 'var(--cool)' }}>{count}</div>
                    <span className="domain-cta">
                      Open dashboard <ArrowUpRight size={16} />
                    </span>
                  </div>
                </div>

                {studyCategoryPreview.slices.length > 0 && (
                  <div className="topic-strip-wrap">
                    <div className="topic-strip" aria-hidden>
                      {studyCategoryPreview.slices.map(sl => (
                        <span
                          key={sl.name}
                          style={{ flexGrow: Math.max(sl.sec, 1), minWidth: '4px', background: sl.color }}
                          title={`${sl.name}: ${formatDuration(sl.sec)}`}
                        />
                      ))}
                    </div>
                    <div className="topic-pills-inline">
                      {studyCategoryPreview.slices.map(sl => (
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

          return (
            <div key={domain} className="card domain-row">
              <div className="domain-row-top">
                <div className="domain-row-left">
                  <span className="domain-icon" style={{ background: 'var(--surface-hover)', color: meta.color }}>
                    <Icon size={20} />
                  </span>
                  <div>
                    <div className="domain-row-title">
                      <span>{meta.label}</span>
                    </div>
                    <div className="domain-row-sub">
                      {domain === 'reading' && `${booksFinished} books finished · ${readingEvents.length} reading sessions`}
                      {domain === 'fitness' && `${count} workout logs recorded`}
                      {domain === 'speaking' && `${count} speaking topics practiced`}
                      {domain === 'language' && `${count} language milestones & practices`}
                      {!['reading', 'fitness', 'speaking', 'language'].includes(domain) && `${count} logged events`}
                    </div>
                  </div>
                </div>
                <div className="domain-row-right">
                  <div className="domain-count">{count}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Training History & Cycles */}
      <div className="section-title">Training history &amp; cycles</div>
      <div className="card" style={{ display: 'grid', gap: 'var(--space-sm)' }}>
        <div className="toolbar" style={{ marginBottom: 4 }}>
          <div className="chips">
            <button
              type="button"
              className={`chip ${cycleFilter === 'all' ? 'on' : ''}`}
              onClick={() => setCycleFilter('all')}
            >
              All cycles
            </button>
            {cycleOptions.map(c => (
              <button
                key={c.id}
                type="button"
                className={`chip ${cycleFilter === c.id ? 'on' : ''}`}
                onClick={() => setCycleFilter(c.id)}
              >
                {c.title}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
            <input
              type="date"
              aria-label="Filter workouts by date"
              value={workoutDateFilter}
              onChange={e => setWorkoutDateFilter(e.target.value)}
              style={{ padding: '6px 10px', fontSize: 13 }}
            />
            {workoutDateFilter && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setWorkoutDateFilter('')}>
                Clear
              </button>
            )}
          </div>
        </div>

        {filteredWorkouts.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14 }}>No workouts match this cycle or date.</p>
        ) : (
          <div className="session-list">
            {filteredWorkouts.slice(0, 30).map(s => {
              const w = s.kind === 'plan' ? findWorkout(s.workout, allKnownWorkouts) : undefined;
              const title = s.kind === 'rest'
                ? 'Rest day'
                : s.kind === 'sport'
                  ? (s.sport ?? 'Sport')
                  : (w?.name ?? s.workout ?? 'Workout');
              const doneExercises = Object.entries(s.sets)
                .map(([exId, list]) => {
                  const doneSets = list.filter(x => x.done);
                  if (doneSets.length === 0) return null;
                  const ex = findExercise(exId, allKnownWorkouts);
                  const unit = ex?.unit ?? 'reps';
                  const best = doneSets.reduce((a, b) => {
                    const kgDiff = (b.kg ?? 0) - (a.kg ?? 0);
                    if (kgDiff !== 0) return kgDiff > 0 ? b : a;
                    return (b.reps ?? 0) > (a.reps ?? 0) ? b : a;
                  }, doneSets[0]);
                  const repPart = best.reps != null
                    ? (unit === 'reps' ? `${best.reps}` : `${best.reps}${unit}`)
                    : '';
                  const summary = best.kg != null
                    ? (repPart ? `${best.kg}kg×${repPart}` : `${best.kg}kg`)
                    : (repPart ? (unit === 'reps' ? `${repPart} reps` : repPart) : `${doneSets.length} sets`);
                  return `${ex?.name ?? exId} (${doneSets.length}s · ${summary})`;
                })
                .filter((x): x is string => !!x);

              return (
                <div key={s.id} className="card session-row" style={{ background: 'var(--bg-elevated)' }}>
                  <div className="session-top">
                    <span className="wdot" style={{ '--c': w?.color ?? (s.kind === 'sport' ? 'var(--cool)' : 'var(--text-faint)') } as React.CSSProperties} />
                    <strong>{title}</strong>
                    {s.kind === 'plan' && (
                      <span className="badge badge-cool">{s.cycleTitle ?? 'Shoulder Block'}</span>
                    )}
                    {s.easy && <span className="badge">Easy</span>}
                    <span style={{ marginLeft: 'auto', fontSize: 12.5, color: 'var(--text-faint)' }}>{s.date}</span>
                  </div>
                  {doneExercises.length > 0 && (
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                      {doneExercises.join(' · ')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
