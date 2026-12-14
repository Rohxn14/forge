import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, FolderKanban, History, Pencil, Play, Plus, Square, Trash2 } from 'lucide-react';
import { useForgeStore } from '../../../store/useForgeStore';
import { studyDomain, formatDuration, normalizeTopicTitle } from '../../../domains/study';
import type { StudyCategory, StudySession } from '../../../domains/study';
import { formatClock, pauseTimer, useTimer } from '../../../timer/useTimer';
import { STUDY_RUN_CAP_MS, STUDY_SESSIONS_CHANGED, studyTimerName, useStudyTimers } from '../../../timer/studyTimers';
import type { ActiveStudyTimer } from '../../../timer/studyTimers';
import { TimerClock } from '../../ui/TimerClock';
import { localDateKey } from '../../../engine/challenge';

interface TodayStudySummary {
  totalMs: number;
  totalSec: number;
  sessionCount: number;
  topicCount: number;
  hasRunning: boolean;
  pausedCount: number;
}

function formatTodayValue(summary: TodayStudySummary, loading: boolean): string {
  if (loading && !summary.hasRunning && summary.totalMs === 0) return '—';
  if (summary.hasRunning) return formatClock(summary.totalMs);
  return summary.totalSec === 0 ? '0m' : formatDuration(summary.totalSec);
}

function formatTodaySub(summary: TodayStudySummary): string {
  const topics = `${summary.topicCount} ${summary.topicCount === 1 ? 'topic' : 'topics'}`;
  if (summary.hasRunning) return `${topics} · timer on`;
  if (summary.pausedCount > 0 && summary.sessionCount > 0) {
    return `${summary.sessionCount} saved · ${summary.pausedCount} paused · ${topics}`;
  }
  if (summary.pausedCount > 0) return `${topics} · ${summary.pausedCount} paused`;
  if (summary.sessionCount > 0) {
    return `${summary.sessionCount} ${summary.sessionCount === 1 ? 'session' : 'sessions'} · ${topics}`;
  }
  return 'No sessions yet';
}

