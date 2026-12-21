import { useState, useCallback } from 'react';
import { NotebookText, RefreshCw } from 'lucide-react';
import { useForgeStore } from '../../../store/useForgeStore';
import { BackButton } from '../../ui/BackButton';

type PromptKind = 'analytical' | 'creative';
type PromptFilter = 'mix' | PromptKind;

interface ReflectionPrompt {
  kind: PromptKind;
  text: string;
}

const REFLECTION_PROMPTS: ReflectionPrompt[] = [
  // Analytical — first principles, mental models, systems & root causes
  {
    kind: 'analytical',
    text: "Pick a belief you hold strongly in your work or life and steelman the sharpest possible argument against it.",
  },
  {
    kind: 'analytical',
    text: "Invert a problem currently on your mind: what would guarantee failure, and where are you drifting toward those conditions?",
  },
  {
    kind: 'analytical',
    text: "Where might you be treating a symptom instead of the root cause, and what second-order effect are you overlooking?",
  },
  {
    kind: 'analytical',
    text: "What assumption is baked into how you work or study right now that you have never tested from first principles?",
  },
  {
    kind: 'analytical',
    text: "Take two unrelated ideas you recently read or studied. What hidden structural pattern or mechanism connects them?",
  },
  {
    kind: 'analytical',
    text: "If an outside systems analyst audited how you spend your peak cognitive hours, what bottleneck would they point to first?",
  },
  {
    kind: 'analytical',
    text: "What widely accepted idea in your field or circle do you suspect will look naive in five years, and what is your reasoning?",
  },
  {
    kind: 'analytical',
    text: "Choose a concept you think you understand well and probe its edge cases—where does the mental model break down?",
  },
  {
    kind: 'analytical',
    text: "What implicit trade-off are you making right now without having chosen it deliberately?",
  },
  {
    kind: 'analytical',
    text: "Which single variable in your current goals carries the highest leverage if improved by 10%, and why aren't you attacking it directly?",
  },
  {
    kind: 'analytical',
    text: "Examine a recurring point of friction in your life: is it a willpower issue, an incentives issue, or an architecture issue?",
  },
  {
    kind: 'analytical',
    text: "What important signal might you be ignoring because you're optimizing for something easier to measure?",
  },

  // Creative — analogies, counterfactuals, synthesis & original framing
  {
    kind: 'creative',
    text: "Invent an unexpected metaphor from physics, biology, or architecture to describe a problem or project on your mind.",
  },
  {
    kind: 'creative',
    text: "If you had to solve your biggest current challenge with zero budget and half the time, what unconventional approach would you invent?",
  },
  {
    kind: 'creative',
    text: "Fuse two concepts from completely different domains you encountered recently into one original hypothesis, product, or experiment.",
  },
  {
    kind: 'creative',
    text: "Imagine yourself ten years from now reading this entry—what bold, slightly strange experiment would they wish you had tried?",
  },
  {
    kind: 'creative',
    text: "Take something ordinary you noticed recently and ask three 'what if' questions until it turns into an interesting premise.",
  },
  {
    kind: 'creative',
    text: "If you had 48 hours to build a tiny tool, essay, or artifact purely out of curiosity, what would it be and why?",
  },
  {
    kind: 'creative',
    text: "Flip a rule or best practice you usually obey into its exact opposite. Under what conditions does the opposite win?",
  },
  {
    kind: 'creative',
    text: "Write a sharp opening paragraph for an essay or story inspired by an observation, tension, or question lingering in your head.",
  },
  {
    kind: 'creative',
    text: "What question are you carrying that resists a neat answer—and what are three radically different ways to reframe it?",
  },
  {
    kind: 'creative',
    text: "Explain what you're building or learning right now to a curious thinker from 200 years ago. What would thrill them, and what would baffle them?",
  },
  {
    kind: 'creative',
    text: "Steal one creative constraint or ritual from a scientist, writer, or builder you admire. How would you adapt it to your own craft?",
  },
  {
    kind: 'creative',
    text: "Sketch an unpolished, half-formed idea that feels slightly too ambitious or unusual to say out loud yet.",
  },
];

