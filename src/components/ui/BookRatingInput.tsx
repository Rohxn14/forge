import { useState } from 'react';
import { RATING_METRICS } from '../../domains/reading';
import type { BookRating } from '../../domains/reading';
import '../../styles/theme.css';

interface BookRatingInputProps {
  ratings: BookRating;
  onChange: (ratings: BookRating) => void;
  disabled?: boolean;
}

export function BookRatingInput({ ratings, onChange, disabled = false }: BookRatingInputProps) {
  const [hoveredMetric, setHoveredMetric] = useState<string | null>(null);
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);

  const calculateAverage = () => {
    const sum = ratings.writing + ratings.content + ratings.structure + ratings.impact;
    return (sum / 4).toFixed(1);
  };

  const handleStarClick = (metricKey: keyof BookRating, value: number) => {
    if (disabled) return;
    onChange({
      ...ratings,
      [metricKey]: value,
    });
  };

  return (
    <div style={{
      background: 'rgba(10, 25, 45, 0.6)',
      border: '1px solid rgba(255, 255, 255, 0.12)',
      borderRadius: '8px',
      padding: 'var(--space-lg)',
      marginTop: 'var(--space-md)',
      marginBottom: 'var(--space-md)'
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 'var(--space-md)',
        paddingBottom: 'var(--space-sm)',
        borderBottom: '1px solid rgba(255, 255, 255, 0.1)'
      }}>
        <div>
          <h4 style={{
            color: 'var(--ember)',
            fontFamily: 'var(--font-display)',
            fontSize: '18px',
            margin: 0,
            letterSpacing: '1px'
          }}>
            RATE THIS BOOK
          </h4>
          <p style={{ color: 'var(--gray-light)', fontSize: '12px', margin: '4px 0 0 0' }}>
            Rate across 4 core literature evaluation metrics (1 - 5 stars)
          </p>
        </div>

        <div style={{
          background: 'linear-gradient(135deg, var(--ember), #e65100)',
          padding: '6px 14px',
          borderRadius: '20px',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          boxShadow: '0 2px 10px rgba(255, 107, 0, 0.3)'
        }}>
          <span style={{ color: '#fff', fontSize: '14px', fontWeight: 'bold' }}>Overall:</span>
          <span style={{ color: '#fff', fontSize: '18px', fontFamily: 'var(--font-mono)', fontWeight: 'bold' }}>
            ★ {calculateAverage()} / 5.0
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
        {RATING_METRICS.map(metric => {
          const key = metric.key as keyof BookRating;
          const currentVal = ratings[key] || 0;

          return (
            <div key={metric.key} style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ color: 'var(--frost)', fontSize: '14px', fontWeight: 600 }}>
                    {metric.label}
                  </span>
                  <span style={{ color: 'var(--gray-mid)', fontSize: '12px', marginLeft: '8px' }}>
                    ({metric.description})
                  </span>
                </div>

                {/* Stars */}
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  {[1, 2, 3, 4, 5].map(star => {
                    const isHovered = hoveredMetric === metric.key && (hoveredStar !== null && star <= hoveredStar);
                    const isFilled = star <= currentVal;

                    return (
                      <button
                        type="button"
                        key={star}
                        disabled={disabled}
                        onClick={() => handleStarClick(key, star)}
                        onMouseEnter={() => {
                          if (!disabled) {
                            setHoveredMetric(metric.key);
                            setHoveredStar(star);
                          }
                        }}
                        onMouseLeave={() => {
                          if (!disabled) {
                            setHoveredMetric(null);
                            setHoveredStar(null);
                          }
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: disabled ? 'not-allowed' : 'pointer',
                          fontSize: '22px',
                          color: (isHovered || isFilled) ? '#ffb703' : 'var(--gray-dark)',
                          transition: 'transform 0.15s ease, color 0.15s ease',
                          transform: isHovered ? 'scale(1.25)' : 'scale(1)',
                          padding: '0 2px'
                        }}
                        title={`${star} star${star > 1 ? 's' : ''}`}
                      >
                        ★
                      </button>
                    );
                  })}
                  <span style={{
                    color: 'var(--frost)',
                    fontSize: '13px',
                    fontFamily: 'var(--font-mono)',
                    width: '32px',
                    textAlign: 'right'
                  }}>
                    {currentVal}/5
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
