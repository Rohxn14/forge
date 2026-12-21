import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  Brush,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft, Calendar, ChevronRight, Filter, Flame, RotateCcw } from 'lucide-react';
import { BackButton } from '../ui/BackButton';
import { useForgeStore } from '../../store/useForgeStore';
import { api } from '../../api/client';
import { localDateKey } from '../../engine/challenge';
import { formatDuration, studyDomain } from '../../domains/study';
import type { StudyCategory, StudySession } from '../../domains/study';
import { mondayOf } from '../../domains/reviews';
import {
  buildTopicColorMap,
  computeStudyDashboard,
  formatMinutesCompact,
  getRangeStartDate,
  groupKeyOf,
  resolveStudySessions,
} from '../../domains/analytics';
import type { ChartSeriesRow, RangePreset, TimeGranularity, TopicStat } from '../../domains/analytics';

interface TopicTooltipEntry {
  dataKey?: string | number;
  name?: string;
  value?: number | string;
  color?: string;
  payload?: ChartSeriesRow;
}

const GRANULARITIES: { id: TimeGranularity; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
];

const RANGE_PRESETS: { id: RangePreset; label: string; suggestedGranularity: TimeGranularity }[] = [
  { id: 'today', label: 'Today', suggestedGranularity: 'day' },
  { id: '7d', label: '7D', suggestedGranularity: 'day' },
  { id: '30d', label: '30D', suggestedGranularity: 'day' },
  { id: '90d', label: '90D', suggestedGranularity: 'week' },
  { id: 'month', label: 'This Month', suggestedGranularity: 'day' },
  { id: 'year', label: 'This Year', suggestedGranularity: 'month' },
  { id: 'all', label: 'All Time', suggestedGranularity: 'week' },
];

function TopicStackedTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TopicTooltipEntry[];
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  const nonZero = payload
    .filter(p => Number(p.value ?? 0) > 0)
    .sort((a, b) => Number(b.value) - Number(a.value));

  const totalSec = Math.round(Number(row?.totalMinutes ?? 0) * 60);

  return (
    <div className="analytics-tooltip">
      <div className="analytics-tooltip-title">
        <span>{String(row?.tooltipLabel ?? row?.day ?? row?.label ?? '')}</span>
        {totalSec > 0 && <span className="analytics-tooltip-total">{formatDuration(totalSec)}</span>}
      </div>
      {Number(row?.sessions ?? 0) === 0 ? (
        <div className="analytics-tooltip-empty">No study logged</div>
      ) : nonZero.length === 0 ? (
        <div className="analytics-tooltip-empty">Less than 1 minute logged</div>
      ) : (
        <div className="analytics-tooltip-rows">
          {nonZero.map(entry => {
            const valSec = Math.round(Number(entry.value) * 60);
            return (
              <div key={String(entry.dataKey ?? entry.name)} className="analytics-tooltip-row">
                <span className="analytics-dot" style={{ background: entry.color }} />
                <span className="analytics-tooltip-name">{entry.name}</span>
                <span className="analytics-tooltip-val">{formatDuration(valSec)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function StudyAnalyticsScreen() {
  const {
    studyAnalyticsCategoryId,
    showToast,
  } = useForgeStore();

  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [categories, setCategories] = useState<StudyCategory[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string; status: string }[]>([]);
  const [loading, setLoading] = useState(true);

  const [granularity, setGranularity] = useState<TimeGranularity>('week');
  const [rangePreset, setRangePreset] = useState<RangePreset>('all');
  const [shareRange, setShareRange] = useState<'all' | 'week' | 'month'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>(studyAnalyticsCategoryId ?? 'all');
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);

  const todayKey = localDateKey();

  useEffect(() => {
    setSelectedCategory(studyAnalyticsCategoryId ?? 'all');
    setSelectedTopic(null);
  }, [studyAnalyticsCategoryId]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const [sess, cats, projs] = await Promise.all([
          studyDomain.getSessions(),
          studyDomain.getCategories(),
          api.getProjects(),
        ]);
        if (!active) return;
        setSessions(sess);
        setCategories(cats);
        setProjects(projs);
      } catch {
        if (active) showToast('Could not load study analytics. Is the server running?', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [showToast]);

  const resolvedSessions = useMemo(
    () => resolveStudySessions(sessions, categories, projects),
    [sessions, categories, projects],
  );

  const earliestKey = useMemo(() => {
    if (resolvedSessions.length === 0) return todayKey;
    return resolvedSessions.map(s => s.dateKey).sort()[0] ?? todayKey;
  }, [resolvedSessions, todayKey]);

  const fromDate = useMemo(
    () => getRangeStartDate(rangePreset, todayKey, earliestKey),
    [rangePreset, todayKey, earliestKey],
  );

  const { categoryOptions, categoryIdByName, categoryNameById } = useMemo(() => {
    const idToLabel = new Map<string, string>();
    const idToCleanName = new Map<string, string>();
    const nameToId = new Map<string, string>();

    for (const c of categories) {
      idToLabel.set(c.id, c.name);
      idToCleanName.set(c.id, c.name);
      nameToId.set(c.name, c.id);
    }
    for (const p of projects) {
      const pid = `project:${p.id}`;
      if (selectedCategory === pid || resolvedSessions.some(s => s.categoryId === pid)) {
        idToLabel.set(pid, `${p.name} (Project)`);
        idToCleanName.set(pid, p.name);
        nameToId.set(p.name, pid);
      }
    }
    for (const s of resolvedSessions) {
      const id = s.categoryId ?? `name:${s.resolvedCategoryName}`;
      if (!idToLabel.has(id)) idToLabel.set(id, s.resolvedCategoryName);
      if (!idToCleanName.has(id)) idToCleanName.set(id, s.resolvedCategoryName);
      if (!nameToId.has(s.resolvedCategoryName)) nameToId.set(s.resolvedCategoryName, id);
    }

    return {
      categoryOptions: [...idToLabel.entries()].map(([id, name]) => ({ id, name })),
      categoryIdByName: nameToId,
      categoryNameById: idToCleanName,
    };
  }, [categories, projects, resolvedSessions, selectedCategory]);

  const insideCategory = selectedCategory !== 'all';
  const activeColorBy = insideCategory ? 'topic' : 'category';
  const selectedCategoryName = insideCategory ? (categoryNameById.get(selectedCategory) ?? 'Category') : null;

  const dateAndCatFiltered = useMemo(() => {
    return resolvedSessions.filter(s => {
      if (s.dateKey < fromDate || s.dateKey > todayKey) return false;
      if (selectedCategory !== 'all') {
        const sid = s.categoryId ?? `name:${s.resolvedCategoryName}`;
        if (sid !== selectedCategory) return false;
      }
      return true;
    });
  }, [resolvedSessions, fromDate, todayKey, selectedCategory]);

  const fullyFiltered = useMemo(() => {
    if (!insideCategory || !selectedTopic) return dateAndCatFiltered;
    return dateAndCatFiltered.filter(s => groupKeyOf(s, 'topic') === selectedTopic);
  }, [dateAndCatFiltered, insideCategory, selectedTopic]);

  const baseStats = useMemo(
    () => computeStudyDashboard(resolvedSessions, dateAndCatFiltered, {
      granularity,
      fromDate,
      toDate: todayKey,
      todayKey,
      colorBy: activeColorBy,
    }),
    [resolvedSessions, dateAndCatFiltered, granularity, fromDate, todayKey, activeColorBy],
  );

  const activeStats = useMemo(() => {
    if (!insideCategory || !selectedTopic) return baseStats;
    return computeStudyDashboard(resolvedSessions, fullyFiltered, {
      granularity,
      fromDate,
      toDate: todayKey,
      todayKey,
      colorBy: 'topic',
      colorMapOverride: baseStats.colorMap,
    });
  }, [baseStats, resolvedSessions, fullyFiltered, granularity, fromDate, todayKey, insideCategory, selectedTopic]);

  const handleRangeChange = (preset: RangePreset) => {
    setRangePreset(preset);
    const meta = RANGE_PRESETS.find(p => p.id === preset);
    if (meta) setGranularity(meta.suggestedGranularity);
  };

  const handleLeaderboardOrChartClick = (key: string) => {
    if (key === 'Other') return;
    if (!insideCategory) {
      const catId = categoryIdByName.get(key);
      if (catId) {
        setSelectedCategory(catId);
        setSelectedTopic(null);
      }
      return;
    }
    setSelectedTopic(cur => (cur === key ? null : key));
  };

  const resetToAllCategories = () => {
    setSelectedCategory('all');
    setSelectedTopic(null);
  };

  const resetAllFilters = () => {
    setRangePreset('all');
    setShareRange('all');
    setGranularity('week');
    setSelectedCategory('all');
    setSelectedTopic(null);
  };

  const hasActiveFilters = rangePreset !== 'all' || shareRange !== 'all' || insideCategory || selectedTopic !== null;
  const showBrush = activeStats.timeSeries.length > 42;

  const shareData = useMemo(() => {
    const start = shareRange === 'week'
      ? mondayOf(todayKey)
      : shareRange === 'month'
        ? `${todayKey.slice(0, 7)}-01`
        : '';

    const matching = resolvedSessions.filter(s => {
      if (start && (s.dateKey < start || s.dateKey > todayKey)) return false;
      if (selectedCategory !== 'all') {
        const sid = s.categoryId ?? `name:${s.resolvedCategoryName}`;
        if (sid !== selectedCategory) return false;
      }
      if (insideCategory && selectedTopic && groupKeyOf(s, 'topic') !== selectedTopic) {
        return false;
      }
      return true;
    });

    const totals = new Map<string, number>();
    let totalSec = 0;
    for (const s of matching) {
      const k = groupKeyOf(s, activeColorBy);
      totals.set(k, (totals.get(k) ?? 0) + s.durationSec);
      totalSec += s.durationSec;
    }

    const sorted = [...totals.entries()].sort((a, b) => b[1] - a[1]);
    const fallbackColors = buildTopicColorMap(sorted.map(([k]) => k));
    const items: TopicStat[] = sorted.map(([key, sec]) => ({
      key,
      color: baseStats.colorMap.get(key) ?? fallbackColors.get(key) ?? '#646e84',
      totalSec: sec,
      hours: Number((sec / 3600).toFixed(2)),
      sessions: 0,
      avgSec: 0,
      sharePct: totalSec > 0 ? Math.round((sec / totalSec) * 100) : 0,
      lastDateKey: todayKey,
      categories: [],
      subTopics: [],
    }));

    return { items, totalSec };
  }, [resolvedSessions, shareRange, todayKey, selectedCategory, insideCategory, selectedTopic, activeColorBy, baseStats.colorMap]);

  if (loading) {
    return (
      <div className="container screen-fade">
        <p>Loading study analytics…</p>
      </div>
    );
  }

  return (
    <div className="container screen-fade">
      {/* Top Back + Reset */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 'var(--space-sm)', flexWrap: 'wrap' }}>
        <BackButton style={{ marginBottom: 0 }} />

        {hasActiveFilters && (
          <button className="btn btn-ghost" onClick={resetAllFilters} style={{ padding: '6px 10px', fontSize: 13 }}>
            <RotateCcw size={14} /> Reset filters
          </button>
        )}
      </div>

      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">{insideCategory ? 'Category breakdown' : 'Study intelligence'}</div>
          <h1 style={{ marginBottom: 4 }}>
            {insideCategory ? `${selectedCategoryName} Analytics` : 'Study Analytics'}
          </h1>
          <p style={{ margin: 0 }}>
            {insideCategory
              ? `Differentiated by topics inside ${selectedCategoryName}. Click a topic to focus or return to all categories.`
              : 'Colored by study category. Click any category on the leaderboard to inspect its topics.'}
          </p>
        </div>

        {insideCategory && (
          <button className="btn btn-ice" onClick={resetToAllCategories}>
            <ArrowLeft size={15} /> All categories
          </button>
        )}
      </div>

      {/* Interactive Filter Toolbar */}
      <div className="card study-filter-bar">
        <div className="study-filter-group">
          <span className="study-filter-label"><Calendar size={13} /> Range</span>
          <div className="chips">
            {RANGE_PRESETS.map(p => (
              <button
                key={p.id}
                className={`chip ${rangePreset === p.id ? 'on' : ''}`}
                onClick={() => handleRangeChange(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="study-filter-group" style={{ marginLeft: 'auto' }}>
          <span className="study-filter-label"><Filter size={13} /> Category</span>
          <select
            value={selectedCategory}
            onChange={e => { setSelectedCategory(e.target.value); setSelectedTopic(null); }}
            style={{ padding: '6px 12px', fontSize: 13 }}
            aria-label="Filter by category"
          >
            <option value="all">All categories</option>
            {categoryOptions.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
      </div>

      {insideCategory && selectedTopic && (
        <div className="banner-hint" style={{ justifyContent: 'space-between' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              className="analytics-dot"
              style={{
                width: 10,
                height: 10,
                background: baseStats.colorMap.get(selectedTopic) ?? '#ff6a2b',
              }}
            />
            Focused on topic: <strong>{selectedTopic}</strong>
          </span>
          <button className="btn btn-ghost" style={{ padding: '4px 10px' }} onClick={() => setSelectedTopic(null)}>
            Show all topics
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginBottom: 'var(--space-lg)' }}>
        <div className="card stat-tile" style={{ borderColor: 'var(--cool-soft)' }}>
          <div className="stat-label">Total study time</div>
          <div className="stat-value" style={{ color: 'var(--cool)' }}>
            {activeStats.totalSec > 0 ? formatDuration(activeStats.totalSec) : '0m'}
          </div>
          <div className="stat-sub">
            {activeStats.activeDays > 0
              ? `~${formatDuration(Math.round(activeStats.totalSec / activeStats.activeDays))} / active day`
              : 'No active days in range'}
          </div>
        </div>

        <div className="card stat-tile">
          <div className="stat-label">Sessions</div>
          <div className="stat-value">{activeStats.sessionCount}</div>
          <div className="stat-sub">
            {activeStats.sessionCount > 0 ? `Avg ${formatDuration(activeStats.avgSessionSec)} / session` : 'No sessions'}
          </div>
        </div>

        <div className="card stat-tile">
          <div className="stat-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Flame size={13} color="var(--accent)" /> All-time streak
          </div>
          <div className="stat-value">{activeStats.currentStudyStreak} <small style={{ fontSize: 13, color: 'var(--text-faint)' }}>days</small></div>
          <div className="stat-sub">Longest {activeStats.longestStudyStreak}d · {activeStats.activeDays} active days</div>
        </div>

        <div className="card stat-tile" style={{ minWidth: 0 }}>
          <div className="stat-label">{insideCategory ? 'Top topic' : 'Top category'}</div>
          <div className="stat-value" style={{ fontSize: 20, lineHeight: 1.25, marginTop: 6, minWidth: 0 }}>
            {activeStats.topTopic ? (
              <span
                style={{ display: 'inline-flex', alignItems: 'center', gap: 8, maxWidth: '100%' }}
                title={activeStats.topTopic.key}
              >
                <span className="analytics-dot" style={{ width: 10, height: 10, background: activeStats.topTopic.color }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {activeStats.topTopic.key}
                </span>
              </span>
            ) : '—'}
          </div>
          <div className="stat-sub">
            {activeStats.topTopic
              ? `${formatDuration(activeStats.topTopic.totalSec)} (${activeStats.topTopic.sharePct}%)`
              : 'Log a session to see'}
          </div>
        </div>

        <div className="card stat-tile">
          <div className="stat-label">{insideCategory ? 'Topics' : 'Categories'}</div>
          <div className="stat-value">
            {insideCategory ? activeStats.distinctTopics : activeStats.distinctCategories}
          </div>
          <div className="stat-sub">
            {insideCategory
              ? `studied in ${selectedCategoryName}`
              : `${activeStats.distinctTopics} topics covered`}
          </div>
        </div>
      </div>

      {/* Unified Study Time Chart with Day / Week / Month / Year filters */}
      <div className="card chart-card" style={{ marginBottom: 'var(--space-lg)' }}>
        <div className="chart-head">
          <div>
            <h3>Study Time</h3>
            <p className="chart-sub">
              {insideCategory
                ? `Time spent in ${selectedCategoryName}, colored by topic`
                : 'Time spent across categories. Click a category below to inspect its topics.'}
            </p>
          </div>

          <div className="chips" role="tablist" aria-label="Study time grouping">
            {GRANULARITIES.map(g => (
              <button
                key={g.id}
                role="tab"
                aria-selected={granularity === g.id}
                className={`chip ${granularity === g.id ? 'on' : ''}`}
                onClick={() => setGranularity(g.id)}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        <div className="chart-wrap">
          {activeStats.timeSeries.length === 0 || activeStats.sessionCount === 0 ? (
            <div className="chart-empty">No study sessions match the selected filters.</div>
          ) : (
            <ResponsiveContainer width="100%" height={showBrush ? 350 : 320}>
              <BarChart data={activeStats.timeSeries} margin={{ top: 12, right: 12, left: 6, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
                  minTickGap={24}
                  interval="preserveStartEnd"
                  tick={{ fill: '#98a2b8', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  width={60}
                  tickFormatter={(v) => formatMinutesCompact(Number(v))}
                  tick={{ fill: '#98a2b8', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
                  content={<TopicStackedTooltip />}
                />
                {activeStats.chartKeys.map((key, idx) => (
                  <Bar
                    key={key}
                    dataKey={key}
                    name={key}
                    stackId="study"
                    fill={activeStats.colorMap.get(key) ?? '#646e84'}
                    radius={idx === activeStats.chartKeys.length - 1 ? [5, 5, 0, 0] : [0, 0, 0, 0]}
                    maxBarSize={48}
                  />
                ))}
                {showBrush && (
                  <Brush
                    dataKey="label"
                    height={22}
                    stroke="#6ea8ff"
                    fill="#10131a"
                    travellerWidth={8}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Interactive Legend */}
        {baseStats.topicStats.length > 0 && (
          <div className="topic-legend">
            {baseStats.topicStats.map(t => {
              const isSelected = insideCategory && selectedTopic === t.key;
              const dimmed = insideCategory && selectedTopic !== null && !isSelected;
              return (
                <button
                  key={t.key}
                  className={`topic-legend-pill ${isSelected ? 'on' : ''}`}
                  style={{ opacity: dimmed ? 0.42 : 1 }}
                  onClick={() => handleLeaderboardOrChartClick(t.key)}
                  title={insideCategory ? `Filter by ${t.key}` : `Inspect topics in ${t.key}`}
                >
                  <span className="analytics-dot" style={{ background: t.color }} />
                  <span>{t.key}</span>
                  <span className="topic-legend-time">{formatDuration(t.totalSec)}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Share Donut + Leaderboard */}
      <div className="analytics-chart-grid" style={{ marginBottom: 'var(--space-lg)' }}>
        <div className="card chart-card">
          <div className="chart-head">
            <div>
              <h3>{insideCategory ? 'Topic Share' : 'Category Share'}</h3>
              <p className="chart-sub">
                {insideCategory
                  ? `Share of topics in ${selectedCategoryName}`
                  : 'Proportion of study time by category'}
              </p>
            </div>
            <div className="chips" role="tablist" aria-label="Share period">
              {([
                { id: 'all', label: 'All Time' },
                { id: 'week', label: 'Week' },
                { id: 'month', label: 'Month' },
              ] as const).map(opt => (
                <button
                  key={opt.id}
                  role="tab"
                  aria-selected={shareRange === opt.id}
                  className={`chip ${shareRange === opt.id ? 'on' : ''}`}
                  onClick={() => setShareRange(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="chart-wrap" style={{ position: 'relative' }}>
            {shareData.items.length === 0 ? (
              <div className="chart-empty">
                {shareRange === 'week'
                  ? 'No study time this week'
                  : shareRange === 'month'
                    ? 'No study time this month'
                    : 'No study time recorded'}
              </div>
            ) : (
              <>
                <ResponsiveContainer width="100%" height={270}>
                  <PieChart>
                    <Pie
                      data={shareData.items}
                      dataKey="totalSec"
                      nameKey="key"
                      innerRadius={68}
                      outerRadius={104}
                      paddingAngle={2}
                      stroke="none"
                      onClick={(entry: TopicStat) => entry?.key && handleLeaderboardOrChartClick(entry.key)}
                      style={{ cursor: 'pointer' }}
                    >
                      {shareData.items.map(entry => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const item = payload[0].payload as TopicStat;
                        return (
                          <div className="analytics-tooltip">
                            <div className="analytics-tooltip-row">
                              <span className="analytics-dot" style={{ background: item.color }} />
                              <span className="analytics-tooltip-name">{item.key}</span>
                              <span className="analytics-tooltip-val">
                                {formatDuration(item.totalSec)} ({item.sharePct}%)
                              </span>
                            </div>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-center">
                  <div className="donut-center-val">{formatDuration(shareData.totalSec)}</div>
                  <div className="donut-center-sub">
                    {shareData.items.length} {insideCategory ? 'topics' : 'categories'}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="card chart-card">
          <div className="chart-head">
            <div>
              <h3>{insideCategory ? 'Topic Leaderboard' : 'Category Leaderboard'}</h3>
              <p className="chart-sub">
                {insideCategory
                  ? 'Click a topic to isolate it in the charts'
                  : 'Click any category to see its topics inside the graphs'}
              </p>
            </div>
          </div>
          {baseStats.topicStats.length === 0 ? (
            <div className="chart-empty">Nothing logged in this range</div>
          ) : (
            <div className="topic-leaderboard">
              {baseStats.topicStats.map(t => {
                const isSelected = insideCategory && selectedTopic === t.key;
                return (
                  <button
                    key={t.key}
                    className={`topic-lb-row ${isSelected ? 'on' : ''}`}
                    onClick={() => handleLeaderboardOrChartClick(t.key)}
                  >
                    <div className="topic-lb-top">
                      <span className="topic-lb-name" title={t.key}>
                        <span className="analytics-dot" style={{ background: t.color }} />
                        <span>{t.key}</span>
                      </span>
                      <span className="topic-lb-val">
                        {formatDuration(t.totalSec)} <small>({t.sharePct}%)</small>
                        {!insideCategory && <ChevronRight size={14} style={{ verticalAlign: -2, marginLeft: 4, color: 'var(--text-faint)' }} />}
                      </span>
                    </div>
                    <div className="topic-lb-bar">
                      <span style={{ width: `${Math.max(t.sharePct, 2)}%`, background: t.color }} />
                    </div>
                    <div className="topic-lb-meta">
                      <span>{t.sessions} {t.sessions === 1 ? 'session' : 'sessions'} · avg {formatDuration(t.avgSec)}</span>
                      {insideCategory && t.subTopics.length > 0 && (
                        <span>{t.subTopics.length} sub-topics</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Day-of-Week Pattern */}
      <div className="card chart-card">
        <div className="chart-head">
          <div>
            <h3>Day-of-Week Pattern</h3>
            <p className="chart-sub">
              Which days you invest in each {insideCategory ? 'topic' : 'category'}
            </p>
          </div>
        </div>
        <div className="chart-wrap">
          {activeStats.sessionCount === 0 ? (
            <div className="chart-empty">No weekday pattern yet</div>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={activeStats.weekdayPattern} margin={{ top: 10, right: 12, left: 6, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="day" tick={{ fill: '#98a2b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis
                  width={60}
                  tickFormatter={v => formatMinutesCompact(Number(v))}
                  tick={{ fill: '#98a2b8', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
                  content={<TopicStackedTooltip />}
                />
                {activeStats.chartKeys.map(k => (
                  <Bar key={k} dataKey={k} name={k} stackId="wd" fill={activeStats.colorMap.get(k) ?? '#646e84'} maxBarSize={44} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}
