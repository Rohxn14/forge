import type { VolumeGroup } from './trainingPlan';

export interface ExerciseTemplate {
  name: string;
  muscles: string;
  sets: number;
  range: string;
  rest: number;
  groups: VolumeGroup[];
  unit?: 'reps' | 's' | 'm';
  bodyweight?: boolean;
  lower?: boolean;
  shoulder?: boolean;
  source?: 'local' | 'wger';
}

export const EXERCISE_CATALOG: ExerciseTemplate[] = [
  // Chest
  { name: 'Bench press', muscles: 'Chest, front delts, triceps', sets: 4, range: '4–6', rest: 180, groups: ['Chest'] },
  { name: 'Incline bench press', muscles: 'Upper chest, front delts, triceps', sets: 3, range: '6–8', rest: 150, groups: ['Chest'] },
  { name: 'Incline dumbbell press', muscles: 'Upper chest, front delts, triceps', sets: 3, range: '8–10', rest: 120, groups: ['Chest'] },
  { name: 'Dumbbell bench press', muscles: 'Chest, front delts, triceps', sets: 3, range: '8–10', rest: 120, groups: ['Chest'] },
  { name: 'Incline Smith press', muscles: 'Upper chest, front delts, triceps', sets: 3, range: '8–10', rest: 120, groups: ['Chest'] },
  { name: 'Cable fly', muscles: 'Chest', sets: 3, range: '12–15', rest: 75, groups: ['Chest'] },
  { name: 'Pec deck fly', muscles: 'Chest', sets: 3, range: '12–15', rest: 75, groups: ['Chest'] },
  { name: 'Dips', muscles: 'Lower chest, triceps, front delts', sets: 3, range: '8–12', rest: 120, groups: ['Chest', 'Triceps'], bodyweight: true },
  { name: 'Push-ups', muscles: 'Chest, triceps, front delts', sets: 3, range: '12–20', rest: 90, groups: ['Chest'], bodyweight: true },
  { name: 'Plyo push-ups', muscles: 'Chest, triceps, front delts (power)', sets: 3, range: '5', rest: 120, groups: ['Chest'], bodyweight: true },

  // Back
  { name: 'Pull-ups', muscles: 'Lats, biceps, mid back', sets: 3, range: '5–8', rest: 180, groups: ['Back'], bodyweight: true },
  { name: 'Chin-ups', muscles: 'Lats, biceps', sets: 3, range: '6–10', rest: 150, groups: ['Back', 'Biceps'], bodyweight: true },
  { name: 'Lat pulldown', muscles: 'Lats, biceps', sets: 3, range: '10–12', rest: 120, groups: ['Back'] },
  { name: 'Barbell row', muscles: 'Mid back, lats, rear delts', sets: 3, range: '6–8', rest: 150, groups: ['Back'] },
  { name: 'Pendlay row', muscles: 'Mid back, lats, power', sets: 3, range: '5–8', rest: 150, groups: ['Back'] },
  { name: 'Chest-supported row', muscles: 'Mid back, lats, rear delts', sets: 3, range: '10–12', rest: 120, groups: ['Back'] },
  { name: 'Seated cable row', muscles: 'Mid back, lats, rear delts', sets: 3, range: '10–12', rest: 90, groups: ['Back'] },
  { name: 'One-arm dumbbell row', muscles: 'Lats, mid back', sets: 3, range: '8–12', rest: 90, groups: ['Back'] },
  { name: 'Straight-arm pulldown', muscles: 'Lats', sets: 3, range: '12–15', rest: 75, groups: ['Back'] },
  { name: 'Shrugs', muscles: 'Upper traps', sets: 3, range: '12–15', rest: 60, groups: ['Back'] },

  // Shoulders
  { name: 'Overhead press', muscles: 'Front delts, side delts, triceps', sets: 4, range: '6–8', rest: 180, groups: ['Front delts'], shoulder: true },
  { name: 'Dumbbell shoulder press', muscles: 'Front delts, side delts, triceps', sets: 3, range: '8–10', rest: 120, groups: ['Front delts'], shoulder: true },
  { name: 'Arnold press', muscles: 'Front delts, side delts', sets: 3, range: '10–12', rest: 90, groups: ['Front delts'], shoulder: true },
  { name: 'Lateral raise', muscles: 'Side delts', sets: 3, range: '12–15', rest: 75, groups: ['Side delts'], shoulder: true },
  { name: 'Cable lateral raise', muscles: 'Side delts', sets: 4, range: '12–20', rest: 75, groups: ['Side delts'], shoulder: true },
  { name: 'Rear-delt fly', muscles: 'Rear delts, mid traps', sets: 3, range: '15–20', rest: 75, groups: ['Rear delts'], shoulder: true },
  { name: 'Reverse pec deck', muscles: 'Rear delts, mid traps', sets: 3, range: '15–20', rest: 75, groups: ['Rear delts'], shoulder: true },
  { name: 'Face pull', muscles: 'Rear delts, rotator cuff, mid traps', sets: 3, range: '15', rest: 75, groups: ['Rear delts'], shoulder: true },
  { name: 'Cable external rotation', muscles: 'Rotator cuff', sets: 2, range: '15', rest: 45, groups: [], shoulder: true },

  // Biceps & Forearms
  { name: 'Barbell curl', muscles: 'Biceps', sets: 3, range: '8–12', rest: 75, groups: ['Biceps'] },
  { name: 'Dumbbell curl', muscles: 'Biceps', sets: 3, range: '10–12', rest: 75, groups: ['Biceps'] },
  { name: 'Incline dumbbell curl', muscles: 'Biceps (long head)', sets: 3, range: '10–12', rest: 75, groups: ['Biceps'] },
  { name: 'Preacher curl', muscles: 'Biceps (short head)', sets: 3, range: '10–12', rest: 75, groups: ['Biceps'] },
  { name: 'Cable curl', muscles: 'Biceps', sets: 3, range: '12–15', rest: 75, groups: ['Biceps'] },
  { name: 'Hammer curl', muscles: 'Brachialis, forearms, biceps', sets: 3, range: '10–12', rest: 75, groups: ['Biceps', 'Forearms'] },
  { name: 'Wrist curl', muscles: 'Forearm flexors', sets: 2, range: '15–20', rest: 60, groups: ['Forearms'] },
  { name: "Farmer's carry", muscles: 'Grip, forearms, traps, core', sets: 3, range: '30–40', rest: 60, groups: ['Forearms'], unit: 'm' },

  // Triceps
  { name: 'Triceps pushdown', muscles: 'Triceps (outer heads)', sets: 3, range: '10–12', rest: 75, groups: ['Triceps'] },
  { name: 'Rope pushdown', muscles: 'Triceps (outer heads)', sets: 3, range: '10–12', rest: 75, groups: ['Triceps'] },
  { name: 'Overhead cable triceps extension', muscles: 'Triceps (long head)', sets: 3, range: '10–12', rest: 75, groups: ['Triceps'] },
  { name: 'Skullcrusher (EZ bar)', muscles: 'Triceps (long head)', sets: 3, range: '10–12', rest: 75, groups: ['Triceps'] },
  { name: 'Close-grip bench press', muscles: 'Triceps, chest, front delts', sets: 3, range: '6–8', rest: 150, groups: ['Triceps', 'Chest'] },

  // Legs
  { name: 'Back squat', muscles: 'Quads, glutes, adductors, lower back', sets: 4, range: '4–6', rest: 180, groups: ['Quads'], lower: true },
  { name: 'Front squat', muscles: 'Quads, upper back, core', sets: 3, range: '6–8', rest: 180, groups: ['Quads'], lower: true },
  { name: 'Hack squat', muscles: 'Quads, glutes', sets: 3, range: '8–10', rest: 150, groups: ['Quads'], lower: true },
  { name: 'Leg press', muscles: 'Quads, glutes', sets: 3, range: '10–12', rest: 120, groups: ['Quads'], lower: true },
  { name: 'Bulgarian split squat', muscles: 'Quads, glutes, adductors', sets: 3, range: '8–10', rest: 120, groups: ['Quads'], lower: true },
  { name: 'Walking lunges', muscles: 'Quads, glutes', sets: 3, range: '10–12', rest: 90, groups: ['Quads'], lower: true },
  { name: 'Leg extension', muscles: 'Quads', sets: 3, range: '12–15', rest: 75, groups: ['Quads'], lower: true },
  { name: 'Deadlift', muscles: 'Glutes, hamstrings, lower back, traps', sets: 3, range: '3–5', rest: 180, groups: ['Hamstrings'], lower: true },
  { name: 'Romanian deadlift', muscles: 'Hamstrings, glutes, lower back', sets: 3, range: '6–8', rest: 150, groups: ['Hamstrings'], lower: true },
  { name: 'Seated leg curl', muscles: 'Hamstrings', sets: 3, range: '10–12', rest: 75, groups: ['Hamstrings'], lower: true },
  { name: 'Lying leg curl', muscles: 'Hamstrings', sets: 3, range: '10–12', rest: 75, groups: ['Hamstrings'], lower: true },
  { name: 'Nordic curl', muscles: 'Hamstrings', sets: 3, range: '4–6', rest: 120, groups: ['Hamstrings'], lower: true, bodyweight: true },
  { name: 'Hip thrust', muscles: 'Glutes, hamstrings', sets: 3, range: '8–12', rest: 120, groups: ['Hamstrings'], lower: true },
  { name: 'Hip abduction machine', muscles: 'Glute medius', sets: 2, range: '15', rest: 60, groups: [], lower: true },
  { name: 'Standing calf raise', muscles: 'Calves (gastrocnemius)', sets: 4, range: '10–15', rest: 60, groups: ['Calves'], lower: true },
  { name: 'Seated calf raise', muscles: 'Calves (soleus)', sets: 4, range: '12–15', rest: 60, groups: ['Calves'], lower: true },
  { name: 'Box jumps', muscles: 'Quads, glutes, calves (power)', sets: 4, range: '3', rest: 120, groups: [], lower: true, bodyweight: true },
  { name: 'Broad jumps', muscles: 'Glutes, hamstrings, quads (power)', sets: 3, range: '3', rest: 120, groups: [], lower: true, bodyweight: true },
  { name: 'Tibialis raises', muscles: 'Shins (tibialis)', sets: 2, range: '15–20', rest: 60, groups: [], lower: true, bodyweight: true },

  // Core
  { name: 'Cable crunch', muscles: 'Abs', sets: 3, range: '12–15', rest: 60, groups: ['Core'] },
  { name: 'Hanging leg raise', muscles: 'Abs, hip flexors', sets: 3, range: '10–15', rest: 60, groups: ['Core'], bodyweight: true },
  { name: 'Ab wheel rollout', muscles: 'Abs, core', sets: 3, range: '8–12', rest: 60, groups: ['Core'], bodyweight: true },
  { name: 'Pallof press', muscles: 'Obliques, deep core', sets: 2, range: '10–12', rest: 45, groups: ['Core'] },
  { name: 'Plank', muscles: 'Core, abs', sets: 3, range: '45–60', rest: 60, groups: ['Core'], unit: 's', bodyweight: true },
  { name: 'Copenhagen plank', muscles: 'Adductors, obliques', sets: 2, range: '20–30', rest: 45, groups: ['Core'], unit: 's', bodyweight: true },
];

export function searchLocalExercises(query: string): ExerciseTemplate[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  return EXERCISE_CATALOG
    .filter(item => {
      const hay = `${item.name} ${item.muscles} ${item.groups.join(' ')}`.toLowerCase();
      return terms.every(t => hay.includes(t));
    })
    .slice(0, 12)
    .map(item => ({ ...item, source: 'local' as const }));
}
