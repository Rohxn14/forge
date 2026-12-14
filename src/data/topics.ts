export type TopicSkill = 'clarity' | 'argumentation' | 'storytelling' | 'persuasion';

export interface Topic {
  text: string;
  difficulty: number;
  skill: TopicSkill;
}

export const MAX_DIFFICULTY = 7;

export const DIFFICULTY_LABELS: Record<number, string> = {
  1: 'Clarity & Structure',
  2: 'Analysis & Reasoning',
  3: 'Conceptual Depth',
  4: 'Persuasion & Structured Thinking',
  5: 'Elite Cognitive Stress',
  6: 'Nuance & Steelmanning',
  7: 'Expert & Ambiguity',
};

export const topics: Topic[] = [
  { text: "Describe your morning routine in detail", difficulty: 1, skill: 'clarity' },
  { text: "Explain a concept you learned recently", difficulty: 1, skill: 'clarity' },
  { text: "Talk about your favorite book and why", difficulty: 1, skill: 'clarity' },
  { text: "Argue for or against remote work", difficulty: 2, skill: 'argumentation' },
  { text: "Describe a challenge you overcame this year", difficulty: 2, skill: 'storytelling' },
  { text: "Pitch a business idea to investors", difficulty: 2, skill: 'persuasion' },
  { text: "Explain machine learning to a 10-year-old", difficulty: 3, skill: 'clarity' },
  { text: "Debate: Is social media net positive or negative?", difficulty: 3, skill: 'argumentation' },
  { text: "Deliver a 3-minute motivational speech", difficulty: 4, skill: 'persuasion' },
  { text: "Explain your personal philosophy on success", difficulty: 4, skill: 'clarity' },
  { text: "Present a controversial opinion and defend it", difficulty: 5, skill: 'argumentation' },
  { text: "Give an impromptu TED talk on any topic", difficulty: 5, skill: 'persuasion' },

  // --- Level 1 (Clarity & Structure) ---
  { text: "Describe your ideal productive day from start to finish", difficulty: 1, skill: 'clarity' },
  { text: "Explain your biggest weakness honestly", difficulty: 1, skill: 'clarity' },
  { text: "Talk about a teacher who influenced you", difficulty: 1, skill: 'storytelling' },
  { text: "Describe your favorite place to think", difficulty: 1, skill: 'clarity' },
  { text: "Explain why habits matter", difficulty: 1, skill: 'clarity' },
  { text: "Talk about a skill you want to master", difficulty: 1, skill: 'clarity' },
  { text: "Describe your current fitness routine", difficulty: 1, skill: 'clarity' },
  { text: "Explain what discipline means to you", difficulty: 1, skill: 'clarity' },
  { text: "Describe a recent mistake and what you learned", difficulty: 1, skill: 'storytelling' },
  { text: "Talk about your dream career path", difficulty: 1, skill: 'clarity' },
  { text: "Explain the rules of a sport to someone who has never seen it", difficulty: 1, skill: 'clarity' },
  { text: "Describe how to cook your favorite meal, step by step", difficulty: 1, skill: 'clarity' },
  { text: "Explain how a refrigerator keeps food cold", difficulty: 1, skill: 'clarity' },
  { text: "Explain what a budget is and why it matters", difficulty: 1, skill: 'clarity' },
  { text: "Give directions through your home to a visitor who cannot see it", difficulty: 1, skill: 'clarity' },
  { text: "Describe the object on your desk you value most and why", difficulty: 1, skill: 'clarity' },
  { text: "Tell the story of the last time you got lost", difficulty: 1, skill: 'storytelling' },
  { text: "Describe a small kindness a stranger once showed you", difficulty: 1, skill: 'storytelling' },
  { text: "Tell the story of your first day somewhere new", difficulty: 1, skill: 'storytelling' },
  { text: "Describe a smell that instantly takes you back to a memory", difficulty: 1, skill: 'storytelling' },
  { text: "Is it better to arrive early or exactly on time?", difficulty: 1, skill: 'argumentation' },
  { text: "Is cooking at home really better than eating out?", difficulty: 1, skill: 'argumentation' },
  { text: "Convince a friend to try a hobby you love", difficulty: 1, skill: 'persuasion' },
  { text: "Recommend one book, film or song and say why someone should experience it", difficulty: 1, skill: 'persuasion' },

  // --- Level 2 (Analysis & Reasoning) ---
  { text: "Is talent overrated compared to effort?", difficulty: 2, skill: 'argumentation' },
  { text: "Should college education be mandatory?", difficulty: 2, skill: 'argumentation' },
  { text: "What makes someone trustworthy?", difficulty: 2, skill: 'argumentation' },
  { text: "Is failure necessary for success?", difficulty: 2, skill: 'argumentation' },
  { text: "How does environment shape personality?", difficulty: 2, skill: 'clarity' },
  { text: "Explain the pros and cons of AI in education", difficulty: 2, skill: 'clarity' },
  { text: "Should people work 4 days a week?", difficulty: 2, skill: 'argumentation' },
  { text: "Are strict routines helpful or limiting?", difficulty: 2, skill: 'argumentation' },
  { text: "Is social validation harmful?", difficulty: 2, skill: 'argumentation' },
  { text: "Does money buy happiness?", difficulty: 2, skill: 'argumentation' },
  { text: "Explain why procrastination happens", difficulty: 2, skill: 'clarity' },
  { text: "Discuss the impact of smartphones on attention span", difficulty: 2, skill: 'argumentation' },
  { text: "Should competition be encouraged in schools?", difficulty: 2, skill: 'argumentation' },
  { text: "Is emotional intelligence more important than IQ?", difficulty: 2, skill: 'argumentation' },
  { text: "Debate: Stability vs Risk-taking", difficulty: 2, skill: 'argumentation' },
  { text: "Should tipping be abolished?", difficulty: 2, skill: 'argumentation' },
  { text: "Is keeping animals in zoos ethical?", difficulty: 2, skill: 'argumentation' },
  { text: "Do standardized tests measure anything useful?", difficulty: 2, skill: 'argumentation' },
  { text: "Should voting be compulsory?", difficulty: 2, skill: 'argumentation' },
  { text: "Are open-plan offices a net negative for focus?", difficulty: 2, skill: 'argumentation' },
  { text: "Explain inflation and why it quietly erodes savings", difficulty: 2, skill: 'clarity' },
  { text: "Explain how a vaccine trains the immune system", difficulty: 2, skill: 'clarity' },
  { text: "Explain the difference between weather and climate", difficulty: 2, skill: 'clarity' },
  { text: "Tell the story of a decision you would make differently today", difficulty: 2, skill: 'storytelling' },
  { text: "Describe a time you changed your mind about something that mattered", difficulty: 2, skill: 'storytelling' },
  { text: "Convince a neighbor to start composting", difficulty: 2, skill: 'persuasion' },
  { text: "Persuade a team to adopt one meeting-free day each week", difficulty: 2, skill: 'persuasion' },

  // --- Level 3 (Conceptual Depth) ---
  { text: "Explain quantum computing in simple terms", difficulty: 3, skill: 'clarity' },
  { text: "Describe how blockchain works", difficulty: 3, skill: 'clarity' },
  { text: "What is the psychology behind motivation?", difficulty: 3, skill: 'clarity' },
  { text: "How does habit formation work neurologically?", difficulty: 3, skill: 'clarity' },
  { text: "Explain the difference between confidence and arrogance", difficulty: 3, skill: 'clarity' },
  { text: "What is long-term thinking?", difficulty: 3, skill: 'clarity' },
  { text: "Explain the Pareto principle", difficulty: 3, skill: 'clarity' },
  { text: "What makes a leader effective?", difficulty: 3, skill: 'argumentation' },
  { text: "How do you build credibility?", difficulty: 3, skill: 'persuasion' },
  { text: "Explain compound growth in life", difficulty: 3, skill: 'clarity' },
  { text: "Discuss the ethics of artificial intelligence", difficulty: 3, skill: 'argumentation' },
  { text: "What is antifragility?", difficulty: 3, skill: 'clarity' },
  { text: "Explain how stress affects performance", difficulty: 3, skill: 'clarity' },
  { text: "What separates high performers from average ones?", difficulty: 3, skill: 'argumentation' },
  { text: "How would you design the ideal education system?", difficulty: 3, skill: 'persuasion' },
  { text: "Explain opportunity cost using an example from your own life", difficulty: 3, skill: 'clarity' },
  { text: "Explain how compound interest and compound habits are alike, and where the comparison breaks", difficulty: 3, skill: 'clarity' },
  { text: "Explain what a neural network learns, without using jargon", difficulty: 3, skill: 'clarity' },
  { text: "Explain how public-key encryption lets strangers communicate securely", difficulty: 3, skill: 'clarity' },
  { text: "Explain Bayes' theorem using a medical-test example", difficulty: 3, skill: 'clarity' },
  { text: "Explain the tragedy of the commons and one real case of it", difficulty: 3, skill: 'clarity' },
  { text: "Does survivorship bias distort how we learn from successful people?", difficulty: 3, skill: 'argumentation' },
  { text: "Is privacy a right or a luxury?", difficulty: 3, skill: 'argumentation' },
  { text: "Are leaderboards and rankings good for motivation?", difficulty: 3, skill: 'argumentation' },
  { text: "Is it possible to be too open-minded?", difficulty: 3, skill: 'argumentation' },
  { text: "Tell the story of a time a system failed you, and what it revealed about the system", difficulty: 3, skill: 'storytelling' },
  { text: "Convince a skeptic that sleep is a productivity tool", difficulty: 3, skill: 'persuasion' },
  { text: "Persuade a city council to put bike lanes ahead of parking", difficulty: 3, skill: 'persuasion' },

  // --- Level 4 (Persuasion & Structured Thinking) ---
  { text: "Convince someone to start exercising", difficulty: 4, skill: 'persuasion' },
  { text: "Pitch yourself as a candidate for a leadership role", difficulty: 4, skill: 'persuasion' },
  { text: "Defend the idea of extreme discipline", difficulty: 4, skill: 'persuasion' },
  { text: "Convince investors to fund a space startup", difficulty: 4, skill: 'persuasion' },
  { text: "Argue that reading daily is mandatory for growth", difficulty: 4, skill: 'persuasion' },
  { text: "Persuade someone to quit social media", difficulty: 4, skill: 'persuasion' },
  { text: "Sell the idea of delayed gratification", difficulty: 4, skill: 'persuasion' },
  { text: "Debate: Comfort is the enemy of growth", difficulty: 4, skill: 'argumentation' },
  { text: "Convince a friend to pursue higher education abroad", difficulty: 4, skill: 'persuasion' },
  { text: "Defend a minimalist lifestyle", difficulty: 4, skill: 'persuasion' },
  { text: "Argue that failure should be publicly shared", difficulty: 4, skill: 'argumentation' },
  { text: "Present why fitness should be non-negotiable", difficulty: 4, skill: 'persuasion' },
  { text: "Convince someone to adopt deep work habits", difficulty: 4, skill: 'persuasion' },
  { text: "Defend strict digital boundaries", difficulty: 4, skill: 'persuasion' },
  { text: "Pitch a national policy reform idea", difficulty: 4, skill: 'persuasion' },
  { text: "Convince a risk-averse board to fund a project with a 30% chance of success", difficulty: 4, skill: 'persuasion' },
  { text: "Pitch a four-minute case for open-sourcing a company's core product", difficulty: 4, skill: 'persuasion' },
  { text: "Persuade a skeptical audience that boredom is worth protecting", difficulty: 4, skill: 'persuasion' },
  { text: "Make the case for learning a language nobody speaks anymore", difficulty: 4, skill: 'persuasion' },
  { text: "Argue that cities should ban cars from their centers", difficulty: 4, skill: 'persuasion' },
  { text: "Is meritocracy a myth or a useful ideal?", difficulty: 4, skill: 'argumentation' },
  { text: "Does optimizing for efficiency make systems fragile?", difficulty: 4, skill: 'argumentation' },
  { text: "Should AI-generated art be eligible for human art prizes?", difficulty: 4, skill: 'argumentation' },
  { text: "Explain Goodhart's law and give two examples from your own field", difficulty: 4, skill: 'clarity' },
  { text: "Explain correlation, causation and confounding using a single story", difficulty: 4, skill: 'clarity' },
  { text: "Explain second-order thinking using a decision you made", difficulty: 4, skill: 'clarity' },
  { text: "Tell the story of a failure so the audience learns the lesson without you stating it", difficulty: 4, skill: 'storytelling' },

  // --- Level 5 (Elite Cognitive Stress Topics) ---
  { text: "Argue against your own core belief convincingly", difficulty: 5, skill: 'argumentation' },
  { text: "Present a controversial opinion calmly and logically", difficulty: 5, skill: 'argumentation' },
  { text: "Explain why most people never reach their potential", difficulty: 5, skill: 'argumentation' },
  { text: "Design a 10-year life strategy live", difficulty: 5, skill: 'persuasion' },
  { text: "Give a 5-minute speech without filler words", difficulty: 5, skill: 'clarity' },
  { text: "Respond to hostile criticism professionally", difficulty: 5, skill: 'persuasion' },
  { text: "Defend capitalism under pressure", difficulty: 5, skill: 'persuasion' },
  { text: "Debate whether free will exists", difficulty: 5, skill: 'argumentation' },
  { text: "Argue that comfort destroys ambition", difficulty: 5, skill: 'argumentation' },
  { text: "Deliver a speech after imaginary failure", difficulty: 5, skill: 'storytelling' },
  { text: "Speak for 3 minutes without preparation on innovation", difficulty: 5, skill: 'clarity' },
  { text: "Explain death philosophically", difficulty: 5, skill: 'clarity' },
  { text: "Debate whether humans are inherently selfish", difficulty: 5, skill: 'argumentation' },
  { text: "Defend discipline over passion", difficulty: 5, skill: 'persuasion' },
  { text: "Present a radical education reform plan", difficulty: 5, skill: 'persuasion' },
  { text: "Debate whether moral progress is real or only changing fashion", difficulty: 5, skill: 'argumentation' },
  { text: "Is it rational to trust experts whose work you cannot evaluate?", difficulty: 5, skill: 'argumentation' },
  { text: "Argue that most meetings should not exist, then argue the opposite", difficulty: 5, skill: 'argumentation' },
  { text: "Argue for a position you find mildly distasteful, in good faith", difficulty: 5, skill: 'persuasion' },
  { text: "Persuade a hostile audience to give your unpopular idea ten minutes", difficulty: 5, skill: 'persuasion' },
  { text: "Convince a room that the problem they are solving is the wrong problem", difficulty: 5, skill: 'persuasion' },
  { text: "Explain a complex idea from your field twice: once to a child, once to an expert", difficulty: 5, skill: 'clarity' },
  { text: "Explain the Ship of Theseus and what it implies about personal identity", difficulty: 5, skill: 'clarity' },
  { text: "Explain why the Fermi paradox is unsettling", difficulty: 5, skill: 'clarity' },
  { text: "Tell a story in which you were wrong and the people around you were right", difficulty: 5, skill: 'storytelling' },

  // --- Bonus Rapid Thinking Topics ---
  { text: "Explain why you will succeed", difficulty: 3, skill: 'persuasion' },
  { text: "Describe your identity in one paragraph", difficulty: 2, skill: 'clarity' },
  { text: "Talk about your biggest insecurity", difficulty: 2, skill: 'storytelling' },
  { text: "Describe your long-term legacy", difficulty: 4, skill: 'storytelling' },
  { text: "Explain your philosophy on time management", difficulty: 3, skill: 'clarity' },
  { text: "Debate whether luck plays a major role in life", difficulty: 3, skill: 'argumentation' },
  { text: "Argue that consistency beats intensity", difficulty: 3, skill: 'argumentation' },
  { text: "Describe your mental model for decision-making", difficulty: 4, skill: 'clarity' },
  { text: "Explain your approach to handling pressure", difficulty: 4, skill: 'clarity' },
  { text: "Speak about something you're afraid to admit", difficulty: 5, skill: 'storytelling' },
  { text: "Argue that most advice is overrated", difficulty: 4, skill: 'argumentation' },
  { text: "Present your core life principles", difficulty: 4, skill: 'clarity' },
  { text: "Explain why modern life is distracting", difficulty: 3, skill: 'clarity' },
  { text: "Discuss whether comfort is a trap", difficulty: 4, skill: 'argumentation' },
  { text: "Debate whether ambition has limits", difficulty: 5, skill: 'argumentation' },
  { text: "Explain the difference between motion and progress", difficulty: 3, skill: 'clarity' },
  { text: "Defend the idea of extreme focus", difficulty: 4, skill: 'persuasion' },
  { text: "Describe the mindset required for mastery", difficulty: 4, skill: 'clarity' },
  { text: "Explain how to rebuild after failure", difficulty: 4, skill: 'storytelling' },
  { text: "Argue that silence is powerful", difficulty: 3, skill: 'argumentation' },

  // --- Level 6 (Nuance & Steelmanning) ---
  { text: "Steelman the position you disagree with most, until a supporter would say you got it right", difficulty: 6, skill: 'argumentation' },
  { text: "Argue that a widely admired historical figure was both hero and villain, without resolving the contradiction", difficulty: 6, skill: 'argumentation' },
  { text: "Is it possible to be fair to everyone, or does fairness always pick a loser?", difficulty: 6, skill: 'argumentation' },
  { text: "Separate equality of outcome, of opportunity and of treatment, and say which should win when they conflict", difficulty: 6, skill: 'argumentation' },
  { text: "Does Jevons paradox mean efficiency gains can never reduce resource use?", difficulty: 6, skill: 'argumentation' },
  { text: "Make the strongest case for and against the idea of cultural appropriation", difficulty: 6, skill: 'argumentation' },
  { text: "Argue that the replication crisis shows science working, then that it shows science broken", difficulty: 6, skill: 'argumentation' },
  { text: "When, if ever, is it right to break a promise?", difficulty: 6, skill: 'argumentation' },
  { text: "Is forgiveness a gift to the forgiven or to the forgiver?", difficulty: 6, skill: 'argumentation' },
  { text: "Can a society be too tolerant to survive? (Popper's paradox)", difficulty: 6, skill: 'argumentation' },
  { text: "Does the Sapir-Whorf hypothesis deserve to be taken seriously, and where does it fail?", difficulty: 6, skill: 'argumentation' },
  { text: "Are there questions that should not be researched?", difficulty: 6, skill: 'argumentation' },
  { text: "Explain the Gettier problem and why it troubles the definition of knowledge", difficulty: 6, skill: 'clarity' },
  { text: "Explain what a Nash equilibrium is, and why it is often good for no one", difficulty: 6, skill: 'clarity' },
  { text: "Explain entropy and why it gives time a direction", difficulty: 6, skill: 'clarity' },
  { text: "Explain the difference between risk and uncertainty, and why it matters for decisions", difficulty: 6, skill: 'clarity' },
  { text: "Explain Simpson's paradox with an example where aggregated data lies", difficulty: 6, skill: 'clarity' },
  { text: "Explain the Dunning-Kruger effect, including what it does not claim", difficulty: 6, skill: 'clarity' },
  { text: "Explain Chesterton's fence, and when it should be ignored", difficulty: 6, skill: 'clarity' },
  { text: "Persuade an audience that a rule they love is doing more harm than good", difficulty: 6, skill: 'persuasion' },
  { text: "Convince a founder to shut down a company they have worked on for years", difficulty: 6, skill: 'persuasion' },
  { text: "Make the case that the best way to help may be to do nothing", difficulty: 6, skill: 'persuasion' },
  { text: "Persuade a group to accept a worse outcome for themselves in exchange for fairness to others", difficulty: 6, skill: 'persuasion' },
  { text: "Tell the story of an idea you held for years and the moment it stopped being true for you", difficulty: 6, skill: 'storytelling' },
  { text: "Tell a story that makes the listener sympathize with someone they would normally dislike", difficulty: 6, skill: 'storytelling' },
  { text: "Describe a moment of moral ambiguity in your life where both choices cost something", difficulty: 6, skill: 'storytelling' },
  { text: "Tell a story where the most important event happened offstage", difficulty: 6, skill: 'storytelling' },

  // --- Level 7 (Expert & Ambiguity) ---
  { text: "Is the Chinese room argument convincing, and does it matter for modern language models?", difficulty: 7, skill: 'argumentation' },
  { text: "If consciousness is computation, what happens to personal identity when a mind can be copied?", difficulty: 7, skill: 'argumentation' },
  { text: "Is there a meaningful difference between a perfect simulation of understanding and understanding?", difficulty: 7, skill: 'argumentation' },
  { text: "Does Arrow's impossibility theorem show democracy is incoherent, or only that no voting system is perfect?", difficulty: 7, skill: 'argumentation' },
  { text: "Can a person be morally responsible for acts shaped by their upbringing and neurology?", difficulty: 7, skill: 'argumentation' },
  { text: "Is effective altruism's focus on measurable impact a strength or a blind spot?", difficulty: 7, skill: 'argumentation' },
  { text: "Are laws of nature descriptions or prescriptions, and does the answer matter?", difficulty: 7, skill: 'argumentation' },
  { text: "Is it coherent to call a society 'progressive' if it has no fixed destination?", difficulty: 7, skill: 'argumentation' },
  { text: "Explain why the P vs NP question matters outside computer science", difficulty: 7, skill: 'clarity' },
  { text: "Explain Godel's incompleteness theorems and what they do not imply", difficulty: 7, skill: 'clarity' },
  { text: "Explain how a central bank controls inflation, and where that model strains", difficulty: 7, skill: 'clarity' },
  { text: "Explain the measurement problem in quantum mechanics without claiming more than is known", difficulty: 7, skill: 'clarity' },
  { text: "Explain the Coase theorem and why real-world transaction costs break it", difficulty: 7, skill: 'clarity' },
  { text: "Persuade experts that their field's consensus might be wrong, without claiming it is", difficulty: 7, skill: 'persuasion' },
  { text: "Argue for a policy while openly stating the three strongest reasons you might be mistaken", difficulty: 7, skill: 'persuasion' },
  { text: "Convince a skeptic to change their mind, and accept being persuaded in return", difficulty: 7, skill: 'persuasion' },
  { text: "Give a two-minute briefing in which you deliver bad news and a recommendation", difficulty: 7, skill: 'persuasion' },
  { text: "Tell a story where you cannot say what happened, only what it was like", difficulty: 7, skill: 'storytelling' },
  { text: "Tell the same event from three people's perspectives in under four minutes", difficulty: 7, skill: 'storytelling' },
  { text: "Tell the story of a mistake that was reasonable at the time and still cost something", difficulty: 7, skill: 'storytelling' },
  { text: "Describe something you cannot explain to people who were not there", difficulty: 7, skill: 'storytelling' },
  { text: "Deliver a eulogy for an idea or habit you are retiring", difficulty: 7, skill: 'storytelling' },
];

