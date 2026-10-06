import type { BookRating } from '../../domains/reading';
import { RATING_METRICS } from '../../domains/reading';

interface BookRatingDisplayProps {
  ratings?: BookRating | null;
  overallRating?: number | null;
  compact?: boolean;
}

export function BookRatingDisplay({ ratings, overallRating, compact = false }: BookRatingDisplayProps) {
  if (!ratings && !overallRating) {
    return null;
  }

  const score = overallRating ? overallRating.toFixed(1) : (
    ratings ? ((ratings.writing + ratings.content + ratings.structure + ratings.impact) / 4).toFixed(1) : 'N/A'
  );

  const renderStars = (val: number) => {
    const fullStars = Math.floor(val);
    const hasHalf = val % 1 >= 0.5;
    return (
      <span style={{ color: '#ffb703', letterSpacing: '1px' }}>
        {'★'.repeat(fullStars)}
        {hasHalf ? '½' : ''}
        {'☆'.repeat(Math.max(0, 5 - fullStars - (hasHalf ? 1 : 0)))}
      </span>
    );
  };

  if (compact) {
    return (
      <div style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        background: 'rgba(255, 183, 3, 0.15)',
        border: '1px solid rgba(255, 183, 3, 0.4)',
        padding: '3px 8px',
        borderRadius: '12px',
        fontSize: '12px'
      }}>
        <span style={{ color: '#ffb703', fontWeight: 'bold' }}>★ {score}</span>
        <span style={{ color: 'var(--frost)', opacity: 0.8 }}>/ 5.0</span>
      </div>
    );
  }

  return (
    <div style={{
      background: 'rgba(10, 25, 45, 0.5)',
      border: '1px solid rgba(255, 255, 255, 0.1)',
      borderRadius: '8px',
      padding: 'var(--space-md)',
      marginTop: 'var(--space-md)',
      marginBottom: 'var(--space-md)'
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: ratings ? 'var(--space-md)' : '0'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ color: '#ffb703', fontSize: '20px' }}>★</span>
          <span style={{
            color: 'var(--frost)',
            fontFamily: 'var(--font-display)',
            fontSize: '20px',
            fontWeight: 'bold'
          }}>
            {score} <span style={{ fontSize: '14px', color: 'var(--gray-light)', fontWeight: 'normal' }}>/ 5.0</span>
          </span>
        </div>
        <div style={{
          fontSize: '12px',
          color: 'var(--gray-light)',
          background: 'rgba(255, 255, 255, 0.05)',
          padding: '4px 8px',
          borderRadius: '4px'
        }}>
          Final Locked Rating
        </div>
      </div>

      {ratings && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: 'var(--space-sm)'
        }}>
          {RATING_METRICS.map(m => {
            const key = m.key as keyof BookRating;
            const val = ratings[key] || 0;
            return (
              <div key={m.key} style={{
                background: 'rgba(255, 255, 255, 0.03)',
                padding: '6px 10px',
                borderRadius: '4px',
                borderLeft: '2px solid var(--ember)'
              }}>
                <div style={{ color: 'var(--gray-light)', fontSize: '11px', textTransform: 'uppercase' }}>
                  {m.label}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '2px' }}>
                  <span style={{ color: '#ffb703', fontSize: '12px' }}>{renderStars(val)}</span>
                  <span style={{ color: 'var(--frost)', fontSize: '12px', fontFamily: 'var(--font-mono)' }}>{val}/5</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
