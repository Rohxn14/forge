import { useState } from 'react';
import { X } from 'lucide-react';
import { RATING_METRICS, emptyRating } from '../../domains/ratingMetrics';
import { readingDomain } from '../../domains/reading';
import { useForgeStore } from '../../store/useForgeStore';
import { BookRatingInput } from './BookRatingInput';

interface RateBookDialogProps {
  book: { id: string; title: string; author: string };
  onClose: () => void;
  /** Called after the rating was saved */
  onRated: () => void;
}

/** One-time rating dialog: every metric must be set, and a second click confirms. */
export function RateBookDialog({ book, onClose, onRated }: RateBookDialogProps) {
  const { showToast } = useForgeStore();
  const [ratings, setRatings] = useState(emptyRating);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  const complete = RATING_METRICS.every(m => ratings[m.key] > 0);

  const save = async () => {
    setSaving(true);
    try {
      await readingDomain.rateBook(book.id, ratings);
      showToast(`Rated "${book.title}". It's locked now.`);
      onRated();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to rate book', 'error');
      setConfirming(false);
      setSaving(false);
    }
  };

  return (
    <div className="palette-backdrop" style={{ alignItems: 'center', paddingTop: 0, zIndex: 11000 }} onMouseDown={onClose}>
      <div className="modal card" role="dialog" aria-label={`Rate ${book.title}`} onMouseDown={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <h2 style={{ marginBottom: 2 }}>Rate this book</h2>
            <p style={{ margin: 0 }}><strong style={{ color: 'var(--text)' }}>{book.title}</strong> · {book.author}</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>

        <div style={{ margin: 'var(--space-md) 0 var(--space-sm)' }}>
          <BookRatingInput ratings={ratings} onChange={r => { setRatings(r); setConfirming(false); }} disabled={saving} />
        </div>

        <p style={{ fontSize: 13, color: confirming ? 'var(--accent)' : 'var(--text-faint)' }}>
          {confirming ? 'Last check: a book can only be rated once, and this can’t be edited later.' : 'Rate every metric from 1 to 5. A rating can’t be changed once saved.'}
        </p>

        <div style={{ display: 'flex', gap: 8 }}>
          {confirming ? (
            <button className="btn btn-fire" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Yes, lock this rating'}</button>
          ) : (
            <button className="btn btn-fire" onClick={() => setConfirming(true)} disabled={!complete}>Save rating</button>
          )}
          <button className="btn btn-ghost" onClick={confirming ? () => setConfirming(false) : onClose}>{confirming ? 'Go back' : 'Cancel'}</button>
        </div>
      </div>
    </div>
  );
}
