import { api } from '../api/client';

/** Muscle groups you can combine freely in one session. */
export const MUSCLE_GROUPS = [
  'Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Abs', 'Legs',
] as const;

/** Other kinds of training, also combinable with the above. */
export const OTHER_ACTIVITIES = ['Cardio', 'Sports'] as const;

export const REST_DAY = 'Rest';

export type WorkoutPart = typeof MUSCLE_GROUPS[number] | typeof OTHER_ACTIVITIES[number] | typeof REST_DAY;

export const fitnessDomain = {
  /**
   * `workoutType` stays a readable summary ("Chest + Triceps") so older log
   * screens keep working; `muscles` holds the individual parts.
   */
  async logWorkout(parts: WorkoutPart[]): Promise<void> {
    await api.createEvent({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      domain: 'fitness',
      eventType: 'workout_logged',
      data: {
        workoutType: parts.join(' + '),
        muscles: parts,
      },
      metadata: { source: 'manual' },
    });
  },

  async getLogs() {
    return api.getEvents('fitness');
  },
};
