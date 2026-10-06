import { useState, useEffect } from 'react';
import { useForgeStore } from '../../store/useForgeStore';
import { api } from '../../api/client';
import '../../styles/theme.css';

export function IdentityViewScreen() {
  const [stats, setStats] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { identity, updateIdentity, showToast } = useForgeStore();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState({ name: '', statement: '', principles: '' });

  useEffect(() => {
    loadStats();
  }, []);

  const startEditing = () => {
    setDraft({
      name: identity?.name ?? '',
      statement: identity?.statement ?? '',
      principles: identity?.principles ?? '',
    });
    setEditing(true);
  };

  const saveIdentity = async () => {
    if (!draft.name.trim() || !draft.statement.trim()) {
      showToast('Name and statement are required', 'error');
      return;
    }
    setSaving(true);
    try {
      await updateIdentity(draft.name.trim(), draft.statement.trim(), draft.principles.trim());
      setEditing(false);
      showToast('Identity updated');
    } catch {
      showToast('Could not save identity. Is the server running?', 'error');
    } finally {
      setSaving(false);
    }
  };

  const loadStats = async () => {
    setIsLoading(true);
    try {
      const [allDays, allEvents] = await Promise.all([
        api.getAllDays(),
        api.getEvents()
      ]);

      const sortedDays = allDays.sort((a: any, b: any) => 
        new Date(b.date).getTime() - new Date(a.date).getTime()
      );
      
      let currentStreak = 0;
      for (const day of sortedDays) {
        if (day.completed) currentStreak++;
        else break;
      }

      let longestStreak = 0;
      let tempStreak = 0;
      for (const day of allDays.sort((a: any, b: any) => 
        new Date(a.date).getTime() - new Date(b.date).getTime()
      )) {
        if (day.completed) {
          tempStreak++;
          longestStreak = Math.max(longestStreak, tempStreak);
        } else {
          tempStreak = 0;
        }
      }

      const eventsByDomain = allEvents.reduce((acc: any, event: any) => {
        acc[event.domain] = (acc[event.domain] || 0) + 1;
        return acc;
      }, {});

      const studyEvents = allEvents.filter((e: any) => e.domain === 'study');
      const totalStudyHours = studyEvents.reduce((sum: number, e: any) => {
        const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        return sum + (data.hoursStudied || 0);
      }, 0);

      const readingEvents = allEvents.filter((e: any) => 
        e.domain === 'reading' && e.eventType === 'reading_session'
      );
      const totalPages = readingEvents.reduce((sum: number, e: any) => {
        const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        return sum + (data.pagesRead || 0);
      }, 0);

      setStats({
        currentStreak,
        longestStreak,
        totalDays: allDays.length,
        completedDays: allDays.filter((d: any) => d.completed).length,
        eventsByDomain,
        totalStudyHours,
        totalPages
      });
    } catch (error) {
      console.error('Error loading stats:', error);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading || !stats) {
    return (
      <div className="ice-screen">
        <div className="container">
          <h2 className="ice-text">Loading...</h2>
        </div>
      </div>
    );
  }

  return (
    <div className="ice-screen">
      <div className="container">
        
        <div className="page-header">
          <div className="eyebrow">Who you are becoming</div>
          <h1>Your Identity</h1>
        </div>

        {identity && !editing && (
          <div className="card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
              <h2 style={{ marginBottom: 'var(--space-sm)' }}>{identity.name}</h2>
              <button className="btn btn-ice" onClick={startEditing}>Edit</button>
            </div>
            <p style={{ color: 'var(--text)', fontSize: 17, whiteSpace: 'pre-wrap' }}>{identity.statement}</p>
            {identity.principles && (
              <>
                <div className="section-title" style={{ marginTop: 'var(--space-md)' }}>Principles</div>
                <p style={{ whiteSpace: 'pre-wrap' }}>{identity.principles}</p>
              </>
            )}
          </div>
        )}

        {identity && editing && (
          <div className="card form-grid" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)', maxWidth: 720 }}>
            <label>Identity name
              <input type="text" className="input" autoFocus value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="e.g., The Builder" />
            </label>
            <label>Identity statement
              <textarea className="input" rows={4} value={draft.statement} onChange={e => setDraft({ ...draft, statement: e.target.value })} placeholder="I am someone who..." />
            </label>
            <label>Principles (optional)
              <textarea className="input" rows={4} value={draft.principles} onChange={e => setDraft({ ...draft, principles: e.target.value })} placeholder="Core principles that guide this identity..." />
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-fire" onClick={saveIdentity} disabled={saving}>{saving ? 'Saving…' : 'Save identity'}</button>
              <button className="btn btn-ice" onClick={() => setDraft({ name: '', statement: '', principles: '' })}>Clear all fields</button>
              <button className="btn btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-faint)' }}>Your streak, start date and logged history are not affected.</p>
          </div>
        )}

        <div style={{ 
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
          gap: 'var(--space-md)',
          marginBottom: 'var(--space-xl)'
        }}>
          <div style={{ 
            background: 'rgba(255, 69, 0, 0.1)',
            border: '2px solid var(--ember)',
            padding: 'var(--space-lg)',
            textAlign: 'center'
          }}>
            <p style={{ color: 'var(--frost)', fontSize: '14px', marginBottom: 'var(--space-sm)' }}>
              CURRENT STREAK
            </p>
            <h2 className="fire-text" style={{ fontSize: '64px', lineHeight: '1' }}>
              {stats.currentStreak}
            </h2>
            <p style={{ color: 'var(--gray-light)', fontSize: '12px' }}>days</p>
          </div>

          <div style={{ 
            background: 'rgba(255, 107, 0, 0.1)',
            border: '2px solid var(--molten)',
            padding: 'var(--space-lg)',
            textAlign: 'center'
          }}>
            <p style={{ color: 'var(--frost)', fontSize: '14px', marginBottom: 'var(--space-sm)' }}>
              LONGEST STREAK
            </p>
            <h2 style={{ 
              color: 'var(--molten)', 
              fontFamily: 'var(--font-display)', 
              fontSize: '64px', 
              lineHeight: '1' 
            }}>
              {stats.longestStreak}
            </h2>
            <p style={{ color: 'var(--gray-light)', fontSize: '12px' }}>days</p>
          </div>

          <div style={{ 
            background: 'rgba(10, 42, 74, 0.4)',
            border: '2px solid var(--steel)',
            padding: 'var(--space-lg)',
            textAlign: 'center'
          }}>
            <p style={{ color: 'var(--frost)', fontSize: '14px', marginBottom: 'var(--space-sm)' }}>
              COMPLETION RATE
            </p>
            <h2 className="ice-text" style={{ fontSize: '64px', lineHeight: '1' }}>
              {Math.round((stats.completedDays / stats.totalDays) * 100) || 0}%
            </h2>
            <p style={{ color: 'var(--gray-light)', fontSize: '12px' }}>
              {stats.completedDays} / {stats.totalDays} days
            </p>
          </div>
        </div>

        <div style={{ 
          background: 'rgba(255, 255, 255, 0.05)',
          border: '2px solid var(--gray-dark)',
          padding: 'var(--space-xl)'
        }}>
          <h3 className="fire-text" style={{ fontSize: '32px', marginBottom: 'var(--space-lg)' }}>
            LIFETIME TOTALS
          </h3>

          <div style={{ 
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 'var(--space-md)'
          }}>
            <div style={{ padding: 'var(--space-md)', background: 'rgba(255, 255, 255, 0.03)' }}>
              <p style={{ color: 'var(--ember)', fontFamily: 'var(--font-display)', fontSize: '16px' }}>
                READING SESSIONS
              </p>
              <h3 style={{ color: 'var(--frost)', fontSize: '32px', fontFamily: 'var(--font-display)' }}>
                {stats.eventsByDomain.reading || 0}
              </h3>
              <p style={{ color: 'var(--gray-light)', fontSize: '14px' }}>
                {stats.totalPages} pages total
              </p>
            </div>

            <div style={{ padding: 'var(--space-md)', background: 'rgba(255, 255, 255, 0.03)' }}>
              <p style={{ color: 'var(--molten)', fontFamily: 'var(--font-display)', fontSize: '16px' }}>
                WORKOUTS
              </p>
              <h3 style={{ color: 'var(--frost)', fontSize: '32px', fontFamily: 'var(--font-display)' }}>
                {stats.eventsByDomain.fitness || 0}
              </h3>
            </div>

            <div style={{ padding: 'var(--space-md)', background: 'rgba(255, 255, 255, 0.03)' }}>
              <p style={{ color: 'var(--steel)', fontFamily: 'var(--font-display)', fontSize: '16px' }}>
                STUDY SESSIONS
              </p>
              <h3 style={{ color: 'var(--frost)', fontSize: '32px', fontFamily: 'var(--font-display)' }}>
                {stats.eventsByDomain.study || 0}
              </h3>
              <p style={{ color: 'var(--gray-light)', fontSize: '14px' }}>
                {stats.totalStudyHours.toFixed(1)} hours total
              </p>
            </div>

            <div style={{ padding: 'var(--space-md)', background: 'rgba(255, 255, 255, 0.03)' }}>
              <p style={{ color: 'var(--frost)', fontFamily: 'var(--font-display)', fontSize: '16px' }}>
                SPANISH PRACTICE
              </p>
              <h3 style={{ color: 'var(--frost)', fontSize: '32px', fontFamily: 'var(--font-display)' }}>
                {stats.eventsByDomain.spanish || 0}
              </h3>
            </div>

            <div style={{ padding: 'var(--space-md)', background: 'rgba(255, 255, 255, 0.03)' }}>
              <p style={{ color: 'var(--flame)', fontFamily: 'var(--font-display)', fontSize: '16px' }}>
                SPEAKING PRACTICE
              </p>
              <h3 style={{ color: 'var(--frost)', fontSize: '32px', fontFamily: 'var(--font-display)' }}>
                {stats.eventsByDomain.speaking || 0}
              </h3>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