/** Difficulty the user should be seeing, rising one level for every 5 completed topics. */
export function targetDifficulty(totalCompletions: number): number {
  return Math.min(MAX_DIFFICULTY, 1 + Math.floor(totalCompletions / 5));
}

/**
 * Pick a random topic for a skill near the user's current difficulty.
 * Avoids topics already completed (or `exclude`) until the pool runs dry.
 */
export function pickTopic(
  skill: TopicSkill,
  totalCompletions: number,
  completedTexts: string[] = [],
  exclude?: string | null,
): Topic | null {
  const target = targetDifficulty(totalCompletions);
  const done = new Set(completedTexts);

  const forSkill = topics.filter(t => t.skill === skill && t.text !== exclude);
  const fresh = forSkill.filter(t => !done.has(t.text));
  const pool = fresh.length > 0 ? fresh : forSkill;
  if (pool.length === 0) return null;

  const band = pool.filter(t => t.difficulty >= target - 1 && t.difficulty <= target);
  const candidates = band.length > 0 ? band : (() => {
    const nearest = Math.min(...pool.map(t => Math.abs(t.difficulty - target)));
    return pool.filter(t => Math.abs(t.difficulty - target) === nearest);
  })();

  return candidates[Math.floor(Math.random() * candidates.length)];
}
