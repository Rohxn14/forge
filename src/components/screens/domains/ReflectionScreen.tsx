import { useState, useEffect } from 'react';
import { NotebookText } from 'lucide-react';
import { useForgeStore } from '../../../store/useForgeStore';
import '../../../styles/theme.css';

const REFLECTION_PROMPTS = [
  // Honesty about the day
  "Where did I choose comfort over growth today, and what did it cost me?",
  "What excuse did I use today? Was it actually true?",
  "What did I say yes to today that I should have said no to?",
  "Which moment today would I replay if I could, and what would I do differently?",
  "What small promise to myself did I keep or break today?",
  "What did fear stop me from doing today?",

  // Attention and energy
  "Where did my attention go today, and did I choose it?",
  "Where did I spend energy on something I can't control?",
  "When did I feel most like myself today, and what was I doing?",
  "If I lived today on repeat for a year, where would I end up?",

  // Thinking
  "What's a belief I held strongly that I've changed my mind about recently?",
  "What did I learn today that I'd have been wrong about yesterday?",
  "If I had to teach someone the most important thing I learned this week, what would it be?",
  "What problem am I solving the hard way because I haven't stopped to think?",

  // Character
  "What would I do differently if no one was watching?",
  "What am I avoiding that I know I need to face?",
  "What am I pretending not to know?",
  "What feedback have I received that I'm resisting? Why?",
  "Whose opinion am I giving too much weight to right now?",

  // Perspective
  "What struggle today will seem trivial in a year?",
  "What would I tell a friend who lived exactly my day?",
  "What would the person I'm becoming think of how I spent my evening?",
];

export function ReflectionScreen() {
  const [reflection, setReflection] = useState('');
  const [selectedPrompts, setSelectedPrompts] = useState<string[]>([]);
  const { currentDay, saveReflection, setScreen, showToast } = useForgeStore();

  useEffect(() => {
    if (currentDay?.reflection) {
      setReflection(currentDay.reflection);
    }
    // Randomly select 3 prompts
    const shuffled = [...REFLECTION_PROMPTS].sort(() => 0.5 - Math.random());
    setSelectedPrompts(shuffled.slice(0, 3));
  }, [currentDay]);

  const handleSave = async () => {
    if (!reflection.trim()) {
      showToast('Please write a reflection before saving', 'error');
      return;
    }

    try {
      await saveReflection(reflection);
      showToast('Reflection saved');
      setTimeout(() => setScreen('home'), 1000);
    } catch (error) {
      console.error('Error saving reflection:', error);
      showToast('Failed to save reflection', 'error');
    }
  };

  const refreshPrompts = () => {
    const shuffled = [...REFLECTION_PROMPTS].sort(() => 0.5 - Math.random());
    setSelectedPrompts(shuffled.slice(0, 3));
  };

  return (
    <div className="ice-screen">
      <div className="container">
        
        {/* Header */}
        <div style={{ marginBottom: 'var(--space-xl)' }}>
          <button 
            onClick={() => setScreen('home')}
            className="btn btn-fire"
            style={{ marginBottom: 'var(--space-md)', padding: 'var(--space-sm) var(--space-md)' }}
          >
            ← Back
          </button>
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
            <div>
              <h1 className="ice-text" style={{ fontSize: '72px' }}>
                JOURNAL
              </h1>
              <p style={{ color: 'var(--frost)', fontSize: '18px' }}>
                Reflect deeply on your day and life
              </p>
            </div>
            <button className="btn btn-ice" onClick={() => setScreen('journal')}>
              <NotebookText size={16} /> Past entries
            </button>
          </div>
        </div>

        {/* Reflection Prompts */}
        <div style={{ 
          background: 'rgba(10, 42, 74, 0.4)',
          border: '2px solid var(--steel)',
          padding: 'var(--space-lg)',
          marginBottom: 'var(--space-xl)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-md)' }}>
            <h3 className="ice-text" style={{ fontSize: '20px' }}>
              REFLECTION PROMPTS
            </h3>
            <button 
              onClick={refreshPrompts}
              className="btn btn-ice"
              style={{ padding: 'var(--space-xs) var(--space-sm)', fontSize: '14px' }}
            >
              ↻ New Prompts
            </button>
          </div>
          <ul style={{ 
            color: 'var(--frost)',
            lineHeight: '2',
            paddingLeft: 'var(--space-lg)'
          }}>
            {selectedPrompts.map((prompt, idx) => (
              <li key={idx} style={{ marginBottom: 'var(--space-sm)' }}>
                {prompt}
              </li>
            ))}
          </ul>
        </div>

        {/* Reflection Form */}
        <div style={{ 
          background: 'rgba(10, 42, 74, 0.4)',
          border: '2px solid var(--steel)',
          padding: 'var(--space-xl)',
          marginBottom: 'var(--space-xl)'
        }}>
          <h3 className="ice-text" style={{ fontSize: '28px', marginBottom: 'var(--space-lg)' }}>
            TODAY'S REFLECTION
          </h3>

          <textarea
            className="input input-ice"
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
            placeholder="Write your thoughts here...&#10;&#10;Be honest. Be vulnerable. No one sees this but you."
            rows={15}
            style={{ 
              resize: 'vertical', 
              minHeight: '300px',
              fontSize: '16px',
              lineHeight: '1.6',
              fontFamily: 'var(--font-mono)'
            }}
          />

          <div style={{ 
            marginTop: 'var(--space-md)',
            color: 'var(--frost)',
            fontSize: '14px'
          }}>
            {reflection.trim().split(/\s+/).filter(w => w.length > 0).length} words
          </div>
        </div>

        <button 
          onClick={handleSave}
          className="btn btn-ice"
          style={{ 
            width: '100%',
            padding: 'var(--space-lg)',
            fontSize: '24px'
          }}
        >
          Save Reflection
        </button>

      </div>
    </div>
  );
}