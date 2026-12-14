import { api } from '../api/client';
import { DIFFICULTY_LABELS, pickTopic, targetDifficulty } from '../data/topics';
import type { TopicSkill } from '../data/topics';

export const SPEAKING_SKILLS = [
  {
    id: 'clarity',
    name: 'Clarity & Structure',
    completionsRequired: 5,
    description: 'Speak clearly with organized thoughts',
    framework: 'One main point + 3 supporting details',
    selfCheck: [
      'Did you stay on topic?',
      'Did you have a clear structure?',
      'Did you minimize filler words?'
    ],
    topics: [
      'Explain what you studied today to a beginner',
      'Describe your ideal daily routine',
      'Summarize a book you recently read'
    ]
  },
  {
    id: 'argumentation',
    name: 'Argumentation',
    completionsRequired: 5,
    description: 'Make clear, logical arguments',
    framework: 'PREP: Point → Reason → Example → Point',
    selfCheck: [
      'Did you state your position clearly?',
      'Did you give a specific reason?',
      'Did you use a concrete example?'
    ],
    topics: [
      'Argue for or against remote work',
      'Should everyone learn to code? Defend your position',
      'Is social media net positive or negative?'
    ]
  },
  {
    id: 'storytelling',
    name: 'Storytelling',
    completionsRequired: 5,
    description: 'Tell compelling, structured stories',
    framework: 'Setup → Conflict → Resolution → Lesson',
    selfCheck: [
      'Did you create tension or conflict?',
      'Was there a clear resolution?',
      'Did you extract a lesson or insight?'
    ],
    topics: [
      'Tell the story of a challenge you overcame',
      'Describe a moment that changed your perspective',
      'Tell the story of why you\'re learning AI'
    ]
  },
  {
    id: 'persuasion',
    name: 'Persuasion',
    completionsRequired: 5,
    description: 'Convince and inspire others',
    framework: 'Problem → Solution → Proof → Call to Action',
    selfCheck: [
      'Did you clearly identify a problem?',
      'Was your solution specific and credible?',
      'Did you end with a clear call to action?'
    ],
    topics: [
      'Pitch your Forge app to a potential user',
      'Convince someone to start learning ML',
      'Sell your skills to a potential employer'
    ]
  }
];

export const speakingDomain = {
  async getCompletions(skillId?: string): Promise<any[]> {
    const allEvents = await api.getEvents('speaking');
    const completions = allEvents.filter((e: any) => e.eventType === 'topic_completed');
    
    if (skillId) {
      return completions.filter((e: any) => {
        const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        return data.skillId === skillId;
      });
    }
    return completions;
  },

  async getCurrentSkill(): Promise<typeof SPEAKING_SKILLS[0]> {
    const logs = await this.getCompletions();
    
    for (const skill of SPEAKING_SKILLS) {
      const skillCompletions = logs.filter((log: any) => {
        const data = typeof log.data === 'string' ? JSON.parse(log.data) : log.data;
        return data.skillId === skill.id;
      });
      
      if (skillCompletions.length < skill.completionsRequired) {
        return skill;
      }
    }
    
    return SPEAKING_SKILLS[SPEAKING_SKILLS.length - 1];
  },

  async getSkillProgress(skillId: string): Promise<{ completed: number; required: number }> {
    const skill = SPEAKING_SKILLS.find(s => s.id === skillId);
    if (!skill) return { completed: 0, required: 0 };
    
    const completions = await this.getCompletions(skillId);
    return { completed: completions.length, required: skill.completionsRequired };
  },

  /** A random topic for the skill, at a difficulty that rises with total completed topics. */
  async suggestTopic(skillId: string, exclude?: string | null): Promise<{ text: string; difficulty: number; label: string }> {
    const completions = await this.getCompletions();
    const done = completions.map((e: any) => (typeof e.data === 'string' ? JSON.parse(e.data) : e.data).topic as string);
    const picked = pickTopic(skillId as TopicSkill, completions.length, done, exclude);

    if (picked) return { text: picked.text, difficulty: picked.difficulty, label: DIFFICULTY_LABELS[picked.difficulty] };

    // Skill with no bank topics: fall back to its hand-written list
    const skill = SPEAKING_SKILLS.find(s => s.id === skillId) ?? SPEAKING_SKILLS[0];
    const level = targetDifficulty(completions.length);
    return { text: skill.topics[Math.floor(Math.random() * skill.topics.length)], difficulty: level, label: DIFFICULTY_LABELS[level] };
  },

  async completeTopic(skillId: string, topic: string): Promise<void> {
    await api.createEvent({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      domain: 'speaking',
      eventType: 'topic_completed',
      data: { skillId, topic },
      metadata: { source: 'manual' },
    });
  },

  async getLogs() {
    return api.getEvents('speaking');
  },
};
