/**
 * Exercises offered in the weekly lift log, grouped like the Train screen.
 * Names are stored on each logged lift, so renaming one here starts a new history
 * for it; add new exercises freely.
 */
export const EXERCISES: { group: string; names: string[] }[] = [
  { group: 'Chest', names: ['Bench Press', 'Incline Bench Press', 'Dumbbell Bench Press', 'Incline Dumbbell Press', 'Cable Fly', 'Pec Deck', 'Dips'] },
  { group: 'Back', names: ['Deadlift', 'Barbell Row', 'Dumbbell Row', 'Lat Pulldown', 'Pull-up', 'Seated Cable Row', 'T-Bar Row'] },
  { group: 'Shoulders', names: ['Overhead Press', 'Dumbbell Shoulder Press', 'Lateral Raise', 'Rear Delt Fly', 'Face Pull', 'Shrug'] },
  { group: 'Biceps', names: ['Barbell Curl', 'Dumbbell Curl', 'Hammer Curl', 'Preacher Curl', 'Cable Curl'] },
  { group: 'Triceps', names: ['Tricep Pushdown', 'Overhead Tricep Extension', 'Skull Crusher', 'Close-Grip Bench Press'] },
  { group: 'Forearms', names: ['Wrist Curl', 'Reverse Curl', "Farmer's Carry"] },
  { group: 'Abs', names: ['Cable Crunch', 'Hanging Leg Raise', 'Ab Wheel Rollout'] },
  { group: 'Legs', names: ['Squat', 'Front Squat', 'Leg Press', 'Romanian Deadlift', 'Bulgarian Split Squat', 'Leg Extension', 'Leg Curl', 'Hip Thrust', 'Calf Raise'] },
];

export const KNOWN_EXERCISES = new Set(EXERCISES.flatMap(g => g.names));

/** The last set of one lift: weight in kg (0 for bodyweight) and reps. */
export interface Lift {
  exercise: string;
  weight: number;
  reps: number;
}

/** "60 kg × 8", or "BW × 12" for bodyweight */
export function formatLift(l: Pick<Lift, 'weight' | 'reps'>): string {
  return `${l.weight > 0 ? `${l.weight} kg` : 'BW'} × ${l.reps}`;
}

/** Epley estimate of a one-rep max, used to compare sets with different reps. */
export function estimatedMax(l: Pick<Lift, 'weight' | 'reps'>): number {
  return l.reps === 1 ? l.weight : l.weight * (1 + l.reps / 30);
}
