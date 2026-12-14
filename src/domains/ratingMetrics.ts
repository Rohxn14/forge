// Shared by the UI and the server. Keep this file free of browser/node imports.
//
// To change what books are rated on, edit RATING_METRICS only. Every screen and
// the server's validation read from it. Existing saved ratings keep whatever keys
// they were saved with, so renaming a key orphans old ratings.

export const RATING_METRICS = [
  { key: 'writing', label: 'Writing & Style', description: 'Prose quality, clarity and voice' },
  { key: 'ideas', label: 'Ideas / Story', description: 'Strength of the ideas, insight or plot' },
  { key: 'structure', label: 'Structure & Pacing', description: 'Organization and flow' },
  { key: 'engagement', label: 'Engagement', description: 'How well it held my attention' },
  { key: 'impact', label: 'Impact & Value', description: 'Lasting effect on how I think or act' },
] as const;

export type RatingKey = (typeof RATING_METRICS)[number]['key'];
export type BookRating = Record<RatingKey, number>;

export const RATING_MIN = 1;
export const RATING_MAX = 5;

/** A rating is complete when every metric is a whole number from 1 to 5. */
export function isValidRating(r: unknown): r is BookRating {
  if (!r || typeof r !== 'object') return false;
  return RATING_METRICS.every(m => {
    const v = (r as Record<string, unknown>)[m.key];
    return Number.isInteger(v) && (v as number) >= RATING_MIN && (v as number) <= RATING_MAX;
  });
}

export function emptyRating(): Record<RatingKey, number> {
  return Object.fromEntries(RATING_METRICS.map(m => [m.key, 0])) as Record<RatingKey, number>;
}

/** Average of the metrics present in `ratings`, to one decimal. */
export function calculateOverallRating(ratings: Partial<Record<string, number>>): number {
  const values = RATING_METRICS.map(m => ratings[m.key]).filter((v): v is number => typeof v === 'number' && v > 0);
  if (values.length === 0) return 0;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}
