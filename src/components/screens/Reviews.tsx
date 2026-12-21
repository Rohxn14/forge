import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarCheck2, CalendarDays, Dumbbell, Lock } from 'lucide-react';
import { useForgeStore } from '../../store/useForgeStore';
import { api } from '../../api/client';
import { challengeEngine, localDateKey } from '../../engine/challenge';
import type { DayData } from '../../engine/challenge';
import {
  REVIEW_PROMPTS, addDays, computeStats, openPeriod, periodFromId, previousPeriod, reviewsDomain,
} from '../../domains/reviews';
import type { PeriodStats, RawEvent, Review, ReviewKind, ReviewPeriod } from '../../domains/reviews';
import { estimatedMax, formatLift } from '../../domains/lifts';
import type { Lift } from '../../domains/lifts';
import { formatDuration } from '../../domains/study';
import { computeQuarterSummary } from '../../domains/studyQuarters';
import { BackButton as ScreenBackButton } from '../ui/BackButton';
import { Heatmap } from '../ui/Heatmap';
import { QuarterReviewSection } from '../ui/QuarterStrip';

const KIND_LABEL: Record<ReviewKind, string> = { weekly: 'Weekly review', monthly: 'Monthly review' };

const fmtDay = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
};

/** Last day the open review can still be edited, before the next one replaces it. */
function editableUntil(p: ReviewPeriod): string {
  if (p.kind === 'weekly') return addDays(p.end, 6);
  // Last day of the month after the reviewed one (Date rolls month 13 into next year).
  const [y, m] = p.end.split('-').map(Number);
  return localDateKey(new Date(y, m + 1, 0).getTime());
}

interface Data {
  reviews: Review[];
  days: DayData[];
  events: RawEvent[];
}

