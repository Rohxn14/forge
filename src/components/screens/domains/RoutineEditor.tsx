import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Check, Plus, Search, Trash2, X } from 'lucide-react';
import { useForgeStore } from '../../../store/useForgeStore';
import { VOLUME_GROUPS } from '../../../domains/trainingPlan';
import type { PlanExercise, PlanWorkout, VolumeGroup } from '../../../domains/trainingPlan';
import type { ExerciseTemplate } from '../../../domains/exerciseCatalog';
import { workoutsApi } from '../../../domains/workouts';
import type { WorkoutCycle } from '../../../domains/workouts';

const COLORS = ['#2563d9', '#1e9a52', '#f2c12e', '#e0382d', '#ff6a2b', '#c084fc', '#22d3ee', '#c9cbd0'];

interface Props {
  cycles: WorkoutCycle[];
  activeCycle: WorkoutCycle;
  onBack: () => void;
  onSaved: (updated: WorkoutCycle[]) => void;
}

const cloneWorkouts = (list: PlanWorkout[]): PlanWorkout[] =>
  list.map(w => ({ ...w, exercises: w.exercises.map(e => ({ ...e, groups: [...e.groups] })) }));

export function RoutineEditor({ cycles, activeCycle, onBack, onSaved }: Props) {
  const { showToast, confirm } = useForgeStore();
  const [editingId, setEditingId] = useState<string | null>(activeCycle.id);
  const [title, setTitle] = useState(activeCycle.title);
  const [workouts, setWorkouts] = useState<PlanWorkout[]>(() => cloneWorkouts(activeCycle.workouts));
  const [openWorkoutId, setOpenWorkoutId] = useState<string>(() => activeCycle.workouts[0]?.id ?? '');
  const [saving, setSaving] = useState(false);

  // Exercise keyword search per open workout
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ExerciseTemplate[]>([]);
  const [searching, setSearching] = useState(false);
  const searchTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(searchTimer.current), []);

  const loadCycleIntoForm = (c: WorkoutCycle) => {
    setEditingId(c.id);
    setTitle(c.title);
    const cloned = cloneWorkouts(c.workouts);
    setWorkouts(cloned);
    setOpenWorkoutId(cloned[0]?.id ?? '');
    setQuery('');
    setResults([]);
  };

  const startNewCycle = () => {
    setEditingId(null);
    setTitle('');
    const firstId = crypto.randomUUID().slice(0, 8);
    setWorkouts([
      { id: firstId, name: 'Day 1', color: COLORS[0], mainLift: '', exercises: [] },
    ]);
    setOpenWorkoutId(firstId);
    setQuery('');
    setResults([]);
  };

  const onSearchChange = (value: string) => {
    setQuery(value);
    window.clearTimeout(searchTimer.current);
    if (value.trim().length < 2) {
      setResults([]);
      return;
    }
    searchTimer.current = window.setTimeout(async () => {
      setSearching(true);
      try {
        setResults(await workoutsApi.searchExercises(value));
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 260);
  };

  const openWorkout = workouts.find(w => w.id === openWorkoutId) ?? workouts[0] ?? null;

  const updateWorkout = (id: string, patch: Partial<PlanWorkout>) =>
    setWorkouts(list => list.map(w => (w.id === id ? { ...w, ...patch } : w)));

  const addWorkout = () => {
    const id = crypto.randomUUID().slice(0, 8);
    const color = COLORS[workouts.length % COLORS.length];
    const next: PlanWorkout = { id, name: `Day ${workouts.length + 1}`, color, mainLift: '', exercises: [] };
    setWorkouts(list => [...list, next]);
    setOpenWorkoutId(id);
  };

  const moveWorkout = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= workouts.length) return;
    setWorkouts(list => {
      const copy = [...list];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  };

  const removeWorkout = (id: string) => {
    if (workouts.length <= 1) {
      showToast('A cycle needs at least one workout', 'error');
      return;
    }
    const remaining = workouts.filter(w => w.id !== id);
    setWorkouts(remaining);
    if (openWorkoutId === id) setOpenWorkoutId(remaining[0]?.id ?? '');
  };

  const addExerciseFromTemplate = (tpl: ExerciseTemplate) => {
    if (!openWorkout) return;
    const ex: PlanExercise = {
      id: crypto.randomUUID().slice(0, 8),
      name: tpl.name,
      muscles: tpl.muscles,
      sets: tpl.sets,
      range: tpl.range,
      rest: tpl.rest,
      groups: [...tpl.groups],
      unit: tpl.unit ?? 'reps',
      ...(tpl.bodyweight ? { bodyweight: true } : {}),
      ...(tpl.lower ? { lower: true } : {}),
      ...(tpl.shoulder ? { shoulder: true } : {}),
    };
    updateWorkout(openWorkout.id, {
      mainLift: openWorkout.mainLift || tpl.name,
      exercises: [...openWorkout.exercises, ex],
    });
    setQuery('');
    setResults([]);
  };

  const addManualExercise = () => {
    if (!openWorkout) return;
    const ex: PlanExercise = {
      id: crypto.randomUUID().slice(0, 8),
      name: query.trim() || 'New exercise',
      muscles: 'General',
      sets: 3,
      range: '8–12',
      rest: 90,
      groups: [],
      unit: 'reps',
    };
    updateWorkout(openWorkout.id, {
      mainLift: openWorkout.mainLift || ex.name,
      exercises: [...openWorkout.exercises, ex],
    });
    setQuery('');
    setResults([]);
  };

  const updateExercise = (workoutId: string, exId: string, patch: Partial<PlanExercise>) => {
    setWorkouts(list => list.map(w => {
      if (w.id !== workoutId) return w;
      return { ...w, exercises: w.exercises.map(e => (e.id === exId ? { ...e, ...patch } : e)) };
    }));
  };

  const toggleGroup = (workoutId: string, exId: string, g: VolumeGroup) => {
    setWorkouts(list => list.map(w => {
      if (w.id !== workoutId) return w;
      return {
        ...w,
        exercises: w.exercises.map(e => {
          if (e.id !== exId) return e;
          const has = e.groups.includes(g);
          const groups = has ? e.groups.filter(x => x !== g) : [...e.groups, g];
          return { ...e, groups, muscles: groups.join(', ') || e.muscles };
        }),
      };
    }));
  };

  const moveExercise = (workoutId: string, index: number, dir: -1 | 1) => {
    setWorkouts(list => list.map(w => {
      if (w.id !== workoutId) return w;
      const target = index + dir;
      if (target < 0 || target >= w.exercises.length) return w;
      const copy = [...w.exercises];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return { ...w, exercises: copy };
    }));
  };

  const removeExercise = (workoutId: string, exId: string) => {
    setWorkouts(list => list.map(w => (w.id === workoutId ? { ...w, exercises: w.exercises.filter(e => e.id !== exId) } : w)));
  };

  const saveCycle = async (activate = true) => {
    const cleanTitle = title.trim();
    if (!cleanTitle) { showToast('Give this workout cycle a title', 'error'); return; }
    if (workouts.some(w => !w.name.trim())) { showToast('Every workout needs a name', 'error'); return; }
    setSaving(true);
    try {
      if (editingId) {
        await workoutsApi.updateCycle(editingId, { title: cleanTitle, workouts, active: activate });
      } else {
        await workoutsApi.createCycle({ title: cleanTitle, workouts, activate });
      }
      const fresh = await workoutsApi.listCycles();
      onSaved(fresh);
      showToast(`"${cleanTitle}" saved${activate ? ' and active' : ''}`);
      onBack();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not save routine', 'error');
    } finally {
      setSaving(false);
    }
  };

  const activateExisting = async (c: WorkoutCycle) => {
    try {
      await workoutsApi.activateCycle(c.id);
      const fresh = await workoutsApi.listCycles();
      onSaved(fresh);
      showToast(`Switched to "${c.title}"`);
      onBack();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not switch cycle', 'error');
    }
  };

  const deleteCycle = async (c: WorkoutCycle) => {
    if (!await confirm({ title: `Delete cycle "${c.title}"?`, message: 'Past logged sessions stay intact in Analytics.', confirmLabel: 'Delete', danger: true })) return;
    try {
      await workoutsApi.deleteCycle(c.id);
      const fresh = await workoutsApi.listCycles();
      onSaved(fresh);
      if (editingId === c.id && fresh[0]) loadCycleIntoForm(fresh[0]);
      showToast(`Deleted "${c.title}"`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not delete cycle', 'error');
    }
  };

  return (
    <div className="container screen-fade">
      <button className="btn btn-ghost" onClick={onBack} style={{ marginBottom: 'var(--space-sm)', padding: '6px 10px' }}>
        <ArrowLeft size={16} /> Train
      </button>

      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">Workout cycles</div>
          <h1 style={{ marginBottom: 4 }}>Edit routine</h1>
          <p style={{ margin: 0 }}>Create named cycles, switch between routines, or search &amp; customize workouts.</p>
        </div>
        <button type="button" className="btn btn-fire" onClick={startNewCycle}>
          <Plus size={16} /> New cycle
        </button>
      </div>

      {/* Saved cycles switcher */}
      <div className="card" style={{ marginBottom: 'var(--space-md)', display: 'grid', gap: 10 }}>
        <div className="section-title" style={{ margin: 0 }}>Saved cycles</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {cycles.map(c => (
            <div key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                className={`chip ${editingId === c.id ? 'on' : ''}`}
                onClick={() => loadCycleIntoForm(c)}
              >
                {c.title} {c.active ? '· Active' : ''}
              </button>
              {!c.active && (
                <>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => activateExisting(c)} title="Use this cycle">
                    <Check size={13} /> Use
                  </button>
                  <button type="button" className="icon-btn" onClick={() => deleteCycle(c)} aria-label={`Delete ${c.title}`}>
                    <Trash2 size={13} />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Cycle title + workouts editor */}
      <div className="card" style={{ display: 'grid', gap: 'var(--space-md)', marginBottom: 'var(--space-md)' }}>
        <label className="field-label">
          Cycle title
          <input
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="e.g. Strength Block, Upper / Lower, PPL…"
          />
        </label>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <div className="section-title" style={{ margin: 0 }}>Workouts in rotation ({workouts.length})</div>
            <button type="button" className="btn btn-ice btn-sm" onClick={addWorkout}><Plus size={14} /> Add workout</button>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {workouts.map((w, idx) => (
              <div key={w.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                <button
                  type="button"
                  className={`chip ${openWorkout?.id === w.id ? 'on' : ''}`}
                  style={{ borderLeft: `3px solid ${w.color}` }}
                  onClick={() => setOpenWorkoutId(w.id)}
                >
                  {idx + 1}. {w.name || 'Untitled'} ({w.exercises.length})
                </button>
                {workouts.length > 1 && openWorkout?.id === w.id && (
                  <>
                    <button type="button" className="icon-btn" onClick={() => moveWorkout(idx, -1)} disabled={idx === 0} aria-label="Move workout earlier"><ArrowUp size={13} /></button>
                    <button type="button" className="icon-btn" onClick={() => moveWorkout(idx, 1)} disabled={idx === workouts.length - 1} aria-label="Move workout later"><ArrowDown size={13} /></button>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        {openWorkout && (
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 'var(--space-md)', display: 'grid', gap: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10, alignItems: 'end' }}>
              <label className="field-label">
                Workout name
                <input
                  type="text"
                  value={openWorkout.name}
                  onChange={e => updateWorkout(openWorkout.id, { name: e.target.value })}
                  placeholder="e.g. Push, Upper, Full Body"
                />
              </label>
              <label className="field-label">
                Main lift (for progression &amp; card subtitle)
                <input
                  type="text"
                  value={openWorkout.mainLift}
                  onChange={e => updateWorkout(openWorkout.id, { mainLift: e.target.value })}
                  placeholder="e.g. Bench press"
                />
              </label>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  {COLORS.map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => updateWorkout(openWorkout.id, { color: c })}
                      aria-label={`Color ${c}`}
                      style={{
                        width: 22, height: 22, borderRadius: '50%', background: c,
                        border: openWorkout.color === c ? '2px solid #fff' : '2px solid transparent',
                        cursor: 'pointer',
                      }}
                    />
                  ))}
                </div>
                <button type="button" className="icon-btn" onClick={() => removeWorkout(openWorkout.id)} title="Remove workout">
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            {/* Exercise keyword search + manual add */}
            <div style={{ position: 'relative' }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <div className="search-box" style={{ flex: 1 }}>
                  <Search size={15} />
                  <input
                    type="text"
                    value={query}
                    onChange={e => onSearchChange(e.target.value)}
                    placeholder="Search exercises by keyword (e.g. bench, lateral, squat)…"
                  />
                  {searching && <span style={{ fontSize: 12 }}>Searching…</span>}
                </div>
                <button type="button" className="btn btn-ice btn-sm" onClick={addManualExercise}>
                  <Plus size={14} /> Add manual
                </button>
              </div>

              {results.length > 0 && (
                <div className="search-results">
                  {results.map((r, i) => (
                    <button
                      key={`${r.name}-${i}`}
                      type="button"
                      className="search-result"
                      onClick={() => addExerciseFromTemplate(r)}
                    >
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <strong>{r.name}</strong>
                        <span style={{ display: 'block', fontSize: 12.5, color: 'var(--text-faint)' }}>
                          {r.muscles} · {r.sets} × {r.range}
                        </span>
                      </span>
                      <span className="badge">{r.source === 'wger' ? 'wger' : 'catalog'}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Exercises in this workout */}
            {openWorkout.exercises.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13.5 }}>No exercises yet. Search above or click "Add manual".</p>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {openWorkout.exercises.map((ex, idx) => (
                  <div
                    key={ex.id}
                    style={{
                      padding: 12,
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                      display: 'grid',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 2fr) 70px 90px 80px auto', gap: 8, alignItems: 'center' }}>
                      <input
                        type="text"
                        value={ex.name}
                        onChange={e => updateExercise(openWorkout.id, ex.id, { name: e.target.value })}
                        placeholder="Exercise name"
                      />
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={ex.sets}
                        onChange={e => updateExercise(openWorkout.id, ex.id, { sets: Math.max(1, Number(e.target.value) || 1) })}
                        title="Sets"
                      />
                      <input
                        type="text"
                        value={ex.range}
                        onChange={e => updateExercise(openWorkout.id, ex.id, { range: e.target.value })}
                        placeholder="8–12"
                        title="Target rep range"
                      />
                      <input
                        type="number"
                        min={0}
                        max={600}
                        value={ex.rest}
                        onChange={e => updateExercise(openWorkout.id, ex.id, { rest: Math.max(0, Number(e.target.value) || 0) })}
                        title="Rest (seconds)"
                      />
                      <div style={{ display: 'flex', gap: 2 }}>
                        <button type="button" className="icon-btn" onClick={() => moveExercise(openWorkout.id, idx, -1)} disabled={idx === 0} aria-label="Move up"><ArrowUp size={13} /></button>
                        <button type="button" className="icon-btn" onClick={() => moveExercise(openWorkout.id, idx, 1)} disabled={idx === openWorkout.exercises.length - 1} aria-label="Move down"><ArrowDown size={13} /></button>
                        <button type="button" className="icon-btn" onClick={() => removeExercise(openWorkout.id, ex.id)} aria-label={`Remove ${ex.name}`}><X size={14} /></button>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                      {VOLUME_GROUPS.map(g => (
                        <button
                          key={g}
                          type="button"
                          className={`chip ${ex.groups.includes(g) ? 'on' : ''}`}
                          style={{ padding: '2px 8px', fontSize: 11.5 }}
                          onClick={() => toggleGroup(openWorkout.id, ex.id, g)}
                        >
                          {g}
                        </button>
                      ))}
                      <label style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--text-muted)', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={!!ex.bodyweight}
                          onChange={e => updateExercise(openWorkout.id, ex.id, { bodyweight: e.target.checked })}
                        />
                        Bodyweight
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--text-muted)', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={!!ex.lower}
                          onChange={e => updateExercise(openWorkout.id, ex.id, { lower: e.target.checked })}
                        />
                        Lower (+5 kg)
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', borderTop: '1px solid var(--border)', paddingTop: 'var(--space-md)' }}>
          <button type="button" className="btn btn-fire" disabled={saving} onClick={() => saveCycle(true)}>
            {saving ? 'Saving…' : 'Save & make active'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onBack}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
