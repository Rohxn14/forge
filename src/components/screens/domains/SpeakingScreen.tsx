import { useState, useEffect, useCallback } from 'react';
import { Check, RefreshCw, Sparkles } from 'lucide-react';
import { useForgeStore } from '../../../store/useForgeStore';
import { speakingDomain, SPEAKING_SKILLS } from '../../../domains/speaking';
import { BackButton } from '../../ui/BackButton';

export function SpeakingScreen() {
  const [currentSkill, setCurrentSkill] = useState<typeof SPEAKING_SKILLS[0] | null>(null);
  const [progress, setProgress] = useState<{ completed: number; required: number }>({ completed: 0, required: 5 });
  const [currentTopic, setCurrentTopic] = useState<string | null>(null);
  const [topicLevel, setTopicLevel] = useState<{ difficulty: number; label: string } | null>(null);
  const [showSelfCheck, setShowSelfCheck] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const { completeTask, setScreen, showToast } = useForgeStore();

  const loadSkill = useCallback(async () => {
    setIsLoading(true);
    try {
      const skill = await speakingDomain.getCurrentSkill();
      setCurrentSkill(skill);
      const p = await speakingDomain.getSkillProgress(skill.id);
      setProgress(p);
    } catch (error) {
      console.error('Error loading speaking skill:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSkill();
  }, [loadSkill]);

  const handleGenerateTopic = async () => {
    if (!currentSkill) return;
    try {
      const topic = await speakingDomain.suggestTopic(currentSkill.id, currentTopic);
      setCurrentTopic(topic.text);
      setTopicLevel({ difficulty: topic.difficulty, label: topic.label });
      setShowSelfCheck(false);
    } catch (error) {
      console.error('Error picking topic:', error);
      showToast('Could not pick a topic', 'error');
    }
  };

  const handleComplete = async () => {
    if (!currentSkill || !currentTopic) return;

    try {
      await speakingDomain.completeTopic(currentSkill.id, currentTopic);
      await completeTask('speak');
      showToast('Speaking practice completed! ✓');
      setShowSelfCheck(true);
    } catch (error) {
      console.error('Error completing topic:', error);
      showToast('Failed to complete topic', 'error');
    }
  };

  const handleDone = async () => {
    setCurrentTopic(null);
    setTopicLevel(null);
    setShowSelfCheck(false);
    await loadSkill();
    setTimeout(() => setScreen('home'), 500);
  };

  if (isLoading || !currentSkill) {
    return (
      <div className="container screen-fade">
        <p>Loading…</p>
      </div>
    );
  }

  const skillIndex = SPEAKING_SKILLS.findIndex(s => s.id === currentSkill.id);
  const isLastSkill = skillIndex === SPEAKING_SKILLS.length - 1;
  const pct = progress.required > 0 ? Math.min(100, Math.round((progress.completed / progress.required) * 100)) : 0;

  return (
    <div className="container screen-fade">
      <BackButton />

      <div className="page-header">
        <div className="eyebrow">Daily task</div>
        <h1 style={{ marginBottom: 4 }}>Speak</h1>
        <p style={{ margin: 0 }}>Build speaking skills progressively</p>
      </div>

      {/* Skill Overview */}
      <div
        className="card"
        style={{
          marginBottom: 'var(--space-md)',
          background: 'radial-gradient(500px 160px at 0% 0%, var(--accent-soft), transparent 70%), var(--surface)',
          borderColor: 'var(--accent-ring)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div className="eyebrow" style={{ marginBottom: 4, color: 'var(--accent)', fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              {skillIndex > 0 ? `Skill ${skillIndex + 1} of ${SPEAKING_SKILLS.length}` : `Skill 1 of ${SPEAKING_SKILLS.length}`}
            </div>
            <h2 style={{ marginBottom: 4 }}>{currentSkill.name}</h2>
            <p style={{ margin: 0 }}>{currentSkill.description}</p>
          </div>

          <div className="card stat-tile" style={{ minWidth: 128, textAlign: 'center', padding: '12px 18px', background: 'var(--bg-elevated)' }}>
            <div className="stat-label">Progress</div>
            <div className="stat-value" style={{ color: 'var(--accent)' }}>
              {progress.completed}<small style={{ fontSize: 15, color: 'var(--text-faint)' }}> / {progress.required}</small>
            </div>
            <div style={{ height: 4, background: 'var(--border)', borderRadius: 99, overflow: 'hidden', marginTop: 6 }}>
              <div style={{ width: `${pct}%`, height: '100%', background: 'var(--accent)', borderRadius: 99 }} />
            </div>
          </div>
        </div>
      </div>

      {/* Framework + Sample Topics */}
      {!currentTopic && !showSelfCheck && (
        <div className="card" style={{ display: 'grid', gap: 'var(--space-md)' }}>
          <div>
            <div className="section-title" style={{ marginTop: 0 }}>Framework</div>
            <p style={{ margin: 0, color: 'var(--text)', fontSize: 16 }}>{currentSkill.framework}</p>
          </div>

          <div>
            <div className="section-title" style={{ marginTop: 0 }}>Example topics</div>
            <div style={{ display: 'grid', gap: 8 }}>
              {currentSkill.topics.map((topic, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    color: 'var(--text-muted)',
                    fontSize: 14.5,
                  }}
                >
                  {topic}
                </div>
              ))}
            </div>
          </div>

          <button onClick={handleGenerateTopic} className="btn btn-fire" style={{ width: '100%', padding: 13 }}>
            <Sparkles size={16} /> Generate Random Topic
          </button>
        </div>
      )}

      {/* Active Topic */}
      {currentTopic && !showSelfCheck && (
        <div className="card" style={{ display: 'grid', gap: 'var(--space-md)' }}>
          <div
            style={{
              padding: 'var(--space-lg)',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--accent-soft)',
              border: '1px solid var(--accent-ring)',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--accent)', marginBottom: 8 }}>
              Your Topic{topicLevel ? ` · Level ${topicLevel.difficulty}: ${topicLevel.label}` : ''}
            </div>
            <h2 style={{ margin: 0 }}>{currentTopic}</h2>
          </div>

          <div>
            <div className="section-title" style={{ marginTop: 0 }}>Use this framework</div>
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--cool-soft)',
                border: '1px solid rgba(110, 168, 255, 0.3)',
                color: 'var(--text)',
                fontSize: 15,
              }}
            >
              {currentSkill.framework}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button onClick={handleComplete} className="btn btn-fire" style={{ flex: 1 }}>
              <Check size={16} /> Mark Complete
            </button>
            <button onClick={handleGenerateTopic} className="btn btn-ice" style={{ flex: 1 }}>
              <RefreshCw size={15} /> New Topic
            </button>
          </div>
        </div>
      )}

      {/* Self-Check */}
      {showSelfCheck && (
        <div className="card" style={{ display: 'grid', gap: 'var(--space-md)' }}>
          <div>
            <h3 style={{ marginBottom: 4 }}>Self-check</h3>
            <p style={{ margin: 0 }}>Reflect briefly on how your delivery felt:</p>
          </div>

          <div style={{ display: 'grid', gap: 8 }}>
            {currentSkill.selfCheck.map((question, idx) => (
              <div
                key={idx}
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  color: 'var(--text)',
                  fontSize: 15,
                }}
              >
                {idx + 1}. {question}
              </div>
            ))}
          </div>

          {progress.completed >= progress.required && !isLastSkill && (
            <div className="banner-complete" style={{ marginBottom: 0, justifyContent: 'center', textAlign: 'center', flexDirection: 'column', gap: 4 }}>
              <strong>Skill unlocked</strong>
              <span style={{ fontWeight: 400, fontSize: 14 }}>
                You've completed {currentSkill.name}. Next: {SPEAKING_SKILLS[skillIndex + 1].name}
              </span>
            </div>
          )}

          {isLastSkill && progress.completed >= progress.required && (
            <div className="banner-complete" style={{ marginBottom: 0, justifyContent: 'center', textAlign: 'center', flexDirection: 'column', gap: 4 }}>
              <strong>All skills mastered</strong>
              <span style={{ fontWeight: 400, fontSize: 14 }}>
                You've completed all speaking skills. Keep practicing to stay sharp.
              </span>
            </div>
          )}

          <button onClick={handleDone} className="btn btn-fire" style={{ width: '100%', padding: 13 }}>
            Done
          </button>
        </div>
      )}
    </div>
  );
}
