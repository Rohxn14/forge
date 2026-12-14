import { useState, useEffect } from 'react';
import { useForgeStore } from '../../../store/useForgeStore';
import { speakingDomain, SPEAKING_SKILLS } from '../../../domains/speaking';
import '../../../styles/theme.css';

export function SpeakingScreen() {
  const [currentSkill, setCurrentSkill] = useState<typeof SPEAKING_SKILLS[0] | null>(null);
  const [progress, setProgress] = useState<{ completed: number; required: number }>({ completed: 0, required: 5 });
  const [currentTopic, setCurrentTopic] = useState<string | null>(null);
  const [topicLevel, setTopicLevel] = useState<{ difficulty: number; label: string } | null>(null);
  const [showSelfCheck, setShowSelfCheck] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const { completeTask, setScreen, showToast } = useForgeStore();

  useEffect(() => {
    loadSkill();
  }, []);

  const loadSkill = async () => {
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
  };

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
      <div className="fire-screen">
        <div className="container">
          <h2 className="fire-text">Loading...</h2>
        </div>
      </div>
    );
  }

  const skillIndex = SPEAKING_SKILLS.findIndex(s => s.id === currentSkill.id);
  const isLastSkill = skillIndex === SPEAKING_SKILLS.length - 1;

  return (
    <div className="fire-screen">
      <div className="container">
        
        <div style={{ marginBottom: 'var(--space-xl)' }}>
          <button 
            onClick={() => setScreen('home')}
            className="btn btn-ice"
            style={{ marginBottom: 'var(--space-md)', padding: 'var(--space-sm) var(--space-md)' }}
          >
            ← Back
          </button>
          
          <h1 className="fire-text" style={{ fontSize: '72px' }}>
            SPEAK
          </h1>
          <p style={{ color: 'var(--frost)', fontSize: '18px' }}>
            Build speaking skills progressively
          </p>
        </div>

        {/* Skill Overview */}
        <div style={{
          background: 'rgba(255, 69, 0, 0.05)',
          border: '2px solid var(--ember)',
          padding: 'var(--space-lg)',
          marginBottom: 'var(--space-xl)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ flex: 1 }}>
              <p style={{ color: 'var(--ember)', fontSize: '14px', textTransform: 'uppercase', letterSpacing: '2px', marginBottom: 'var(--space-xs)' }}>
                {skillIndex > 0 ? `Skill ${skillIndex + 1} of ${SPEAKING_SKILLS.length}` : 'Current Skill'}
              </p>
              <h2 className="fire-text" style={{ fontSize: '36px', marginBottom: 'var(--space-xs)' }}>
                {currentSkill.name}
              </h2>
              <p style={{ color: 'var(--frost)', fontSize: '16px', marginBottom: 'var(--space-sm)' }}>
                {currentSkill.description}
              </p>
            </div>
            <div style={{
              background: 'rgba(255, 69, 0, 0.15)',
              border: '2px solid var(--ember)',
              padding: 'var(--space-md)',
              textAlign: 'center',
              minWidth: '120px'
            }}>
              <p style={{ color: 'var(--frost)', fontSize: '12px', marginBottom: 'var(--space-xs)' }}>PROGRESS</p>
              <h3 className="fire-text" style={{ fontSize: '36px', lineHeight: '1' }}>
                {progress.completed}
              </h3>
              <p style={{ color: 'var(--gray-light)', fontSize: '12px' }}>/ {progress.required}</p>
            </div>
          </div>
        </div>

        {/* Framework */}
        {!currentTopic && !showSelfCheck && (
          <div style={{
            background: 'rgba(168, 216, 234, 0.05)',
            border: '2px solid var(--steel)',
            padding: 'var(--space-xl)',
            marginBottom: 'var(--space-xl)'
          }}>
            <h3 className="ice-text" style={{ fontSize: '22px', marginBottom: 'var(--space-md)' }}>
              FRAMEWORK
            </h3>
            <p style={{ color: 'var(--frost)', fontSize: '18px', lineHeight: '1.6', marginBottom: 'var(--space-lg)' }}>
              {currentSkill.framework}
            </p>

            <h3 className="ice-text" style={{ fontSize: '22px', marginBottom: 'var(--space-md)' }}>
              TODAY'S TOPIC
            </h3>
            <div style={{ marginBottom: 'var(--space-lg)' }}>
              {currentSkill.topics.map((topic, idx) => (
                <div key={idx} style={{
                  padding: 'var(--space-md)',
                  background: 'rgba(0,0,0,0.2)',
                  border: '1px solid var(--gray-dark)',
                  marginBottom: 'var(--space-sm)',
                  color: 'var(--frost)',
                  fontSize: '16px'
                }}>
                  • {topic}
                </div>
              ))}
            </div>

            <button onClick={handleGenerateTopic} className="btn btn-fire" style={{ width: '100%', fontSize: '18px' }}>
              Generate Random Topic
            </button>
          </div>
        )}

        {/* Topic Display */}
        {currentTopic && !showSelfCheck && (
          <div style={{
            background: 'rgba(255, 255, 255, 0.05)',
            border: '2px solid var(--gray-dark)',
            padding: 'var(--space-xl)'
          }}>
            <div style={{
              background: 'rgba(255, 69, 0, 0.1)',
              border: '2px solid var(--ember)',
              padding: 'var(--space-lg)',
              marginBottom: 'var(--space-lg)',
              textAlign: 'center'
            }}>
              <p style={{
                color: 'var(--ember)',
                fontSize: '14px',
                textTransform: 'uppercase',
                letterSpacing: '2px',
                marginBottom: 'var(--space-sm)'
              }}>
                Your Topic{topicLevel ? ` · Level ${topicLevel.difficulty}: ${topicLevel.label}` : ''}
              </p>
              <h2 style={{
                color: 'var(--ember)',
                fontSize: '28px',
                fontFamily: 'var(--font-display)',
                letterSpacing: '1px'
              }}>
                {currentTopic}
              </h2>
            </div>

            <div style={{ marginBottom: 'var(--space-lg)' }}>
              <h4 className="ice-text" style={{ fontSize: '18px', marginBottom: 'var(--space-sm)' }}>
                USE THIS FRAMEWORK
              </h4>
              <p style={{ color: 'var(--frost)', fontSize: '16px', lineHeight: '1.6', padding: 'var(--space-md)', background: 'rgba(168, 216, 234, 0.05)', border: '1px solid var(--steel)' }}>
                {currentSkill.framework}
              </p>
            </div>

            <div style={{ display: 'flex', gap: 'var(--space-md)' }}>
              <button onClick={handleComplete} className="btn btn-fire" style={{ flex: 1 }}>
                Mark Complete
              </button>
              <button onClick={handleGenerateTopic} className="btn btn-ice" style={{ flex: 1 }}>
                New Topic
              </button>
            </div>
          </div>
        )}

        {/* Self-Check */}
        {showSelfCheck && (
          <div style={{
            background: 'rgba(168, 216, 234, 0.05)',
            border: '2px solid var(--steel)',
            padding: 'var(--space-xl)'
          }}>
            <h3 className="ice-text" style={{ fontSize: '24px', marginBottom: 'var(--space-md)' }}>
              SELF-CHECK
            </h3>
            <p style={{ color: 'var(--frost)', marginBottom: 'var(--space-lg)' }}>
              Reflect on how you did:
            </p>
            <div style={{ marginBottom: 'var(--space-lg)' }}>
              {currentSkill.selfCheck.map((question, idx) => (
                <div key={idx} style={{
                  padding: 'var(--space-md)',
                  background: 'rgba(0,0,0,0.2)',
                  border: '1px solid var(--gray-dark)',
                  marginBottom: 'var(--space-sm)',
                  color: 'var(--frost)',
                  fontSize: '16px',
                  lineHeight: '1.5'
                }}>
                  {idx + 1}. {question}
                </div>
              ))}
            </div>

            {progress.completed >= progress.required && !isLastSkill && (
              <div style={{
                padding: 'var(--space-md)',
                background: 'rgba(255, 69, 0, 0.1)',
                border: '2px solid var(--ember)',
                marginBottom: 'var(--space-lg)',
                textAlign: 'center'
              }}>
                <p className="fire-text" style={{ fontSize: '22px', fontWeight: 'bold' }}>
                  🎉 SKILL UNLOCKED!
                </p>
                <p style={{ color: 'var(--frost)', fontSize: '16px' }}>
                  You've completed {currentSkill.name}. Next: {SPEAKING_SKILLS[skillIndex + 1].name}
                </p>
              </div>
            )}

            {isLastSkill && progress.completed >= progress.required && (
              <div style={{
                padding: 'var(--space-md)',
                background: 'rgba(255, 215, 0, 0.1)',
                border: '2px solid gold',
                marginBottom: 'var(--space-lg)',
                textAlign: 'center'
              }}>
                <p className="fire-text" style={{ fontSize: '22px', fontWeight: 'bold' }}>
                  🏆 ALL SKILLS MASTERED!
                </p>
                <p style={{ color: 'var(--frost)', fontSize: '16px' }}>
                  You've completed all speaking skills. Keep practicing to maintain mastery.
                </p>
              </div>
            )}

            <button onClick={handleDone} className="btn btn-fire" style={{ width: '100%' }}>
              Done
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
