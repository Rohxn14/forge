import { RATING_MAX, calculateOverallRating } from '../../domains/ratingMetrics';
import type { BookRating } from '../../domains/ratingMetrics';

interface BookRatingDisplayProps {
  ratings?: Partial<BookRating> | null;
  overallRating?: number | null;
  compact?: boolean;
}

/** A book's overall score. The per-metric ratings are kept in the data but not shown. */
export function BookRatingDisplay({ ratings, overallRating, compact = false }: BookRatingDisplayProps) {
  if (!ratings && !overallRating) return null;

  const score = (overallRating ?? (ratings ? calculateOverallRating(ratings) : 0)).toFixed(1);

  if (compact) {
    return <span className="badge" style={{ background: 'rgba(255, 183, 3, 0.14)', color: '#ffb703' }}>★ {score} / {RATING_MAX}</span>;
  }

  return (
    <div className="card" style={{ padding: 'var(--space-md)', margin: 'var(--space-md) 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 22, color: '#ffb703' }}>
        ★ {score} <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-faint)' }}>/ {RATING_MAX}</span>
      </span>
      <span className="badge">Rating locked</span>
    </div>
  );
}
