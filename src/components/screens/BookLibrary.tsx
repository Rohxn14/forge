import { useState, useEffect } from 'react';
import { useForgeStore } from '../../store/useForgeStore';
import { api } from '../../api/client';
import { readingDomain } from '../../domains/reading';
import type { BookRating } from '../../domains/reading';
import { BookRatingDisplay } from '../ui/BookRatingDisplay';
import { BookRatingInput } from '../ui/BookRatingInput';
import '../../styles/theme.css';

interface BookSummary {
  id: string;
  bookId?: string | null;
  timestamp: string;
  title: string;
  author: string;
  description: string;
  coverUrl?: string | null;
  ratings?: BookRating | null;
  overallRating?: number | null;
}

const DEFAULT_RATING: BookRating = {
  writing: 4,
  content: 4,
  structure: 4,
  impact: 4
};

export function BookLibraryScreen() {
  const [summaries, setSummaries] = useState<BookSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedBook, setSelectedBook] = useState<BookSummary | null>(null);

  // State for rating an existing book
  const [ratingTarget, setRatingTarget] = useState<BookSummary | null>(null);
  const [ratingValues, setRatingValues] = useState<BookRating>(DEFAULT_RATING);

  const { setScreen, showToast } = useForgeStore();

  useEffect(() => {
    loadSummaries();
  }, []);

  const loadSummaries = async () => {
    setIsLoading(true);
    try {
      const data = await api.getBookSummaries();
      setSummaries(data);
    } catch (error) {
      console.error('Error loading summaries:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveRating = async () => {
    if (!ratingTarget) return;

    const targetId = ratingTarget.bookId || ratingTarget.id;
    try {
      await readingDomain.rateBook(targetId, ratingValues);
      showToast(`Rating locked for "${ratingTarget.title}"! ★`);
      setRatingTarget(null);
      setRatingValues(DEFAULT_RATING);
      if (selectedBook && (selectedBook.id === ratingTarget.id || selectedBook.bookId === targetId)) {
        setSelectedBook(null);
      }
      await loadSummaries();
    } catch (error) {
      showToast('Failed to rate book', 'error');
    }
  };

  if (isLoading) {
    return (
      <div className="ice-screen">
        <div className="container">
          <h2 className="ice-text">Loading library...</h2>
        </div>
      </div>
    );
  }

  return (
    <div className="ice-screen">
      <div className="container">

        <div style={{ marginBottom: 'var(--space-xl)' }}>
          <button
            onClick={() => setScreen('home')}
            className="btn btn-fire"
            style={{ marginBottom: 'var(--space-md)', padding: 'var(--space-sm) var(--space-md)' }}
          >
            ← Back
          </button>

          <h1 className="ice-text" style={{ fontSize: '72px' }}>
            LIBRARY
          </h1>
          <p style={{ color: 'var(--frost)', fontSize: '18px' }}>
            {summaries.length} books with summaries & ratings
          </p>
        </div>

        {summaries.length === 0 ? (
          <div style={{
            background: 'rgba(10, 42, 74, 0.4)',
            border: '2px solid var(--steel)',
            padding: 'var(--space-xl)',
            textAlign: 'center'
          }}>
            <p style={{ color: 'var(--frost)', fontSize: '18px' }}>
              No book summaries yet. Finish a book and write a summary to see it here.
            </p>
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
            gap: 'var(--space-md)'
          }}>
            {summaries.map(book => (
              <div
                key={book.id}
                onClick={() => setSelectedBook(book)}
                style={{
                  background: 'rgba(10, 42, 74, 0.3)',
                  border: '2px solid var(--steel)',
                  padding: 'var(--space-lg)',
                  cursor: 'pointer',
                  transition: 'all 0.3s',
                  borderRadius: '6px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between'
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = 'var(--frost)';
                  e.currentTarget.style.transform = 'translateY(-4px)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = 'var(--steel)';
                  e.currentTarget.style.transform = 'translateY(0)';
                }}
              >
                <div>
                  <div style={{
                    display: 'flex',
                    gap: 'var(--space-md)',
                    marginBottom: 'var(--space-md)'
                  }}>
                    {book.coverUrl ? (
                      <img
                        src={book.coverUrl}
                        alt={book.title}
                        style={{ width: '60px', height: '90px', objectFit: 'cover', flexShrink: 0, borderRadius: '4px' }}
                      />
                    ) : (
                      <div style={{
                        width: '60px',
                        height: '90px',
                        background: 'var(--gray-dark)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '28px',
                        flexShrink: 0,
                        borderRadius: '4px'
                      }}>
                        📚
                      </div>
                    )}
                    <div style={{ flex: 1 }}>
                      <h3 style={{
                        color: 'var(--frost)',
                        fontFamily: 'var(--font-display)',
                        fontSize: '20px',
                        marginBottom: 'var(--space-xs)'
                      }}>
                        {book.title}
                      </h3>
                      <p style={{ color: 'var(--gray-light)', fontSize: '14px' }}>
                        {book.author}
                      </p>

                      <div style={{ marginTop: '8px' }}>
                        {book.ratings || book.overallRating ? (
                          <BookRatingDisplay ratings={book.ratings} overallRating={book.overallRating} compact />
                        ) : (
                          <span style={{
                            fontSize: '11px',
                            color: 'var(--ember)',
                            background: 'rgba(255, 107, 0, 0.1)',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            border: '1px solid rgba(255, 107, 0, 0.3)'
                          }}>
                            Unrated
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <p style={{
                    color: 'var(--frost)',
                    fontSize: '14px',
                    lineHeight: '1.6',
                    opacity: 0.8,
                    display: '-webkit-box',
                    WebkitLineClamp: 3,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden'
                  }}>
                    {book.description}
                  </p>
                </div>

                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: 'var(--space-md)',
                  paddingTop: 'var(--space-xs)',
                  borderTop: '1px solid rgba(255,255,255,0.05)'
                }}>
                  <span style={{ color: 'var(--gray-mid)', fontSize: '12px' }}>
                    {new Date(book.timestamp).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric'
                    })}
                  </span>
                  <span style={{ color: 'var(--steel)', fontSize: '12px' }}>
                    View Summary →
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {selectedBook && (
          <div style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 'var(--space-lg)'
          }}
            onClick={() => setSelectedBook(null)}
          >
            <div
              style={{
                background: 'var(--glacier)',
                border: '2px solid var(--steel)',
                padding: 'var(--space-xl)',
                width: '100%',
                maxWidth: '720px',
                maxHeight: '85vh',
                overflowY: 'auto',
                borderRadius: '8px'
              }}
              onClick={e => e.stopPropagation()}
            >
              <div style={{
                display: 'flex',
                gap: 'var(--space-lg)',
                marginBottom: 'var(--space-lg)',
                paddingBottom: 'var(--space-lg)',
                borderBottom: '2px solid var(--steel)'
              }}>
                {selectedBook.coverUrl ? (
                  <img
                    src={selectedBook.coverUrl}
                    alt={selectedBook.title}
                    style={{ width: '90px', height: '135px', objectFit: 'cover', flexShrink: 0, borderRadius: '4px' }}
                  />
                ) : (
                  <div style={{
                    width: '90px',
                    height: '135px',
                    background: 'var(--gray-dark)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '40px',
                    flexShrink: 0,
                    borderRadius: '4px'
                  }}>
                    📚
                  </div>
                )}
                <div style={{ flex: 1 }}>
                  <h2 className="ice-text" style={{ fontSize: '32px', marginBottom: 'var(--space-xs)' }}>
                    {selectedBook.title}
                  </h2>
                  <p style={{ color: 'var(--frost)', fontSize: '18px', marginBottom: 'var(--space-xs)' }}>
                    by {selectedBook.author}
                  </p>
                  <p style={{ color: 'var(--gray-light)', fontSize: '14px' }}>
                    Finished: {new Date(selectedBook.timestamp).toLocaleDateString('en-US', {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric'
                    })}
                  </p>

                  <div style={{ marginTop: '12px' }}>
                    {selectedBook.ratings || selectedBook.overallRating ? (
                      <BookRatingDisplay ratings={selectedBook.ratings} overallRating={selectedBook.overallRating} compact />
                    ) : (
                      <button
                        onClick={() => {
                          setRatingTarget(selectedBook);
                          setRatingValues(DEFAULT_RATING);
                        }}
                        className="btn btn-fire"
                        style={{ padding: '6px 14px', fontSize: '13px' }}
                      >
                        + Add Book Rating ★
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {selectedBook.ratings && (
                <BookRatingDisplay ratings={selectedBook.ratings} overallRating={selectedBook.overallRating} />
              )}

              <h3 className="ice-text" style={{ fontSize: '22px', marginBottom: 'var(--space-sm)' }}>
                MY SUMMARY
              </h3>
              <p style={{
                color: 'var(--frost)',
                fontSize: '15px',
                lineHeight: '1.8',
                fontFamily: 'var(--font-mono)',
                whiteSpace: 'pre-wrap',
                background: 'rgba(0,0,0,0.2)',
                padding: 'var(--space-md)',
                borderRadius: '6px',
                border: '1px solid rgba(255,255,255,0.05)'
              }}>
                {selectedBook.description}
              </p>

              <button
                onClick={() => setSelectedBook(null)}
                className="btn btn-ice"
                style={{ width: '100%', marginTop: 'var(--space-xl)' }}
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* Rating modal for unrated books */}
        {ratingTarget && (
          <div style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100,
            padding: 'var(--space-lg)'
          }}>
            <div style={{
              background: 'var(--ash)',
              border: '2px solid var(--ember)',
              padding: 'var(--space-xl)',
              width: '100%',
              maxWidth: '600px',
              borderRadius: '8px'
            }}>
              <h3 className="fire-text" style={{ fontSize: '26px', marginBottom: 'var(--space-xs)' }}>
                RATE BOOK
              </h3>
              <p style={{ color: 'var(--frost)', fontSize: '18px', fontWeight: 'bold', marginBottom: 'var(--space-sm)' }}>
                {ratingTarget.title} <span style={{ color: 'var(--gray-light)', fontSize: '14px', fontWeight: 'normal' }}>by {ratingTarget.author}</span>
              </p>
              <p style={{ color: 'var(--gray-light)', fontSize: '13px', marginBottom: 'var(--space-md)' }}>
                Once submitted, this rating will be locked and saved permanently.
              </p>

              <BookRatingInput ratings={ratingValues} onChange={setRatingValues} />

              <div style={{ display: 'flex', gap: 'var(--space-md)', marginTop: 'var(--space-md)' }}>
                <button onClick={handleSaveRating} className="btn btn-fire" style={{ flex: 1 }}>
                  Save & Lock Rating ★
                </button>
                <button onClick={() => setRatingTarget(null)} className="btn btn-ice" style={{ flex: 1 }}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
