import { useState } from 'react';
import { RATING_MAX, RATING_METRICS, calculateOverallRating } from '../../domains/ratingMetrics';
import type { BookRating, RatingKey } from '../../domains/ratingMetrics';

interface BookRatingInputProps {
  /** 0 means "not rated yet" for that metric */
  ratings: Record<RatingKey, number>;
  onChange: (ratings: Record<RatingKey, number>) => void;
  disabled?: boolean;
}

export function BookRatingInput({ ratings, onChange, disabled = false }: BookRatingInputProps) {
  const [hover, setHover] = useState<{ key: RatingKey; star: number } | null>(null);
  const ratedCount = RATING_METRICS.filter(m => ratings[m.key] > 0).length;
  const overall = calculateOverallRating(ratings as BookRating);

  return (
    <div className="card" style={{ background: 'var(--bg)', padding: 'var(--space-md)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 'var(--space-sm)' }}>
        <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          {ratedCount} of {RATING_METRICS.length} rated
        </span>
        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 20, color: ratedCount ? '#ffb703' : 'var(--text-faint)' }}>
          ★ {ratedCount ? overall.toFixed(1) : '–'} <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-faint)' }}>/ {RATING_MAX}</span>
        </span>
      </div>

      <div style={{ display: 'grid', gap: 12 }}>
        {RATING_METRICS.map(metric => {
          const value = ratings[metric.key];
          return (
            <div key={metric.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{metric.label}</div>
                <div style={{ fontSize: 12, color: 'var(--text-faint)' }}>{metric.description}</div>
              </div>
              <div role="radiogroup" aria-label={metric.label} style={{ display: 'flex', alignItems: 'center' }}>
                {Array.from({ length: RATING_MAX }, (_, i) => i + 1).map(star => {
                  const lit = hover?.key === metric.key ? star <= hover.star : star <= value;
                  return (
                    <button
                      type="button"
                      key={star}
                      role="radio"
                      aria-checked={value === star}
                      aria-label={`${star} star${star > 1 ? 's' : ''}`}
                      disabled={disabled}
                      onClick={() => onChange({ ...ratings, [metric.key]: star })}
                      onMouseEnter={() => !disabled && setHover({ key: metric.key, star })}
                      onMouseLeave={() => setHover(null)}
                      style={{
                        background: 'none', border: 'none', padding: '0 2px', fontSize: 24, lineHeight: 1,
                        cursor: disabled ? 'not-allowed' : 'pointer',
                        color: lit ? '#ffb703' : 'var(--border-strong)',
                        transition: 'color 0.12s ease, transform 0.12s ease',
                        transform: hover?.key === metric.key && hover.star === star ? 'scale(1.2)' : 'none',
                      }}
                    >
                      ★
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