function drawPrompts(filter: PromptFilter): ReflectionPrompt[] {
  const pick = (pool: ReflectionPrompt[], n: number) =>
    [...pool].sort(() => 0.5 - Math.random()).slice(0, n);

  if (filter === 'mix') {
    const analytical = pick(REFLECTION_PROMPTS.filter(p => p.kind === 'analytical'), 2);
    const creative = pick(REFLECTION_PROMPTS.filter(p => p.kind === 'creative'), 2);
    // Interleave analytical & creative
    return [analytical[0], creative[0], analytical[1], creative[1]].filter(Boolean);
  }
  return pick(REFLECTION_PROMPTS.filter(p => p.kind === filter), 3);
}

export function ReflectionScreen() {
  const { currentDay, saveReflection, setScreen, showToast } = useForgeStore();
  const [draft, setDraft] = useState<string | null>(null);
  const [promptFilter, setPromptFilter] = useState<PromptFilter>('mix');
  const [selectedPrompts, setSelectedPrompts] = useState<ReflectionPrompt[]>(() => drawPrompts('mix'));

  const reflection = draft ?? currentDay?.reflection ?? '';

  const refreshPrompts = useCallback((mode: PromptFilter = promptFilter) => {
    setSelectedPrompts(drawPrompts(mode));
  }, [promptFilter]);

  const handleFilterChange = (mode: PromptFilter) => {
    setPromptFilter(mode);
    refreshPrompts(mode);
  };

  const insertPrompt = (prompt: ReflectionPrompt) => {
    const trimmed = reflection.trimEnd();
    setDraft(trimmed ? `${trimmed}\n\n${prompt.text}\n` : `${prompt.text}\n`);
  };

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

  return (
    <div className="container screen-fade">
      <BackButton />

      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">Daily task</div>
          <h1 style={{ marginBottom: 4 }}>Journal</h1>
          <p style={{ margin: 0 }}>Think sharply, explore ideas, and synthesize creatively</p>
        </div>
        <button className="btn btn-ice" onClick={() => setScreen('journal')}>
          <NotebookText size={16} /> Past entries
        </button>
      </div>

      {/* Thinking Prompts */}
      <div
        className="card"
        style={{
          background: 'radial-gradient(500px 160px at 0% 0%, var(--cool-soft), transparent 70%), var(--surface)',
          borderColor: 'rgba(110, 168, 255, 0.28)',
          marginBottom: 'var(--space-md)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 'var(--space-sm)' }}>
          <div>
            <h3 style={{ marginBottom: 2 }}>Thinking prompts</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-faint)' }}>
              Click any prompt to drop it into your entry
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="chips">
              {([
                ['mix', 'Mix'],
                ['analytical', 'Analytical'],
                ['creative', 'Creative'],
              ] as const).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  className={`chip ${promptFilter === mode ? 'on' : ''}`}
                  onClick={() => handleFilterChange(mode)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button onClick={() => refreshPrompts()} className="btn btn-ice btn-sm">
              <RefreshCw size={14} /> New prompts
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gap: 8, marginTop: 'var(--space-sm)' }}>
          {selectedPrompts.map((prompt, idx) => (
            <button
              key={`${idx}-${prompt.text}`}
              type="button"
              onClick={() => insertPrompt(prompt)}
              className="card-interactive"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 12,
                textAlign: 'left',
                padding: '12px 14px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
                font: 'inherit',
                fontSize: 14.5,
                lineHeight: 1.55,
                cursor: 'pointer',
              }}
            >
              <span
                className={`badge ${prompt.kind === 'analytical' ? 'badge-cool' : 'badge-wish'}`}
                style={{ flexShrink: 0, marginTop: 2, textTransform: 'capitalize' }}
              >
                {prompt.kind}
              </span>
              <span>{prompt.text}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Reflection Form */}
      <div className="card" style={{ display: 'grid', gap: 12, marginBottom: 'var(--space-md)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>Today's entry</h3>
          <span style={{ color: 'var(--text-faint)', fontSize: 13 }}>
            {reflection.trim().split(/\s+/).filter(w => w.length > 0).length} words
          </span>
        </div>

        <textarea
          className="input input-ice"
          value={reflection}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Pick a prompt above, dissect an idea, or sketch something new..."
          rows={14}
          style={{
            resize: 'vertical',
            minHeight: '280px',
            fontSize: '15.5px',
            lineHeight: '1.65',
          }}
        />

        <button onClick={handleSave} className="btn btn-fire" style={{ width: '100%', padding: 13 }}>
          Save Reflection
        </button>
      </div>
    </div>
  );
}
