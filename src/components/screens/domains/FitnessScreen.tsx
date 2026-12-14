import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { ArrowLeft, Check, ChevronDown, Trash2 } from 'lucide-react';
import { useForgeStore } from '../../../store/useForgeStore';
import { MUSCLE_GROUPS, OTHER_ACTIVITIES, fitnessDomain } from '../../../domains/fitness';
import type { WorkoutPart } from '../../../domains/fitness';
import {
  PLAN, RULES, SPORTS, VOLUME_GROUPS, exercisesFor, rangeLow, setsFor, workoutById,
} from '../../../domains/trainingPlan';
import type { LegsVariant, PlanExercise } from '../../../domains/trainingPlan';
import {
  dateKey, hasEntries, inheritedEasy, lastDoneOf, lastTimeFor, plannedVolume, progressOf, progressionHint,
  suggestedNext, suggestedVariant, volumeSince, workoutsApi,
} from '../../../domains/workouts';
import type { SetEntry, WorkoutSession } from '../../../domains/workouts';

type Sport = typeof SPORTS[number];
/** Set inputs are kept as typed text while editing, converted to numbers when saved. */
type DraftSet = { kg: string; reps: string; done: boolean };
type Draft = Record<string, DraftSet[]>;

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

export function FitnessScreen() {
  const { showToast } = useForgeStore();
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [loading, setLoading] = useState(true);
  // The open workout. id is null until the first set is entered: just looking saves nothing.
  const [open, setOpen] = useState<{ workout: string; id: string | null; token: number } | null>(null);

  const load = useCallback(async () => {
    try {
      setSessions(await workoutsApi.list());
    } catch {
      showToast('Could not load workouts. Is the server running?', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  const upsert = useCallback((s: WorkoutSession) =>
    setSessions(list => (list.some(x => x.id === s.id) ? list.map(x => (x.id === s.id ? s : x)) : [s, ...list])), []);
  const removed = (id: string) => { setSessions(list => list.filter(x => x.id !== id)); setOpen(null); };
  const created = useCallback((s: WorkoutSession) => { upsert(s); setOpen(o => o && { ...o, id: s.id }); }, [upsert]);

  if (open) {
    const session = (open.id && sessions.find(s => s.id === open.id)) || blankSession(open.workout, sessions);
    return (
      <SessionView key={open.token} session={session} all={sessions}
        onBack={() => setOpen(null)} onChange={upsert} onCreated={created} onDeleted={() => removed(session.id)} />
    );
  }

  return (
    <Picker sessions={sessions} loading={loading} onAdded={upsert} onDeleted={removed}
      onOpen={(workout, id) => setOpen({ workout, id, token: Date.now() })} />
  );
}

/** An unsaved session for the workout view; it is created on the server with the first entered set. */
function blankSession(workout: string, all: WorkoutSession[]): WorkoutSession {
  const now = new Date().toISOString();
  return {
    id: '', date: dateKey(), kind: 'plan', workout, sport: null,
    variant: workout === 'legsB' ? suggestedVariant(all) : null, easy: inheritedEasy(all),
    sets: {}, durationMin: null, notes: '', createdAt: now, updatedAt: now, completedAt: null, eventId: null,
  };
}

// ------------------------------------------------------------------ picker

const parseDate = (date: string) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d); };

function dayLabel(date: string): string {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (date === dateKey()) return 'Today';
  if (date === dateKey(yesterday)) return 'Yesterday';
  return parseDate(date).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

function agoLabel(date: string): string {
  const days = Math.round((parseDate(dateKey()).getTime() - parseDate(date).getTime()) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

function sessionName(s: WorkoutSession): string {
  if (s.kind === 'rest') return 'Rest day';
  if (s.kind === 'sport') return s.sport ?? 'Sport';
  const w = workoutById(s.workout);
  if (!w) return 'Workout';
  return w.id === 'legsB' ? `${w.name} (${s.variant === 'rdl' ? 'Romanian DL' : 'deadlift'})` : w.name;
}

const dotColor = (s: WorkoutSession) =>
  s.kind === 'plan' ? workoutById(s.workout)?.color ?? 'var(--text-faint)' : s.kind === 'sport' ? 'var(--cool)' : 'var(--text-faint)';

interface PickerProps {
  sessions: WorkoutSession[];
  loading: boolean;
  onOpen: (workout: string, id: string | null) => void;
  onAdded: (s: WorkoutSession) => void;
  onDeleted: (id: string) => void;
}

function Picker({ sessions, loading, onOpen, onAdded, onDeleted }: PickerProps) {
  const { completeTask, showToast, confirm } = useForgeStore();
  const [busy, setBusy] = useState(false);

  const next = suggestedNext(sessions);
  const today = dateKey();
  const unfinished = sessions.filter(s => s.kind === 'plan' && !s.completedAt);
  const newest = (kind: 'sport' | 'rest') =>
    sessions.filter(s => s.kind === kind).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0];
  const lastSport = newest('sport');
  const lastRest = newest('rest');

  // Re-open today's unfinished session of this workout if there is one; otherwise open a blank one.
  const startPlan = (workoutId: string) =>
    onOpen(workoutId, unfinished.find(s => s.workout === workoutId && s.date === today)?.id ?? null);

  const logQuick = async (kind: 'sport' | 'rest', sport?: Sport) => {
    setBusy(true);
    try {
      const s = await workoutsApi.start({ kind, finish: true, ...(sport ? { sport } : {}) });
      onAdded(s);
      await completeTask('train');
      showToast(`${kind === 'rest' ? 'Rest day' : sport} logged ✓`);
    } catch (e) {
      showToast(errorText(e, 'Could not log it'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (s: WorkoutSession) => {
    if (!await confirm({ title: `Delete ${sessionName(s)} (${dayLabel(s.date)})?`, message: s.completedAt ? 'Its entry in your logs is removed too.' : undefined, confirmLabel: 'Delete', danger: true })) return;
    try {
      await workoutsApi.remove(s.id);
      onDeleted(s.id);
    } catch (e) {
      showToast(errorText(e, 'Could not delete it'), 'error');
    }
  };

  return (
    <div className="container screen-fade">
      <div className="page-header">
        <div className="eyebrow">Daily task</div>
        <h1>Train</h1>
        <p>Pick any workout from the plan, whatever the day. Or log a sport or a rest day.</p>
      </div>

      <div className="train-grid">
        <div style={{ display: 'grid', gap: 'var(--space-md)', minWidth: 0 }}>
          {unfinished.map(s => {
            const p = progressOf(s);
            return (
              <button key={s.id} className="banner-hint" style={{ width: '100%', cursor: 'pointer', font: 'inherit', textAlign: 'left', margin: 0 }} onClick={() => onOpen(s.workout!, s.id)}>
                <span className="wdot" style={{ '--c': dotColor(s) } as CSSProperties} />
                <span>Continue <strong>{sessionName(s)}</strong> from {dayLabel(s.date).toLowerCase()} · {p.done}/{p.total} sets</span>
              </button>
            );
          })}

          <section>
            <div className="section-title" style={{ marginTop: 0 }}>Plan workouts</div>
            <div className="workout-grid">
              {PLAN.map(w => {
                const last = lastDoneOf(w.id, sessions);
                return (
                  <button key={w.id} disabled={busy}
                    className={`card card-interactive workout-card ${w.id === next ? 'next' : ''}`}
                    style={{ '--c': w.color } as CSSProperties}
                    onClick={() => startPlan(w.id)}>
                    {w.id === next && <span className="badge badge-accent">Up next</span>}
                    <span className="wc-name">{w.name}</span>
                    <span className="wc-lift">{w.id === 'legsB' ? (suggestedVariant(sessions) === 'rdl' ? 'Romanian deadlift' : 'Deadlift') : w.mainLift}</span>
                    <span className="wc-last">{loading ? ' ' : last ? `Last done ${agoLabel(last.date)}` : 'Not done yet'}</span>
                  </button>
                );
              })}

              <div className="card workout-card quick-card" style={{ '--c': 'var(--cool)' } as CSSProperties}>
                <span className="wc-name">Sport</span>
                <span className="quick-pills">
                  {SPORTS.map(s => (
                    <button key={s} type="button" className="muscle-chip" disabled={busy} onClick={() => logQuick('sport', s)}>{s}</button>
                  ))}
                </span>
                <QuickStatus entry={lastSport} verb="Last played" loading={loading} onUndo={remove} />
              </div>

              <div className="card workout-card quick-card" style={{ '--c': 'var(--text-faint)' } as CSSProperties}>
                <span className="wc-name">Rest</span>
                <span className="quick-pills">
                  <button type="button" className="muscle-chip" disabled={busy} onClick={() => logQuick('rest')}>Log rest day</button>
                </span>
                <QuickStatus entry={lastRest} verb="Last rest" loading={loading} onUndo={remove} />
              </div>
            </div>
          </section>

          <details className="card more">
            <summary><ChevronDown size={16} /> Something else (pick muscle groups)</summary>
            <CustomLog />
          </details>
        </div>

        <aside className="train-side">
          <VolumeCard sessions={sessions} />
          <RulesCard />
        </aside>
      </div>
    </div>
  );
}

/** Bottom line of the Sport / Rest cards: today's entry with an undo, or when it was last logged. */
function QuickStatus({ entry, verb, loading, onUndo }: {
  entry: WorkoutSession | undefined; verb: string; loading: boolean; onUndo: (s: WorkoutSession) => void;
}) {
  if (loading) return <span className="wc-last">&nbsp;</span>;
  if (!entry) return <span className="wc-last">Not logged yet</span>;
  if (entry.date === dateKey()) {
    return (
      <span className="wc-last">
        {sessionName(entry)} logged today ✓ · <button type="button" className="link-btn" onClick={() => onUndo(entry)}>Undo</button>
      </span>
    );
  }
  return <span className="wc-last">{verb} {agoLabel(entry.date)}{entry.kind === 'sport' ? ` (${sessionName(entry)})` : ''}</span>;
}

/** The original free-form logger: any mix of muscle groups, no set tracking. */
function CustomLog() {
  const { completeTask, showToast } = useForgeStore();
  const [selected, setSelected] = useState<WorkoutPart[]>([]);
  const [saving, setSaving] = useState(false);

  const toggle = (part: WorkoutPart) =>
    setSelected(cur => (cur.includes(part) ? cur.filter(p => p !== part) : [...cur, part]));

  const log = async () => {
    setSaving(true);
    try {
      await fitnessDomain.logWorkout(selected);
      await completeTask('train');
      showToast(`${selected.join(' + ')} logged ✓`);
      setSelected([]);
    } catch {
      showToast('Failed to log workout', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Sports and rest have their own cards above.
  const parts: WorkoutPart[] = [...MUSCLE_GROUPS, ...OTHER_ACTIVITIES.filter(p => p !== 'Sports')];
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="chip-wrap">
        {parts.map(p => (
          <button key={p} type="button" className={`chip ${selected.includes(p) ? 'on' : ''}`} aria-pressed={selected.includes(p)} onClick={() => toggle(p)}>{p}</button>
        ))}
      </div>
      <button className="btn btn-ice" style={{ justifySelf: 'start' }} disabled={saving || selected.length === 0} onClick={log}>
        {selected.length ? `Log ${selected.join(' + ')}` : 'Select what you trained'}
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ session

const toDraft = (sets: Record<string, SetEntry[]>): Draft =>
  Object.fromEntries(Object.entries(sets).map(([id, list]) => [id, list.map(s => ({
    kg: s.kg == null ? '' : String(s.kg), reps: s.reps == null ? '' : String(s.reps), done: s.done,
  }))]));

const toNum = (v: string) => { const n = parseFloat(v.replace(',', '.')); return Number.isFinite(n) ? n : null; };
const fromDraft = (d: Draft): Record<string, SetEntry[]> =>
  Object.fromEntries(Object.entries(d).map(([id, list]) => [id, list.map(s => ({ kg: toNum(s.kg), reps: toNum(s.reps), done: s.done }))]));

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

interface SessionViewProps {
  session: WorkoutSession;
  all: WorkoutSession[];
  onBack: () => void;
  onChange: (s: WorkoutSession) => void;
  /** The blank session got its first entry and now exists on the server. */
  onCreated: (s: WorkoutSession) => void;
  onDeleted: () => void;
}

function SessionView({ session, all, onBack, onChange, onCreated, onDeleted }: SessionViewProps) {
  const { completeTask, showToast, confirm } = useForgeStore();
  const w = workoutById(session.workout)!;
  const [draft, setDraft] = useState<Draft>(() => toDraft(session.sets));
  const [easy, setEasy] = useState(session.easy);
  const [variant, setVariant] = useState<LegsVariant | null>(session.variant);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [finishing, setFinishing] = useState(false);
  // Server id; null while nothing has been entered. Refs, because saves run later in a queue.
  const idRef = useRef<string | null>(session.id || null);
  const easyRef = useRef(session.easy);
  const variantRef = useRef(session.variant);

  // Saves run one after another so an older save can never overwrite a newer one.
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const pendingSets = useRef<Draft | null>(null);
  const debounce = useRef<number | undefined>(undefined);

  const persist = useCallback((patch: Parameters<typeof workoutsApi.update>[1]) => {
    setSaveState('saving');
    chain.current = chain.current
      .then(async () => {
        if (idRef.current) { onChange(await workoutsApi.update(idRef.current, patch)); return; }
        // Not saved yet: create it, but only once there's a set worth keeping.
        if (!patch.sets || !hasEntries(patch.sets)) return;
        const s = await workoutsApi.start({
          kind: 'plan', workout: session.workout!, easy: easyRef.current,
          ...(variantRef.current ? { variant: variantRef.current } : {}), sets: patch.sets,
        });
        idRef.current = s.id;
        onCreated(s);
      })
      .then(() => setSaveState('saved'))
      .catch(() => setSaveState('error'));
    return chain.current;
  }, [session.workout, onChange, onCreated]);

  const flushSets = useCallback(() => {
    window.clearTimeout(debounce.current);
    const d = pendingSets.current;
    pendingSets.current = null;
    return d ? persist({ sets: fromDraft(d) }) : chain.current;
  }, [persist]);

  // Leaving the screen saves whatever is still waiting.
  const flushRef = useRef(flushSets);
  flushRef.current = flushSets;
  useEffect(() => () => { flushRef.current(); }, []);

  const changeDraft = (next: Draft) => {
    setDraft(next);
    pendingSets.current = next;
    setSaveState('saving');
    window.clearTimeout(debounce.current);
    debounce.current = window.setTimeout(flushSets, 600);
  };

  const exercises = exercisesFor(w, variant);
  const main = exercises.filter(e => !e.optional);
  const extras = exercises.filter(e => e.optional);
  const live: WorkoutSession = { ...session, sets: fromDraft(draft), easy, variant };
  const prog = progressOf(live);
  const finished = !!session.completedAt;

  const rowsOf = (id: string, n: number): DraftSet[] => {
    const list = draft[id] ?? [];
    return Array.from({ length: Math.max(n, list.length) }, (_, i) => list[i] ?? { kg: '', reps: '', done: false });
  };

  const setField = (id: string, i: number, field: 'kg' | 'reps', value: string, n: number) => {
    const list = rowsOf(id, n).map(s => ({ ...s }));
    list[i][field] = value;
    changeDraft({ ...draft, [id]: list });
  };

  const tick = (e: PlanExercise, i: number, n: number, placeholder: { kg: string; reps: string }) => {
    const list = rowsOf(e.id, n).map(s => ({ ...s }));
    const s = list[i];
    s.done = !s.done;
    if (s.done) {
      // An untouched box takes the number shown in grey, so a repeat of last time is one tap.
      if (!s.kg && toNum(placeholder.kg) !== null) s.kg = placeholder.kg;
      if (!s.reps && toNum(placeholder.reps) !== null) s.reps = placeholder.reps;
    }
    changeDraft({ ...draft, [e.id]: list });
  };

  const toggleEasy = () => { const v = !easy; easyRef.current = v; setEasy(v); persist({ easy: v }); };
  const switchVariant = (v: LegsVariant) => { variantRef.current = v; setVariant(v); persist({ variant: v }); };

  const finish = async () => {
    if (prog.done === 0) { showToast('Tick at least one set first', 'error'); return; }
    if (prog.done < prog.total && !await confirm({
      title: `Finish with ${prog.done} of ${prog.total} sets?`,
      message: 'You can still edit the sets afterwards.',
      confirmLabel: 'Finish',
    })) return;
    setFinishing(true);
    try {
      await flushSets();
      if (!idRef.current) throw new Error('Could not save the sets. Is the server running?');
      const s = await workoutsApi.finish(idRef.current);
      onChange(s);
      await completeTask('train');
      showToast(`${w.name} logged ✓`);
    } catch (e) {
      showToast(errorText(e, 'Could not finish the workout'), 'error');
    } finally {
      setFinishing(false);
    }
  };

  const remove = async () => {
    if (!idRef.current && !pendingSets.current) { onBack(); return; }
    if (!await confirm({
      title: `Delete this ${w.name} session?`,
      message: finished ? 'Every logged set and its entry in your logs are removed.' : 'Every logged set is removed.',
      confirmLabel: 'Delete', danger: true,
    })) return;
    window.clearTimeout(debounce.current);
    pendingSets.current = null;
    try {
      await chain.current;
      if (idRef.current) await workoutsApi.remove(idRef.current);
      onDeleted();
    } catch (e) {
      showToast(errorText(e, 'Could not delete the session'), 'error');
    }
  };

  const renderExercise = (e: PlanExercise, inSuperset: boolean) => {
    const n = setsFor(e, easy);
    const rows = rowsOf(e.id, n);
    const last = lastTimeFor(e, session, all);
    const hint = progressionHint(e, last);
    const unit = e.unit === 's' ? 'sec' : e.unit === 'm' ? 'metres' : 'reps';
    const tail = e.unit === 's' ? ' s' : e.unit === 'm' ? ' m' : '';
    const fmtLast = (p: SetEntry) => `${p.kg != null ? `${e.bodyweight ? '+' : ''}${p.kg} × ` : e.bodyweight ? 'bw × ' : ''}${p.reps ?? ''}`;
    return (
      <div key={e.id} className={`ex ${e.shoulder ? 'shoulder' : ''}`}>
        <div className="ex-head">
          <div className="ex-name">{e.superset && <span className="ss-tag">{e.superset}</span>}{e.name}</div>
          <div className="ex-target">
            {n} × {e.range}{tail}{e.per ? ` ${e.per}` : ''}
            {!inSuperset && e.rest > 0 && <small>rest {clock(e.rest)}</small>}
          </div>
        </div>
        <p className="ex-muscles">{e.muscles}</p>
        {e.note && <p className="ex-note">{e.note}</p>}
        {hint && <p className="ex-hint">Top of the range on every set last time. {hint}</p>}
        <div className="sets">
          <div className="set-head"><span /><span>Last time</span><span>{e.bodyweight ? '+kg' : 'kg'}</span><span>{unit}</span><span /></div>
          {rows.map((s, i) => {
            const p = last?.[i];
            const ph = {
              kg: p?.kg != null ? String(p.kg) : e.bodyweight ? 'bw' : '',
              reps: p?.reps != null ? String(p.reps) : String(rangeLow(e.range) ?? ''),
            };
            const label = `${e.name}, set ${i + 1}`;
            return (
              <div key={i} className={`set-row ${s.done ? 'done' : ''}`}>
                <span className="set-n">{i + 1}</span>
                <span className="set-prev">{p?.done ? fmtLast(p) : '–'}</span>
                <input inputMode="decimal" aria-label={`${label}, ${e.bodyweight ? 'added kg' : 'kg'}`} placeholder={ph.kg}
                  value={s.kg} onChange={ev => setField(e.id, i, 'kg', ev.target.value, n)} />
                <input inputMode="numeric" aria-label={`${label}, ${unit}`} placeholder={ph.reps}
                  value={s.reps} onChange={ev => setField(e.id, i, 'reps', ev.target.value, n)} />
                <button className="tick" aria-pressed={s.done} aria-label={`${label} done`} onClick={() => tick(e, i, n, ph)}>
                  <Check size={20} strokeWidth={3} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  /** Consecutive exercises sharing a superset letter are drawn as one block. */
  const renderList = (list: PlanExercise[]) => {
    const out: ReactNode[] = [];
    for (let k = 0; k < list.length;) {
      const e = list[k];
      if (!e.superset) { out.push(renderExercise(e, false)); k++; continue; }
      const group: PlanExercise[] = [];
      while (k < list.length && list[k].superset?.[0] === e.superset[0]) group.push(list[k++]);
      out.push(
        <div key={`ss-${e.superset[0]}`} className="superset">
          <div className="superset-head">Superset {e.superset[0]}<span>One set of each back to back, then rest {clock(group[group.length - 1].rest)}</span></div>
          {group.map(x => renderExercise(x, true))}
        </div>,
      );
    }
    return out;
  };

  const status = saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Not saved: is the server running?' : 'Saved';

  return (
    <div className="container screen-fade">
      <button className="btn btn-ghost" onClick={onBack} style={{ marginBottom: 'var(--space-sm)', padding: '6px 10px' }}>
        <ArrowLeft size={16} /> Train
      </button>

      <div className="train-grid">
        <div style={{ minWidth: 0 }}>
          <div className="session-head" style={{ '--c': w.color } as CSSProperties}>
            <div style={{ minWidth: 0 }}>
              <div className="eyebrow" style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--accent)', marginBottom: 6 }}>
                {finished ? 'Finished workout' : 'Workout'} · {dayLabel(session.date)}
              </div>
              <h1>{w.name}</h1>
              <p>Main lift: {w.id === 'legsB' ? (variant === 'rdl' ? 'Romanian deadlift' : 'deadlift') : w.mainLift.toLowerCase()} · <span style={{ color: saveState === 'error' ? 'var(--danger)' : 'var(--text-faint)' }}>{status}</span></p>
            </div>
            <div style={{ display: 'grid', gap: 10, justifyItems: 'end' }}>
              <div className="prog">
                <span className="prog-bar"><i style={{ width: `${prog.total ? (prog.done / prog.total) * 100 : 0}%` }} /></span>
                <span>{prog.done}/{prog.total} sets</span>
              </div>
              <div className="session-tools">
                {w.id === 'legsB' && (
                  <div className="chips">
                    {(['deadlift', 'rdl'] as const).map(v => (
                      <button key={v} className={`chip ${variant === v ? 'on' : ''}`} aria-pressed={variant === v} onClick={() => switchVariant(v)}>
                        {v === 'rdl' ? 'Romanian DL' : 'Deadlift'}
                      </button>
                    ))}
                  </div>
                )}
                <button className="btn btn-ice toggle-btn" style={{ padding: '6px 12px' }} aria-pressed={easy} onClick={toggleEasy}
                  title="Halve every set count for a recovery stretch. Stays on for new workouts until you switch it off.">
                  Easy mode
                </button>
                <button className="icon-btn" title="Delete this session" onClick={remove}><Trash2 size={15} /></button>
              </div>
            </div>
          </div>

          {renderList(main)}
          {extras.length > 0 && <><div className="extras-title">Optional extras</div>{renderList(extras)}</>}

          <div className="session-foot">
            {finished ? (
              <span className="badge badge-success" style={{ padding: '8px 14px', fontSize: 13 }}><Check size={14} /> Logged. Edits to sets still save.</span>
            ) : (
              <button className="btn btn-fire" onClick={finish} disabled={finishing}>{finishing ? 'Finishing…' : 'Finish workout'}</button>
            )}
            <button className="btn btn-ghost" onClick={onBack}>Back to Train</button>
          </div>
        </div>

        <aside className="train-side">
          <VolumeCard sessions={all.map(s => (s.id === session.id ? live : s))} />
          <RulesCard />
        </aside>
      </div>

    </div>
  );
}

// ------------------------------------------------------------------ side cards

function VolumeCard({ sessions }: { sessions: WorkoutSession[] }) {
  const done = volumeSince(sessions, 7);
  const plan = plannedVolume();
  const max = Math.max(22, ...VOLUME_GROUPS.map(g => Math.max(plan[g], done[g])));
  const pct = (v: number) => `${(v / max) * 100}%`;
  return (
    <section className="card">
      <h3>Sets per muscle, last 7 days</h3>
      <p style={{ fontSize: 13, marginBottom: 12 }}>
        Light bar: one pass through all six workouts. Solid: sets done. Dashed lines: 10–20 sets, the usual range for growth.
      </p>
      {VOLUME_GROUPS.map((g, i) => (
        <div key={g} className={`vol-row ${i < 3 ? 'sh' : ''}`}>
          <span>{g}</span>
          <span className="vol-track">
            <i className="plan" style={{ width: pct(plan[g]) }} />
            <i className="done" style={{ width: pct(Math.min(done[g], max)) }} />
            <i className="band" style={{ left: pct(10), width: pct(10) }} />
          </span>
          <b>{done[g]}/{plan[g]}</b>
        </div>
      ))}
    </section>
  );
}

function RulesCard() {
  return (
    <section className="card">
      <h3>Rules</h3>
      <dl className="rules-list">
        {RULES.map(([k, v]) => (<Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>))}
      </dl>
    </section>
  );
}