export function ReviewsScreen() {
  const { reviewFocus, openReview, challengeStartDate, showToast } = useForgeStore();
  const [data, setData] = useState<Data | null>(null);
  const [today, setToday] = useState(() => challengeEngine.getTodayKey());

  // Roll over today at local midnight if Reviews stays open overnight.
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const next = new Date();
      next.setHours(24, 0, 1, 0);
      id = setTimeout(() => {
        setToday(challengeEngine.getTodayKey());
        schedule();
      }, Math.max(1000, next.getTime() - Date.now()));
    };
    schedule();
    return () => clearTimeout(id);
  }, []);

  const load = useCallback(() =>
    Promise.all([reviewsDomain.getAll(), api.getAllDays(), api.getEvents()])
      .then(([reviews, days, events]) => setData({ reviews, days, events }))
      .catch(() => showToast('Could not load reviews. Is the server running?', 'error')),
  [showToast]);

  useEffect(() => { load(); }, [load]);

  if (!data || !challengeStartDate) return <div className="container"><p>Loading…</p></div>;

  const open = (['weekly', 'monthly'] as const)
    .map(kind => openPeriod(kind, today))
    .filter(p => p.end >= challengeStartDate);

  const focused = reviewFocus ? periodFromId(reviewFocus) : null;
  if (focused) {
    const isOpen = open.some(p => p.id === focused.id);
    return (
      <ReviewView
        period={focused}
        editable={isOpen}
        data={data}
        challengeStart={challengeStartDate}
        today={today}
        onBack={() => openReview()}
        onSaved={load}
      />
    );
  }

  const byId = new Map(data.reviews.map(r => [r.id, r]));
  const past = data.reviews.filter(r => !open.some(p => p.id === r.id));

  return (
    <div className="container screen-fade">
      <ScreenBackButton />
      <div className="page-header">
        <div className="eyebrow">Insights</div>
        <h1>Reviews</h1>
        <p>Each Sunday a review of the week opens, and on the 1st a review of the month before. A review stays open until the next one replaces it, then it's locked.</p>
      </div>

      <div className="section-title" style={{ marginTop: 0 }}>Open now</div>
      {open.length === 0 ? (
        <p>Your first weekly review opens on the Sunday after your challenge started.</p>
      ) : (
        <div className="project-grid">
          {open.map(p => {
            const done = byId.get(p.id);
            const Icon = p.kind === 'weekly' ? CalendarCheck2 : CalendarDays;
            return (
              <button key={p.id} className="card card-interactive cat-card" onClick={() => openReview(p.id)}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Icon size={18} color="var(--accent)" />
                  <span className="cat-meta" style={{ fontWeight: 600 }}>{KIND_LABEL[p.kind]}</span>
                  <span className={`badge ${done ? 'badge-success' : 'badge-accent'}`} style={{ marginLeft: 'auto' }}>{done ? 'Submitted' : 'Due'}</span>
                </div>
                <h3 style={{ margin: '6px 0 0' }}>{p.label}</h3>
                <div className="cat-meta">{done ? 'You can edit it' : 'Open'} until {fmtDay(editableUntil(p))}</div>
              </button>
            );
          })}
        </div>
      )}

      <div className="section-title">Past reviews</div>
      {past.length === 0 ? (
        <p>Submitted reviews are kept here once they close.</p>
      ) : (
        <div className="session-list">
          {past.map(r => {
            const p = periodFromId(r.id);
            if (!p) return null;
            return (
              <button key={r.id} className="card card-interactive finished-row" style={{ font: 'inherit', color: 'inherit', textAlign: 'left', width: '100%' }} onClick={() => openReview(r.id)}>
                <span className={`badge ${r.kind === 'monthly' ? 'badge-cool' : ''}`}>{r.kind === 'weekly' ? 'Week' : 'Month'}</span>
                <strong style={{ flex: 1 }}>{p.label}</strong>
                {r.rating != null && <span className="cat-meta">{r.rating}/10</span>}
                {r.lifts.length > 0 && <span className="cat-meta"><Dumbbell size={13} style={{ verticalAlign: -2 }} /> {r.lifts.length}</span>}
                <ArrowRight size={16} color="var(--text-faint)" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- one review

interface ViewProps {
  period: ReviewPeriod;
  editable: boolean;
  data: Data;
  challengeStart: string;
  today: string;
  onBack: () => void;
  onSaved: () => Promise<unknown>;
}

/** Draft of one lift while editing: strings so inputs can be empty mid-typing. */
type Draft = Record<string, { weight: string; reps: string }>;

function ReviewView({ period, editable, data, challengeStart, today, onBack, onSaved }: ViewProps) {
  const { showToast } = useForgeStore();
  const existing = data.reviews.find(r => r.id === period.id) ?? null;
  const prompts = REVIEW_PROMPTS[period.kind];

  const [answers, setAnswers] = useState<Record<string, string>>(existing?.answers ?? {});
  const [rating, setRating] = useState<number | null>(existing?.rating ?? null);
  // Weekly reviews no longer log lifts; keep any saved before so editing doesn't drop them.
  const [lifts] = useState<Draft>(() =>
    Object.fromEntries((existing?.lifts ?? []).map(l => [l.exercise, { weight: String(l.weight), reps: String(l.reps) }])));
  const [saving, setSaving] = useState(false);

  const stats = useMemo(() => computeStats(period, data.days, data.events, challengeStart, today), [period, data, challengeStart, today]);
  const quarterSummary = useMemo(
    () => computeQuarterSummary(data.events, period.start, period.end, today, challengeStart),
    [data.events, period.start, period.end, today, challengeStart],
  );
  const prevPeriod = previousPeriod(period);
  const prev = useMemo(
    () => (prevPeriod.end >= challengeStart ? computeStats(prevPeriod, data.days, data.events, challengeStart, today) : null),
    [prevPeriod.id, data, challengeStart, today], // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (!editable && !existing) {
    return (
      <div className="container screen-fade">
        <BackButton onBack={onBack} />
        <div className="page-header"><div className="eyebrow">{KIND_LABEL[period.kind]}</div><h1>{period.label}</h1></div>
        <div className="card"><p style={{ margin: 0 }}>This review wasn't written before it closed.</p></div>
      </div>
    );
  }

  const save = async () => {
    const parsed: Lift[] = [];
    for (const [exercise, v] of Object.entries(lifts)) {
      const weight = v.weight.trim() === '' ? NaN : Number(v.weight);
      const reps = Number(v.reps);
      if (!(weight >= 0) || !Number.isInteger(reps) || reps < 1) {
        showToast(`${exercise}: enter the weight (0 for bodyweight) and the reps of your last set`, 'error');
        return;
      }
      parsed.push({ exercise, weight, reps });
    }
    if (!prompts.some(p => answers[p.key]?.trim())) {
      showToast('Answer at least one question before submitting', 'error');
      return;
    }
    setSaving(true);
    try {
      await reviewsDomain.save(period, { answers, rating, lifts: parsed });
      showToast(existing ? 'Review updated' : `${KIND_LABEL[period.kind]} submitted ✓`);
      await onSaved();
      onBack();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not save review', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container screen-fade">
      <BackButton onBack={onBack} />
      <div className="page-header">
        <div className="eyebrow">{KIND_LABEL[period.kind]}</div>
        <h1 style={{ marginBottom: 4 }}>{period.label}</h1>
        <p style={{ margin: 0 }}>
          {editable
            ? `${existing ? 'Submitted. You can edit it' : 'Open'} until ${fmtDay(editableUntil(period))}.`
            : <><Lock size={13} style={{ verticalAlign: -1 }} /> Closed. This review is read-only.</>}
        </p>
      </div>

      {period.kind === 'weekly' ? (
        <>
          <StudyByCategory stats={stats} />
          <QuarterReviewSection summary={quarterSummary} kind="weekly" />
        </>
      ) : (
        <>
          <StatsBlock stats={stats} prev={prev} kind={period.kind} />
          <div className="section-title">The month, day by day</div>
          <div className="card"><Heatmap days={data.days} from={period.start} to={period.end} today={today} /></div>
          <QuarterReviewSection summary={quarterSummary} kind="monthly" />
          <LiftProgress reviews={data.reviews} period={period} />
        </>
      )}

      <div className="section-title">Reflect</div>
      <div className="card review-form">
        {prompts.map(p => (
          <label key={p.key} className="field-label">
            {p.question}
            {editable ? (
              <textarea rows={3} value={answers[p.key] ?? ''} placeholder={p.placeholder}
                onChange={e => setAnswers(a => ({ ...a, [p.key]: e.target.value }))} />
            ) : (
              <p style={{ margin: 0, color: answers[p.key]?.trim() ? 'var(--text)' : 'var(--text-faint)', fontWeight: 400, whiteSpace: 'pre-wrap' }}>
                {answers[p.key]?.trim() || 'No answer'}
              </p>
            )}
          </label>
        ))}
        <div className="field-label">
          How would you rate this {period.kind === 'weekly' ? 'week' : 'month'}?
          <div className="rating-row" role="radiogroup">
            {Array.from({ length: 10 }, (_, i) => i + 1).map(n => (
              <button key={n} type="button" role="radio" aria-checked={rating === n} disabled={!editable}
                className={`rating-pill ${rating === n ? 'on' : ''}`} onClick={() => setRating(rating === n ? null : n)}>
                {n}
              </button>
            ))}
          </div>
        </div>
      </div>

      {editable && (
        <button className="btn btn-fire" onClick={save} disabled={saving} style={{ width: '100%', padding: 14, marginTop: 'var(--space-md)' }}>
          {saving ? 'Saving…' : existing ? 'Save changes' : 'Submit review'}
        </button>
      )}
    </div>
  );
}

function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button className="btn btn-ghost" onClick={onBack} style={{ marginBottom: 'var(--space-sm)', padding: '6px 10px' }}>
      <ArrowLeft size={16} /> All reviews
    </button>
  );
}

// ---------------------------------------------------------------- stats

function Delta({ now, before, format }: { now: number; before: number | undefined; format: (n: number) => string }) {
  if (before === undefined || now === before) return null;
  const up = now > before;
  return <span className={up ? 'delta-up' : 'delta-down'}>{up ? '▲' : '▼'} {format(Math.abs(now - before))} vs last</span>;
}

function Tile({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="card stat-tile">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

function StatsBlock({ stats, prev, kind }: { stats: PeriodStats; prev: PeriodStats | null; kind: ReviewKind }) {
  const n = (x: number) => String(x);
  return (
    <>
      <div className="section-title" style={{ marginTop: 0 }}>This {kind === 'weekly' ? 'week' : 'month'} in numbers</div>
      <div className="stat-grid">
        <Tile label="Days complete" value={`${stats.daysCompleted}/${stats.daysElapsed}`}
          sub={<Delta now={stats.daysCompleted} before={prev?.daysCompleted} format={n} />} />
        <Tile label="Study" value={formatDuration(stats.studySec)}
          sub={<Delta now={stats.studySec} before={prev?.studySec} format={formatDuration} />} />
        <Tile label="Workouts" value={stats.workouts}
          sub={<Delta now={stats.workouts} before={prev?.workouts} format={n} />} />
        <Tile label="Reading days" value={stats.readingSessions}
          sub={stats.booksFinished.length ? `${stats.booksFinished.length} book${stats.booksFinished.length === 1 ? '' : 's'} finished` : undefined} />
        <Tile label="Speaking topics" value={stats.speakingTopics} />
        <Tile label="Language" value={stats.languagePractices}
          sub={stats.languageLevelUps ? `${stats.languageLevelUps} level-up${stats.languageLevelUps === 1 ? '' : 's'}` : 'practice days'} />
        <Tile label="Journal" value={stats.journalEntries} sub={`${stats.journalWords.toLocaleString()} words`} />
      </div>

      {(stats.studyByCategory.length > 0 || stats.muscles.length > 0 || stats.booksFinished.length > 0) && (
        <div className="card" style={{ marginTop: 'var(--space-sm)', display: 'grid', gap: 10, fontSize: 14 }}>
          {stats.studyByCategory.length > 0 && (
            <div><strong>Study by category: </strong>
              <span style={{ color: 'var(--text-muted)' }}>{stats.studyByCategory.map(c => `${c.name} ${formatDuration(c.sec)}`).join(' · ')}</span></div>
          )}
          {stats.muscles.length > 0 && (
            <div><strong>Trained: </strong>
              <span style={{ color: 'var(--text-muted)' }}>{stats.muscles.map(m => `${m.name}${m.count > 1 ? ` ×${m.count}` : ''}`).join(' · ')}</span></div>
          )}
          {stats.booksFinished.length > 0 && (
            <div><strong>Finished: </strong><span style={{ color: 'var(--text-muted)' }}>{stats.booksFinished.join(' · ')}</span></div>
          )}
        </div>
      )}
    </>
  );
}

/** The weekly review shows only where study time went. */
function StudyByCategory({ stats }: { stats: PeriodStats }) {
  return (
    <>
      <div className="section-title" style={{ marginTop: 0 }}>Study by category</div>
      <div className="card" style={{ fontSize: 14 }}>
        {stats.studyByCategory.length === 0 ? <p style={{ margin: 0 }}>No study logged this week.</p> : (
          <div className="session-list">
            {stats.studyByCategory.map(c => (
              <div key={c.name} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <span>{c.name}</span>
                <strong>{formatDuration(c.sec)}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- lifts

/** Monthly view of lift changes, from the weekly reviews whose week ended in this month. */
function LiftProgress({ reviews, period }: { reviews: Review[]; period: ReviewPeriod }) {
  const weeks = reviews
    .filter(r => r.kind === 'weekly' && r.periodEnd >= period.start && r.periodEnd <= period.end)
    .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  const first = new Map<string, Lift>();
  const latest = new Map<string, Lift>();
  for (const w of weeks) for (const l of w.lifts) { if (!first.has(l.exercise)) first.set(l.exercise, l); latest.set(l.exercise, l); }

  return (
    <>
      <div className="section-title">Lifts this month</div>
      <div className="card">
        {latest.size === 0 ? <p style={{ margin: 0 }}>No lifts were logged in this month's weekly reviews.</p> : (
          <div className="session-list">
            {[...latest].map(([name, end]) => {
              const start = first.get(name)!;
              const change = estimatedMax(end) - estimatedMax(start);
              return (
                <div key={name} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14, flexWrap: 'wrap' }}>
                  <span>{name}</span>
                  <span>
                    {start === end ? <strong>{formatLift(end)}</strong> : <>{formatLift(start)} → <strong>{formatLift(end)}</strong></>}
                    {Math.abs(change) > 0.01 && <span className={change > 0 ? 'delta-up' : 'delta-down'}> {change > 0 ? '▲' : '▼'}</span>}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
