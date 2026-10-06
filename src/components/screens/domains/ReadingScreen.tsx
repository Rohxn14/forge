import { useState, useEffect, useRef } from 'react';
import { useForgeStore } from '../../../store/useForgeStore';
import { readingDomain } from '../../../domains/reading';
import type { Book, BookSearchResult, BookRating } from '../../../domains/reading';
import { BookRatingInput } from '../../ui/BookRatingInput';
import { BookRatingDisplay } from '../../ui/BookRatingDisplay';
import '../../../styles/theme.css';

const DEFAULT_RATING: BookRating = {
  writing: 4,
  content: 4,
  structure: 4,
  impact: 4
};

export function ReadingScreen() {
  const [activeBook, setActiveBook] = useState<Book | null>(null);
  const [allBooks, setAllBooks] = useState<Book[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddBook, setShowAddBook] = useState(false);
  const [addAsCompleted, setAddAsCompleted] = useState(false);
  const [showFinishModal, setShowFinishModal] = useState(false);

  // Rating state for adding/finishing book
  const [ratings, setRatings] = useState<BookRating>(DEFAULT_RATING);

  // State for rating an existing unrated book
  const [ratingBookTarget, setRatingBookTarget] = useState<Book | null>(null);
  const [existingBookRatings, setExistingBookRatings] = useState<BookRating>(DEFAULT_RATING);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<BookSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedBook, setSelectedBook] = useState<BookSearchResult | null>(null);
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [description, setDescription] = useState('');
  const [pagesRead, setPagesRead] = useState('');

  const { completeTask, setScreen, showToast } = useForgeStore();

  useEffect(() => {
    loadBooks();
  }, []);

  const loadBooks = async () => {
    setIsLoading(true);
    try {
      const books = await readingDomain.getAllBooks();
      setAllBooks(books);
      const active = books.find((b: Book) => b.status === 'active') || null;
      setActiveBook(active);
    } catch (error) {
      console.error('Error loading books:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddBook = async () => {
    if (!selectedBook) {
      showToast('Please search and select a book', 'error');
      return;
    }

    try {
      if (addAsCompleted) {
        if (!description.trim()) {
          showToast('Please write a brief description', 'error');
          return;
        }
        await readingDomain.addCompletedBook(
          selectedBook.title,
          selectedBook.author,
          description,
          selectedBook.coverUrl || undefined,
          ratings
        );
        showToast(`"${selectedBook.title}" added & rated! ✓`);
      } else {
        await readingDomain.startBook(
          selectedBook.title,
          selectedBook.author,
          selectedBook.coverUrl || undefined
        );
        showToast(`Started reading "${selectedBook.title}"! ✓`);
      }

      setShowAddBook(false);
      setSelectedBook(null);
      setSearchQuery('');
      setDescription('');
      setAddAsCompleted(false);
      setRatings(DEFAULT_RATING);
      await loadBooks();
    } catch (error) {
      showToast('Failed to add book', 'error');
    }
  };

  const handleLogSession = async () => {
    if (!activeBook || !pagesRead) {
      showToast('Please enter pages read', 'error');
      return;
    }

    try {
      await readingDomain.logSession(
        activeBook.id,
        parseInt(pagesRead),
      );
      await completeTask('read');
      showToast(`Reading session logged! ${pagesRead} pages ✓`);
      setPagesRead('');
      setTimeout(() => setScreen('home'), 1000);
    } catch (error) {
      showToast('Failed to log session', 'error');
    }
  };

  const handleFinishBook = async () => {
    if (!activeBook) return;
    if (!description.trim()) {
      showToast('Please write a brief description', 'error');
      return;
    }

    try {
      await readingDomain.finishBook(activeBook.id, description, ratings);
      showToast(`"${activeBook.title}" marked as finished & rated! 🎉`);
      setShowFinishModal(false);
      setDescription('');
      setRatings(DEFAULT_RATING);
      await loadBooks();
    } catch (error) {
      showToast('Failed to finish book', 'error');
    }
  };

  const handleSaveExistingRating = async () => {
    if (!ratingBookTarget) return;

    try {
      await readingDomain.rateBook(ratingBookTarget.id, existingBookRatings);
      showToast(`Rating locked for "${ratingBookTarget.title}"! ★`);
      setRatingBookTarget(null);
      setExistingBookRatings(DEFAULT_RATING);
      await loadBooks();
    } catch (error) {
      showToast('Failed to rate book', 'error');
    }
  };

  if (isLoading) {
    return (
      <div className="fire-screen">
        <div className="container">
          <h2 className="fire-text">Loading...</h2>
        </div>
      </div>
    );
  }

  const completedBooks = allBooks.filter(b => b.status === 'completed');

  return (
    <div className="fire-screen">
      <div className="container">

        <div style={{ marginBottom: 'var(--space-xl)' }}>
          <button
            onClick={() => setScreen('home')}
            className="btn btn-ice"
            style={{ marginBottom: 'var(--space-md)', padding: 'var(--space-sm) var(--space-md)' }}
          >
            ← Back
          </button>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h1 className="fire-text" style={{ fontSize: '72px' }}>READ</h1>
              <p style={{ color: 'var(--frost)', fontSize: '18px' }}>
                {completedBooks.length > 0 ? `${completedBooks.length} books completed` : 'Track your daily reading'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
              <button
                onClick={() => setScreen('book-library')}
                className="btn btn-ice"
              >
                📚 My Library
              </button>
              <button
                onClick={() => { setShowAddBook(true); setAddAsCompleted(true); }}
                className="btn btn-ice"
              >
                + Add Completed Book
              </button>
            </div>
          </div>
        </div>

        {showAddBook && (
          <div style={{
            background: 'rgba(255, 255, 255, 0.05)',
            border: '2px solid var(--gray-dark)',
            padding: 'var(--space-xl)',
            marginBottom: 'var(--space-xl)',
            borderRadius: '8px'
          }}>
            <h3 className="fire-text" style={{ fontSize: '28px', marginBottom: 'var(--space-lg)' }}>
              {addAsCompleted ? 'ADD COMPLETED BOOK' : 'START NEW BOOK'}
            </h3>

            <div style={{ marginBottom: 'var(--space-md)', position: 'relative' }}>
              <label style={{ display: 'block', color: 'var(--frost)', marginBottom: 'var(--space-xs)' }}>
                Search Book Title
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  className="input"
                  value={searchQuery}
                  onChange={(e) => {
                    const value = e.target.value;
                    setSearchQuery(value);
                    setSelectedBook(null);
                    if (searchTimeoutRef.current) {
                      clearTimeout(searchTimeoutRef.current);
                    }
                    if (value.trim().length < 3) {
                      setSearchResults([]);
                      return;
                    }
                    searchTimeoutRef.current = setTimeout(async () => {
                      setIsSearching(true);
                      try {
                        const results = await readingDomain.searchBooks(value);
                        setSearchResults(results);
                      } catch (error) {
                        showToast('Search failed', 'error');
                      } finally {
                        setIsSearching(false);
                      }
                    }, 500);
                  }}
                  placeholder="Start typing a book title..."
                />
                {isSearching && (
                  <div style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--frost)',
                    fontSize: '14px'
                  }}>
                    Searching...
                  </div>
                )}
              </div>

              {searchResults.length > 0 && !selectedBook && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  background: 'var(--ash)',
                  border: '2px solid var(--ember)',
                  zIndex: 100,
                  maxHeight: '350px',
                  overflowY: 'auto'
                }}>
                  {searchResults.map((result, idx) => (
                    <div
                      key={idx}
                      onClick={() => {
                        setSelectedBook(result);
                        setSearchQuery(result.title);
                        setSearchResults([]);
                      }}
                      style={{
                        padding: 'var(--space-md)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 'var(--space-md)',
                        borderBottom: '1px solid var(--gray-dark)',
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,69,0,0.15)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      {result.coverUrl ? (
                        <img
                          src={result.coverUrl}
                          alt={result.title}
                          style={{ width: '35px', height: '52px', objectFit: 'cover', flexShrink: 0 }}
                        />
                      ) : (
                        <div style={{
                          width: '35px',
                          height: '52px',
                          background: 'var(--gray-dark)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          fontSize: '20px'
                        }}>
                          📚
                        </div>
                      )}
                      <div>
                        <p style={{ color: 'var(--frost)', fontSize: '15px', fontWeight: 'bold', marginBottom: '2px' }}>
                          {result.title}
                        </p>
                        <p style={{ color: 'var(--gray-light)', fontSize: '13px' }}>
                          {result.author}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {selectedBook && (
              <div style={{
                padding: 'var(--space-md)',
                background: 'rgba(255, 69, 0, 0.1)',
                border: '2px solid var(--ember)',
                marginBottom: 'var(--space-md)',
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--space-md)',
                borderRadius: '6px'
              }}>
                {selectedBook.coverUrl ? (
                  <img
                    src={selectedBook.coverUrl}
                    alt={selectedBook.title}
                    style={{ width: '50px', height: '75px', objectFit: 'cover' }}
                  />
                ) : (
                  <div style={{
                    width: '50px',
                    height: '75px',
                    background: 'var(--gray-dark)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '24px',
                    flexShrink: 0
                  }}>
                    📚
                  </div>
                )}
                <div>
                  <p style={{ color: 'var(--ember)', fontFamily: 'var(--font-display)', fontSize: '18px' }}>
                    ✓ SELECTED
                  </p>
                  <p style={{ color: 'var(--frost)', fontWeight: 'bold' }}>{selectedBook.title}</p>
                  <p style={{ color: 'var(--gray-light)', fontSize: '14px' }}>{selectedBook.author}</p>
                </div>
              </div>
            )}

            <div style={{
              marginBottom: 'var(--space-lg)',
              padding: 'var(--space-md)',
              background: 'rgba(168, 216, 234, 0.05)',
              border: '1px solid var(--steel)',
              borderRadius: '6px'
            }}>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                cursor: 'pointer',
                color: 'var(--frost)'
              }}>
                <input
                  type="checkbox"
                  checked={addAsCompleted}
                  onChange={(e) => setAddAsCompleted(e.target.checked)}
                  style={{ marginRight: 'var(--space-sm)', width: '20px', height: '20px' }}
                />
                <span>I've already read this book (mark as completed & rate)</span>
              </label>
            </div>

            {addAsCompleted && (
              <>
                <div style={{ marginBottom: 'var(--space-lg)' }}>
                  <label style={{ display: 'block', color: 'var(--frost)', marginBottom: 'var(--space-xs)' }}>
                    Brief Description / Key Takeaway
                  </label>
                  <textarea
                    className="input"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="What was this book about? What did you learn from it?"
                    rows={4}
                    style={{ resize: 'vertical' }}
                  />
                </div>

                <BookRatingInput ratings={ratings} onChange={setRatings} />
              </>
            )}

            <div style={{ display: 'flex', gap: 'var(--space-md)', marginTop: 'var(--space-lg)' }}>
              <button onClick={handleAddBook} className="btn btn-fire" style={{ flex: 1 }}>
                {addAsCompleted ? 'Add as Completed & Save Rating' : 'Start Reading'}
              </button>
              <button onClick={() => {
                setShowAddBook(false);
                setSelectedBook(null);
                setSearchQuery('');
                setSearchResults([]);
                setDescription('');
                setRatings(DEFAULT_RATING);
              }} className="btn btn-ice" style={{ flex: 1 }}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {activeBook && (
          <div style={{
            background: 'rgba(255, 69, 0, 0.05)',
            border: '2px solid var(--ember)',
            padding: 'var(--space-xl)',
            marginBottom: 'var(--space-xl)',
            borderRadius: '8px'
          }}>
            <h3 className="fire-text" style={{ fontSize: '28px', marginBottom: 'var(--space-sm)' }}>
              CURRENTLY READING
            </h3>
            <h4 style={{ color: 'var(--frost)', fontSize: '24px', marginBottom: 'var(--space-xs)' }}>
              {activeBook.title}
            </h4>
            <p style={{ color: 'var(--gray-light)', fontSize: '16px', marginBottom: 'var(--space-lg)' }}>
              by {activeBook.author}
            </p>

            <div style={{ marginBottom: 'var(--space-md)' }}>
              <label style={{ display: 'block', color: 'var(--frost)', marginBottom: 'var(--space-xs)' }}>
                Pages Read Today
              </label>
              <input
                type="number"
                className="input"
                value={pagesRead}
                onChange={(e) => setPagesRead(e.target.value)}
                placeholder="25"
              />
            </div>

            <div style={{ display: 'flex', gap: 'var(--space-md)' }}>
              <button onClick={handleLogSession} className="btn btn-fire" style={{ flex: 1 }}>
                Log Session
              </button>
              <button
                onClick={() => setShowFinishModal(true)}
                className="btn btn-ice"
              >
                Mark Finished & Rate
              </button>
            </div>
          </div>
        )}

        {!activeBook && !showAddBook && (
          <div style={{
            background: 'rgba(255, 69, 0, 0.05)',
            border: '2px solid var(--gray-dark)',
            padding: 'var(--space-xl)',
            textAlign: 'center',
            marginBottom: 'var(--space-xl)',
            borderRadius: '8px'
          }}>
            <h3 className="fire-text" style={{ fontSize: '32px', marginBottom: 'var(--space-md)' }}>
              NO ACTIVE BOOK
            </h3>
            <button
              onClick={() => { setShowAddBook(true); setAddAsCompleted(false); }}
              className="btn btn-fire"
            >
              Start New Book
            </button>
          </div>
        )}

        {showFinishModal && activeBook && (
          <div style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 'var(--space-lg)'
          }}>
            <div style={{
              background: 'var(--ash)',
              border: '2px solid var(--ember)',
              padding: 'var(--space-xl)',
              width: '100%',
              maxWidth: '650px',
              maxHeight: '90vh',
              overflowY: 'auto',
              borderRadius: '8px'
            }}>
              <h3 className="fire-text" style={{ fontSize: '28px', marginBottom: 'var(--space-md)' }}>
                FINISHED: {activeBook.title}
              </h3>
              <p style={{ color: 'var(--frost)', marginBottom: 'var(--space-md)' }}>
                Write a brief description or key takeaway from this book:
              </p>
              <textarea
                className="input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What did you learn? What was the most impactful idea?"
                rows={4}
                style={{ resize: 'vertical', marginBottom: 'var(--space-md)' }}
              />

              <BookRatingInput ratings={ratings} onChange={setRatings} />

              <div style={{ display: 'flex', gap: 'var(--space-md)', marginTop: 'var(--space-md)' }}>
                <button onClick={handleFinishBook} className="btn btn-fire" style={{ flex: 1 }}>
                  Submit Summary & Lock Rating ✓
                </button>
                <button onClick={() => setShowFinishModal(false)} className="btn btn-ice" style={{ flex: 1 }}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal to rate an existing unrated book */}
        {ratingBookTarget && (
          <div style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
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
                RATE COMPLETED BOOK
              </h3>
              <p style={{ color: 'var(--frost)', fontSize: '18px', fontWeight: 'bold', marginBottom: 'var(--space-sm)' }}>
                {ratingBookTarget.title} <span style={{ color: 'var(--gray-light)', fontSize: '14px', fontWeight: 'normal' }}>by {ratingBookTarget.author}</span>
              </p>
              <p style={{ color: 'var(--gray-light)', fontSize: '13px', marginBottom: 'var(--space-md)' }}>
                Once submitted, this rating will be locked and saved permanently.
              </p>

              <BookRatingInput ratings={existingBookRatings} onChange={setExistingBookRatings} />

              <div style={{ display: 'flex', gap: 'var(--space-md)', marginTop: 'var(--space-md)' }}>
                <button onClick={handleSaveExistingRating} className="btn btn-fire" style={{ flex: 1 }}>
                  Save & Lock Rating ★
                </button>
                <button onClick={() => setRatingBookTarget(null)} className="btn btn-ice" style={{ flex: 1 }}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {completedBooks.length > 0 && (
          <div style={{
            background: 'rgba(168, 216, 234, 0.05)',
            border: '2px solid var(--steel)',
            padding: 'var(--space-xl)',
            borderRadius: '8px'
          }}>
            <h3 className="ice-text" style={{ fontSize: '28px', marginBottom: 'var(--space-lg)' }}>
              COMPLETED BOOKS ({completedBooks.length})
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
              {completedBooks.map(book => (
                <div key={book.id} style={{
                  padding: 'var(--space-md)',
                  background: 'rgba(10, 42, 74, 0.3)',
                  border: '1px solid var(--steel)',
                  borderRadius: '6px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 'var(--space-md)'
                }}>
                  <div>
                    <h4 style={{ color: 'var(--frost)', fontSize: '18px', margin: 0 }}>{book.title}</h4>
                    <p style={{ color: 'var(--gray-light)', fontSize: '14px', margin: '4px 0 0 0' }}>{book.author}</p>
                  </div>

                  <div>
                    {book.ratings || book.overallRating ? (
                      <BookRatingDisplay ratings={book.ratings} overallRating={book.overallRating} compact />
                    ) : (
                      <button
                        onClick={() => {
                          setRatingBookTarget(book);
                          setExistingBookRatings(DEFAULT_RATING);
                        }}
                        className="btn btn-fire"
                        style={{ padding: '6px 14px', fontSize: '13px' }}
                      >
                        + Add Rating ★
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