export function StudyScreen() {
  const { completeTask, showToast } = useForgeStore();
  const timers = useStudyTimers();

  const [categories, setCategories] = useState<StudyCategory[]>([]);
  /** Every project (any status): only active ones are listed, but a timer may outlive a status change. */
  const [projects, setProjects] = useState<(StudyCategory & { status: string })[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(() => timers.find(t => t.running)?.categoryId ?? null);

  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [todayKey, setTodayKey] = useState(() => localDateKey());

  // Roll over today's study total at local midnight if the tab stays open.
  useEffect(() => {
    const next = new Date();
    next.setHours(24, 0, 1, 0);
    const id = setTimeout(() => setTodayKey(localDateKey()), next.getTime() - Date.now());
    return () => clearTimeout(id);
  }, [todayKey]);

  const load = useCallback(async () => {
    try {
      const [cats, projs, sess] = await Promise.all([
        studyDomain.getCategories(), studyDomain.getProjectTargets(), studyDomain.getSessions(),
      ]);
      setCategories(cats);
      setProjects(projs);
      setSessions(sess);
    } catch {
      showToast('Could not load study data. Is the server running?', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  // Paused timers from earlier days get saved in the background; show those sessions.
  useEffect(() => {
    window.addEventListener(STUDY_SESSIONS_CHANGED, load);
    return () => window.removeEventListener(STUDY_SESSIONS_CHANGED, load);
  }, [load]);

  const stats = useMemo(() => {
    const map = new Map<string, { sec: number; count: number; last: string }>();
    for (const s of sessions) {
      const key = s.categoryId ?? `name:${s.categoryName}`;
      const cur = map.get(key) ?? { sec: 0, count: 0, last: s.timestamp };
      cur.sec += s.durationSec;
      cur.count += 1;
      if (s.timestamp > cur.last) cur.last = s.timestamp;
      map.set(key, cur);
    }
    return map;
  }, [sessions]);

  const todayStats = useMemo<TodayStudySummary>(() => {
    const todaySessions = sessions.filter(s => localDateKey(Date.parse(s.timestamp)) === todayKey);
    const todayTimers = timers.filter(t => t.running || t.dateKey === todayKey);

    const savedSec = todaySessions.reduce((sum, s) => sum + s.durationSec, 0);
    const activeMs = todayTimers.reduce((sum, t) => sum + t.elapsedMs, 0);
    const totalMs = savedSec * 1000 + activeMs;

    const topics = new Set<string>();
    for (const s of todaySessions) topics.add(s.categoryId ?? `name:${s.categoryName}`);
    for (const t of todayTimers) topics.add(t.categoryId);

    return {
      totalMs,
      totalSec: Math.round(totalMs / 1000),
      sessionCount: todaySessions.length,
      topicCount: topics.size,
      hasRunning: todayTimers.some(t => t.running),
      pausedCount: todayTimers.filter(t => !t.running).length,
    };
  }, [sessions, timers, todayKey]);

  const openCategory = categories.find(c => c.id === openId) ?? projects.find(p => p.id === openId) ?? null;
  const activeProjects = projects.filter(p => p.status === 'active');

  const createCategory = async () => {
    const name = newName.trim();
    if (!name) return;
    try {
      const created = await studyDomain.createCategory(name);
      setNewName('');
      setAdding(false);
      await load();
      setOpenId(created.id);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not create category', 'error');
    }
  };

  if (openCategory) {
    return (
      <CategoryView
        category={openCategory}
        sessions={sessions.filter(s => s.categoryId === openCategory.id)}
        timers={timers}
        todaySummary={todayStats}
        onBack={() => setOpenId(null)}
        onChanged={load}
        onDeleted={async () => { setOpenId(null); await load(); }}
        completeTask={completeTask}
      />
    );
  }

  const timerFor = (categoryId: string) => timers.find(t => t.categoryId === categoryId);

  const targetCard = (c: StudyCategory) => {
    const st = stats.get(c.id);
    const t = timerFor(c.id);
    return (
      <button key={c.id} className="card card-interactive cat-card" onClick={() => setOpenId(c.id)}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <h3 style={{ margin: 0, minWidth: 0 }}>{c.name}</h3>
          {t && (
            <span className={`badge ${t.running ? 'badge-success' : ''}`}>
              <span className={`timer-dot ${t.running ? 'on' : ''}`} style={{ width: 7, height: 7 }} />
              {t.running ? formatClock(t.elapsedMs) : 'paused'}
            </span>
          )}
        </div>
        <div className="cat-total">{formatDuration(st?.sec ?? 0)}</div>
        <div className="cat-meta">
          {st ? `${st.count} session${st.count === 1 ? '' : 's'} · last ${new Date(st.last).toLocaleDateString()}` : 'No sessions yet'}
        </div>
      </button>
    );
  };
  const activeTimers = [...timers].sort((a, b) => Number(b.running) - Number(a.running));

  return (
    <div className="container screen-fade">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">Daily task</div>
          <h1 style={{ marginBottom: 4 }}>Study</h1>
          <p style={{ margin: 0 }}>Pick a category or an active project, start the timer, and record what you did when you stop.</p>
        </div>
        <div className="card stat-tile" style={{ minWidth: 180 }}>
          <div className="stat-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {todayStats.hasRunning && <span className="timer-dot on" style={{ width: 7, height: 7 }} />}
            <span>Studied today</span>
          </div>
          <div className="stat-value" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {formatTodayValue(todayStats, loading)}
          </div>
          <div className="stat-sub">{formatTodaySub(todayStats)}</div>
        </div>
      </div>

      {activeTimers.map(t => (
        <div key={t.name} className="banner-hint" style={{ cursor: 'pointer' }} onClick={() => setOpenId(t.categoryId)}>
          <span className={`timer-dot ${t.running ? 'on' : ''}`} />
          <span><strong>{t.categoryName}</strong> {t.running ? 'running' : t.autoPaused ? 'paused automatically after 2 hours' : 'paused'} · {formatClock(t.elapsedMs)}</span>
        </div>
      ))}
      {timers.some(t => !t.running) && (
        <p style={{ fontSize: 13, marginTop: -8 }}>Paused timers are saved automatically at the end of the day if you don't come back to them.</p>
      )}

      {!loading && categories.length === 0 && !adding && (
        <div className="card" style={{ textAlign: 'center', padding: 'var(--space-xl)', marginBottom: 'var(--space-md)' }}>
          <h3>No categories yet</h3>
          <p>Create the first one: a subject, a course, a competition, anything you study. You can add more whenever you like.</p>
          <button className="btn btn-fire" onClick={() => setAdding(true)}><Plus size={16} /> New category</button>
        </div>
      )}

      <div className="project-grid">
        {categories.map(targetCard)}

        {(categories.length > 0 || adding) && (adding ? (
          <div className="card cat-card">
            <input
              type="text" autoFocus placeholder="Category name" value={newName} maxLength={80}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') createCategory(); if (e.key === 'Escape') { setAdding(false); setNewName(''); } }}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-fire" onClick={createCategory} disabled={!newName.trim()}>Create</button>
              <button className="btn btn-ghost" onClick={() => { setAdding(false); setNewName(''); }}>Cancel</button>
            </div>
          </div>
        ) : (
          <button className="card card-interactive cat-card add" onClick={() => setAdding(true)}>
            <Plus size={22} /> <span>New category</span>
          </button>
        ))}
      </div>

      <div className="section-title">Projects</div>
      {!loading && activeProjects.length === 0 ? (
        <p style={{ fontSize: 14 }}>
          <FolderKanban size={15} style={{ verticalAlign: -2, marginRight: 6 }} />
          No active projects. Projects you mark <strong>Active</strong> on the Projects page show up here to time.
        </p>
      ) : (
        <div className="project-grid">{activeProjects.map(targetCard)}</div>
      )}
    </div>
  );
}

interface CategoryViewProps {
  category: StudyCategory;
  sessions: StudySession[];
  /** Every study timer, to enforce "only one running at a time" */
  timers: ActiveStudyTimer[];
  todaySummary: TodayStudySummary;
  onBack: () => void;
  onChanged: () => Promise<void>;
  onDeleted: () => Promise<void>;
  completeTask: (task: 'study') => Promise<void>;
}

function TopicFields({
  categoryId,
  topic,
  subTopic,
  onTopicChange,
  onSubTopicChange,
}: {
  categoryId: string;
  topic: string;
  subTopic: string;
  onTopicChange: (value: string) => void;
  onSubTopicChange: (value: string) => void;
}) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
      <label className="field-label">Topic
        <input
          type="text"
          list={`study-topics-${categoryId}`}
          value={topic}
          maxLength={120}
          onChange={e => onTopicChange(e.target.value)}
        />
      </label>
      <label className="field-label">Sub-topic
        <input
          type="text"
          list={`study-subtopics-${categoryId}`}
          value={subTopic}
          maxLength={120}
          onChange={e => onSubTopicChange(e.target.value)}
        />
      </label>
    </div>
  );
}

function CategoryView({ category, sessions, timers, todaySummary, onBack, onChanged, onDeleted, completeTask }: CategoryViewProps) {
  const { showToast, confirm } = useForgeStore();
  const timer = useTimer(studyTimerName(category.id));
  const otherRunning = timers.find(t => t.running && t.categoryId !== category.id);
  // Only one timer may run: starting or resuming here first pauses the other one.
  const runHere = (fn: () => void) => { if (otherRunning) pauseTimer(otherRunning.name); fn(); };
  const [plan, setPlan] = useState('');
  const [subTopic, setSubTopic] = useState('');
  const [finishing, setFinishing] = useState(false);
  const [details, setDetails] = useState('');
  const [minutes, setMinutes] = useState('');
  const [saving, setSaving] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(category.name);
  const [showHistory, setShowHistory] = useState(false);

  const totalSec = sessions.reduce((a, s) => a + s.durationSec, 0);
  const isProject = !!category.projectId;

  const pastTopics = useMemo(() => {
    const seen = new Set<string>();
    for (const s of sessions) {
      const t = s.topic || s.details;
      if (t) seen.add(t);
    }
    return [...seen];
  }, [sessions]);

  const activeTopic = finishing ? details : plan;
  const pastSubTopics = useMemo(() => {
    const seen = new Set<string>();
    const tLower = activeTopic.trim().toLowerCase();
    for (const s of sessions) {
      if (!s.subTopic) continue;
      const sTopic = (s.topic || s.details).toLowerCase();
      if (!tLower || sTopic === tLower) seen.add(s.subTopic);
    }
    return [...seen];
  }, [sessions, activeTopic]);

  const start = () => runHere(() => timer.start({
    categoryId: category.id,
    categoryName: category.name,
    planned: isProject ? plan.trim() : normalizeTopicTitle(plan),
    ...(!isProject && subTopic.trim() ? { subTopic: subTopic.trim() } : {}),
  }));

  const beginFinish = () => {
    timer.pause();
    setDetails(timer.meta.planned ?? '');
    setSubTopic(timer.meta.subTopic ?? '');
    setMinutes(String(Math.max(1, Math.round(timer.elapsedMs / 60000))));
    setFinishing(true);
  };

  const save = async () => {
    const mins = parseFloat(minutes);
    if (!(mins > 0)) { showToast('Enter how many minutes you spent', 'error'); return; }
    setSaving(true);
    try {
      await studyDomain.logSession({
        category,
        durationSec: Math.round(mins * 60),
        ...(isProject
          ? { details: details.trim(), planned: timer.meta.planned ?? '' }
          : { topic: normalizeTopicTitle(details), subTopic: subTopic.trim(), details: '', planned: '' }),
        startedAt: timer.firstStartedAt ?? Date.now(),
      });
      await completeTask('study');
      timer.reset();
      setFinishing(false);
      setSubTopic('');
      setPlan('');
      showToast(`Saved ${formatDuration(mins * 60)} in ${category.name}`);
      await onChanged();
    } catch {
      showToast('Failed to save session', 'error');
    } finally {
      setSaving(false);
    }
  };

  const discard = async () => {
    if (!await confirm({ title: 'Discard this session?', message: 'The time will not be saved.', confirmLabel: 'Discard', danger: true })) return;
    timer.reset();
    setFinishing(false);
    setSubTopic('');
    setPlan('');
  };

  const rename = async () => {
    const name = nameDraft.trim();
    if (!name || name === category.name) { setRenaming(false); return; }
    try {
      await studyDomain.renameCategory(category.id, name);
      setRenaming(false);
      await onChanged();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not rename', 'error');
    }
  };

  const remove = async () => {
    if (timer.active) { showToast('Finish or discard this category\'s timer first', 'error'); return; }
    if (!await confirm({ title: `Delete "${category.name}"?`, message: 'Its past sessions stay in your logs.', confirmLabel: 'Delete', danger: true })) return;
    await studyDomain.deleteCategory(category.id);
    await onDeleted();
  };

  if (showHistory) {
    return (
      <div className="container screen-fade">
        <button className="btn btn-ghost" onClick={() => setShowHistory(false)} style={{ marginBottom: 'var(--space-sm)', padding: '6px 10px' }}>
          <ArrowLeft size={16} /> {category.name}
        </button>
        <div className="page-header">
          <div className="eyebrow">Study history</div>
          <h1 style={{ marginBottom: 4 }}>{category.name}</h1>
          <p style={{ margin: 0 }}>{formatDuration(totalSec)} total · {sessions.length} session{sessions.length === 1 ? '' : 's'}</p>
        </div>
        {sessions.length === 0 ? (
          <p>No sessions here yet.</p>
        ) : (
          <div className="session-list">
            {sessions.map(s => (
              <div key={s.id} className="card session-row">
                <div className="session-top">
                  <span className="badge badge-accent">{formatDuration(s.durationSec)}</span>
                  {s.autoSaved && <span className="badge" title="Saved automatically from a timer left paused at the end of the day">auto-saved</span>}
                  <span style={{ fontSize: 13, color: 'var(--text-faint)' }}>
                    {new Date(s.timestamp).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                    {' · '}
                    {new Date(s.timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                  </span>
                </div>
                {(s.topic || s.details) ? <p style={{ margin: 0, color: 'var(--text)', whiteSpace: 'pre-wrap' }}>{s.topic || s.details}</p> : <p style={{ margin: 0, fontStyle: 'italic' }}>{isProject ? 'No notes' : 'No topic'}</p>}
                {!isProject && s.subTopic && (
                  <p style={{ margin: '-4px 0 0', fontSize: 13, color: 'var(--text-faint)' }}>{s.subTopic}</p>
                )}
                {isProject && s.planned && s.planned !== s.details && <p style={{ margin: 0, fontSize: 13 }}>Planned: {s.planned}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="container screen-fade">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 'var(--space-sm)', flexWrap: 'wrap' }}>
        <button className="btn btn-ghost" onClick={onBack} style={{ padding: '6px 10px' }}>
          <ArrowLeft size={16} /> Study
        </button>
        <span className="badge" title="Total study time today across all topics" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {todaySummary.hasRunning && <span className="timer-dot on" style={{ width: 6, height: 6 }} />}
          Today (all topics): {formatTodayValue(todaySummary, false)}
        </span>
      </div>

      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          <div className="eyebrow">{isProject ? 'Project' : 'Study category'}</div>
          {renaming ? (
            <div style={{ display: 'flex', gap: 8 }}>
              <input type="text" autoFocus value={nameDraft} maxLength={80} onChange={e => setNameDraft(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') rename(); if (e.key === 'Escape') setRenaming(false); }} />
              <button className="btn btn-fire" onClick={rename}>Save</button>
            </div>
          ) : (
            <h1 style={{ marginBottom: 4 }}>{category.name}</h1>
          )}
          <p style={{ margin: 0 }}>{formatDuration(totalSec)} total · {sessions.length} session{sessions.length === 1 ? '' : 's'}</p>
        </div>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <button className="btn btn-ice" style={{ padding: '6px 12px', marginRight: 4 }} onClick={() => setShowHistory(true)}>
            <History size={15} /> History
          </button>
          {/* A project is renamed or closed on the Projects page. */}
          {!isProject && <>
            <button className="icon-btn" title="Rename" onClick={() => { setNameDraft(category.name); setRenaming(true); }}><Pencil size={15} /></button>
            <button className="icon-btn" title="Delete category" onClick={remove}><Trash2 size={15} /></button>
          </>}
        </div>
      </div>

      <div className="card session-box">
        {otherRunning && !timer.running && (
          <p style={{ margin: 0 }}>
            <strong style={{ color: 'var(--text)' }}>{otherRunning.categoryName}</strong> is running ({formatClock(otherRunning.elapsedMs)}). Only one timer runs at a time, so starting here pauses it.
          </p>
        )}

        {!timer.active && (
          <>
            {isProject ? (
              <label className="field-label">What are you about to work on? <span style={{ color: 'var(--text-faint)', fontWeight: 400 }}>(optional)</span>
                <textarea rows={2} value={plan} onChange={e => setPlan(e.target.value)} placeholder="e.g. Chapter 4, transformers attention, #198 House Robber" />
              </label>
            ) : (
              <TopicFields
                categoryId={category.id}
                topic={plan}
                subTopic={subTopic}
                onTopicChange={setPlan}
                onSubTopicChange={setSubTopic}
              />
            )}
            <button className="btn btn-fire" onClick={start} style={{ justifySelf: 'start' }}>
              <Play size={16} /> {otherRunning ? `Pause ${otherRunning.categoryName} & start` : 'Start timer'}
            </button>
          </>
        )}

        {timer.active && !finishing && (
          <>
            {isProject ? (
              timer.meta.planned && <p style={{ margin: 0 }}>Studying: <strong style={{ color: 'var(--text)' }}>{timer.meta.planned}</strong></p>
            ) : (timer.meta.planned || timer.meta.subTopic) && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                {timer.meta.planned && <span style={{ color: 'var(--text-muted)' }}>Topic: <strong style={{ color: 'var(--text)' }}>{timer.meta.planned}</strong></span>}
                {timer.meta.subTopic && <span className="badge">{timer.meta.subTopic}</span>}
              </div>
            )}
            {timer.meta.autoPaused === '1' && !timer.running && (
              <p style={{ margin: 0, color: 'var(--accent)' }}>Paused automatically after {STUDY_RUN_CAP_MS / 3_600_000} hours of running. Resume if you're still at it, or stop and record.</p>
            )}
            <TimerClock
              elapsedMs={timer.elapsedMs} running={timer.running} onPause={timer.pause}
              onResume={() => runHere(timer.resume)}
              resumeLabel={otherRunning ? `Pause ${otherRunning.categoryName} & resume` : 'Resume'}
            />
            <button className="btn btn-fire" onClick={beginFinish} style={{ justifySelf: 'start' }}><Square size={15} /> Stop &amp; record</button>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-faint)' }}>
              Timers pause on their own after {STUDY_RUN_CAP_MS / 3_600_000} hours without a break. A paused timer is saved at the end of the day if you don't come back to it.
            </p>
          </>
        )}

        {timer.active && finishing && (
          <>
            {isProject ? (
              <>
                <h3 style={{ margin: 0 }}>What did you work on?</h3>
                <textarea rows={4} autoFocus value={details} onChange={e => setDetails(e.target.value)} placeholder="What you covered, what clicked, what to revisit" />
              </>
            ) : (
              <>
                <h3 style={{ margin: 0 }}>Record session</h3>
                <TopicFields
                  categoryId={category.id}
                  topic={details}
                  subTopic={subTopic}
                  onTopicChange={setDetails}
                  onSubTopicChange={setSubTopic}
                />
              </>
            )}
            <label className="field-label" style={{ maxWidth: 200 }}>Minutes
              <input type="number" min="1" step="1" value={minutes} onChange={e => setMinutes(e.target.value)} />
            </label>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-faint)' }}>Pre-filled from the timer. Adjust it if you forgot to stop.</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-fire" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save session'}</button>
              <button className="btn btn-ice" onClick={() => { runHere(timer.resume); setFinishing(false); }}>Keep timing</button>
              <button className="btn btn-ghost" onClick={discard}>Discard</button>
            </div>
          </>
        )}
      </div>
      {!isProject && (
        <>
          <datalist id={`study-topics-${category.id}`}>
            {pastTopics.map(t => <option key={t} value={t} />)}
          </datalist>
          <datalist id={`study-subtopics-${category.id}`}>
            {pastSubTopics.map(st => <option key={st} value={st} />)}
          </datalist>
        </>
      )}
    </div>
  );
}
