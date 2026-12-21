import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookCopy, Bookmark, BookmarkPlus, BookOpen, BookPlus, Check, Library, Play, Search, X } from 'lucide-react';
import { useForgeStore } from '../../../store/useForgeStore';
import { findSameBook, readingDomain } from '../../../domains/reading';
import type { Book, BookSearchResult } from '../../../domains/reading';
import { BookRatingDisplay } from '../../ui/BookRatingDisplay';
import { RateBookDialog } from '../../ui/RateBookDialog';
import { BackButton } from '../../ui/BackButton';

type PickerMode = 'start' | 'shelf' | 'wishlist' | 'completed';

const PICKER_TITLE: Record<PickerMode, string> = {
  start: 'Start a book',
  shelf: 'Add to your shelf',
  wishlist: 'Add to your wishlist',
  completed: "Add a book you've finished",
};

export function ReadingScreen() {
  const { completeTask, setScreen, showToast, confirm } = useForgeStore();
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [picker, setPicker] = useState<PickerMode | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [summary, setSummary] = useState('');
  const [ratingTarget, setRatingTarget] = useState<Book | null>(null);
  const [view, setView] = useState<'main' | 'shelf' | 'wishlist'>('main');

  const load = useCallback(async () => {
    try {
      setBooks(await readingDomain.getAllBooks());
    } catch {
      showToast('Could not load books. Is the server running?', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  const activeBook = books.find(b => b.status === 'active') ?? null;
  const wishlist = books.filter(b => b.status === 'wishlist').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const shelf = books.filter(b => b.status === 'shelf').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const paused = books.filter(b => b.status === 'paused');
  const completed = books.filter(b => b.status === 'completed');

  const run = async (fn: () => Promise<void>) => {
    try { await fn(); } catch (e) { showToast(e instanceof Error ? e.message : 'Something went wrong', 'error'); }
  };

  const startExisting = (book: Book) => run(async () => {
    await readingDomain.startExistingBook(book);
    showToast(`${book.status === 'paused' ? 'Resumed' : 'Started'} "${book.title}"`);
    setPicker(null);
    await load();
  });

  const moveToShelf = (book: Book) => run(async () => {
    await readingDomain.moveToShelf(book.id);
    showToast(`"${book.title}" moved to your shelf`);
    setPicker(null);
    await load();
  });

  const removeFromWishlist = async (book: Book) => {
    if (!await confirm({ title: `Remove "${book.title}" from your wishlist?`, confirmLabel: 'Remove', danger: true })) return;
    run(async () => { await readingDomain.removeFromWishlist(book.id); await load(); });
  };

  const removeFromShelf = async (book: Book) => {
    if (!await confirm({ title: `Remove "${book.title}" from your shelf?`, confirmLabel: 'Remove', danger: true })) return;
    run(async () => { await readingDomain.removeFromShelf(book.id); await load(); });
  };

  const logToday = () => run(async () => {
    if (!activeBook) return;
    await readingDomain.logSession(activeBook.id);
    await completeTask('read');
    showToast("Today's reading logged ✓");
    setTimeout(() => setScreen('home'), 800);
  });

  const finish = () => run(async () => {
    if (!activeBook) return;
    if (!summary.trim()) { showToast('Write a short summary or key takeaway first', 'error'); return; }
    await readingDomain.finishBook(activeBook.id, summary.trim());
    showToast(`"${activeBook.title}" finished! 🎉 Rate it below.`);
    setFinishing(false);
    setSummary('');
    await load();
  });

  if (loading) return <div className="container"><p>Loading…</p></div>;

  if (view === 'wishlist') {
    return (
      <div className="container screen-fade">
        <button className="btn btn-ghost" onClick={() => { setPicker(null); setView('main'); }} style={{ marginBottom: 'var(--space-sm)', padding: '6px 10px' }}>
          <ArrowLeft size={16} /> Read
        </button>
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div className="eyebrow">Books you want to read or buy</div>
            <h1 style={{ marginBottom: 4 }}>Wishlist</h1>
            <p style={{ margin: 0 }}>{wishlist.length} book{wishlist.length === 1 ? '' : 's'} saved</p>
          </div>
          <button className="btn btn-fire" onClick={() => setPicker('wishlist')}><BookmarkPlus size={16} /> Add to wishlist</button>
        </div>

        {picker && (
          <BookPicker
            mode={picker}
            books={books}
            activeBook={activeBook}
            onPickExisting={startExisting}
            onMoveToShelf={moveToShelf}
            onClose={() => setPicker(null)}
            onDone={async () => { setPicker(null); await load(); }}
          />
        )}

        {wishlist.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: 'var(--space-xl)' }}>
            <h3>Your wishlist is empty</h3>
            <p>Record books you come across daily here, and move them to your shelf once you buy them.</p>
            <button className="btn btn-fire" onClick={() => setPicker('wishlist')}><BookmarkPlus size={16} /> Add to wishlist</button>
          </div>
        ) : (
          <div className="shelf-wall">
            {wishlist.map(b => (
              <div key={b.id} className="card shelf-tile">
                <BookCover book={b} size="lg" />
                <strong className="clamp-2" title={b.title}>{b.title}</strong>
                <span className="shelf-author">{b.author}</span>
                <span className="shelf-date">Added {new Date(b.createdAt).toLocaleDateString()}</span>
                <div style={{ display: 'flex', gap: 4, justifyContent: 'center', alignItems: 'center' }}>
                  <button className="btn btn-ice btn-sm" onClick={() => moveToShelf(b)}><BookCopy size={14} /> Move to shelf</button>
                  <button className="icon-btn" title="Remove from wishlist" aria-label={`Remove ${b.title} from wishlist`} onClick={() => removeFromWishlist(b)}><X size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (view === 'shelf') {
    return (
      <div className="container screen-fade">
        <button className="btn btn-ghost" onClick={() => { setPicker(null); setView('main'); }} style={{ marginBottom: 'var(--space-sm)', padding: '6px 10px' }}>
          <ArrowLeft size={16} /> Read
        </button>
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div className="eyebrow">Books you own but haven't started</div>
            <h1 style={{ marginBottom: 4 }}>Shelf</h1>
            <p style={{ margin: 0 }}>{shelf.length} book{shelf.length === 1 ? '' : 's'} waiting</p>
          </div>
          <button className="btn btn-fire" onClick={() => setPicker('shelf')}><BookPlus size={16} /> Add to shelf</button>
        </div>

        {picker && (
          <BookPicker
            mode={picker}
            books={books}
            activeBook={activeBook}
            onPickExisting={startExisting}
            onMoveToShelf={moveToShelf}
            onClose={() => setPicker(null)}
            onDone={async () => { setPicker(null); await load(); }}
          />
        )}

        {shelf.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: 'var(--space-xl)' }}>
            <h3>Your shelf is empty</h3>
            <p>Add the books you buy here, and picking the next one is a single click.</p>
            <button className="btn btn-fire" onClick={() => setPicker('shelf')}><BookPlus size={16} /> Add to shelf</button>
          </div>
        ) : (
          <div className="shelf-wall">
            {shelf.map(b => (
              <div key={b.id} className="card shelf-tile">
                <BookCover book={b} size="lg" />
                <strong className="clamp-2" title={b.title}>{b.title}</strong>
                <span className="shelf-author">{b.author}</span>
                <span className="shelf-date">Added {new Date(b.createdAt).toLocaleDateString()}</span>
                <div style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
                  <button className="btn btn-ice" style={{ padding: '6px 12px' }} onClick={() => { startExisting(b); setView('main'); }}><Play size={14} /> Start</button>
                  <button className="icon-btn" title="Remove from shelf" aria-label={`Remove ${b.title} from shelf`} onClick={() => removeFromShelf(b)}><X size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="container screen-fade">
      <BackButton />
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">Daily task</div>
          <h1 style={{ marginBottom: 4 }}>Read</h1>
          <p style={{ margin: 0 }}>{completed.length} finished · {shelf.length} on your shelf · {wishlist.length} on your wishlist</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-ice" onClick={() => { setPicker(null); setView('wishlist'); }}><Bookmark size={16} /> Wishlist ({wishlist.length})</button>
          <button className="btn btn-fire" onClick={() => { setPicker(null); setView('shelf'); }}><BookCopy size={16} /> Shelf ({shelf.length})</button>
          <button className="btn btn-ice" onClick={() => setPicker('completed')}><Check size={16} /> Add finished book</button>
          <button className="btn btn-ghost" onClick={() => setScreen('book-library')}><Library size={16} /> Library</button>
        </div>
      </div>

      {picker && (
        <BookPicker
          mode={picker}
          books={books}
          activeBook={activeBook}
          onPickExisting={startExisting}
          onMoveToShelf={moveToShelf}
          onClose={() => setPicker(null)}
          onDone={async () => { setPicker(null); await load(); }}
        />
      )}

      {/* Currently reading */}
      {activeBook ? (
        <div className="card reading-now">
          <BookCover book={activeBook} size="lg" />
          <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 10, alignContent: 'start' }}>
            <div className="eyebrow" style={{ margin: 0 }}>Currently reading</div>
            <div>
              <h2 style={{ margin: 0 }}>{activeBook.title}</h2>
              <p style={{ margin: 0 }}>by {activeBook.author}</p>
            </div>
            {finishing ? (
              <div style={{ display: 'grid', gap: 10 }}>
                <textarea rows={4} autoFocus value={summary} onChange={e => setSummary(e.target.value)}
                  placeholder="What was it about? What's the idea you'll keep?" />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-fire" onClick={finish}>Save summary &amp; finish</button>
                  <button className="btn btn-ghost" onClick={() => setFinishing(false)}>Cancel</button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-fire" onClick={logToday}><BookOpen size={16} /> I read today</button>
                <button className="btn btn-ice" onClick={() => setFinishing(true)}>Mark finished</button>
                <button className="btn btn-ghost" onClick={() => setPicker('start')}>Switch book</button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="card" style={{ textAlign: 'center', padding: 'var(--space-lg)', marginBottom: 'var(--space-md)' }}>
          <h3>Not reading anything right now</h3>
          <p>{shelf.length > 0 ? `Pick one of the ${shelf.length} book${shelf.length === 1 ? '' : 's'} on your shelf, or find a new one.` : 'Find a book to start.'}</p>
          <button className="btn btn-fire" onClick={() => setPicker('start')}><Play size={16} /> Start a book</button>
        </div>
      )}

      {paused.length > 0 && (
        <>
          <div className="section-title">Paused ({paused.length})</div>
          <div className="shelf-grid">
            {paused.map(b => (
              <div key={b.id} className="card shelf-item">
                <BookCover book={b} />
                <div style={{ minWidth: 0, flex: 1, display: 'grid', gap: 2, alignContent: 'start' }}>
                  <strong className="clamp-2">{b.title}</strong>
                  <span style={{ fontSize: 13, color: 'var(--text-faint)' }}>{b.author}</span>
                  <div style={{ marginTop: 6 }}>
                    <button className="btn btn-ice" style={{ padding: '6px 10px' }} onClick={() => startExisting(b)}><Play size={14} /> Resume</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {completed.length > 0 && (
        <>
          <div className="section-title">Finished ({completed.length})</div>
          <div className="session-list">
            {completed.map(b => (
              <div key={b.id} className="card finished-row">
                <BookCover book={b} size="sm" />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong>{b.title}</strong>
                  <div style={{ fontSize: 13, color: 'var(--text-faint)' }}>{b.author}</div>
                </div>
                {b.ratings || b.overallRating ? (
                  <BookRatingDisplay ratings={b.ratings} overallRating={b.overallRating} compact />
                ) : (
                  <button className="btn btn-fire" style={{ padding: '6px 12px' }} onClick={() => setRatingTarget(b)}>Rate ★</button>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {ratingTarget && <RateBookDialog book={ratingTarget} onClose={() => setRatingTarget(null)} onRated={load} />}
    </div>
  );
}

function BookCover({ book, size = 'md' }: { book: { title: string; coverUrl?: string | null }; size?: 'sm' | 'md' | 'lg' }) {
  return book.coverUrl
    ? <img className={`book-cover ${size}`} src={book.coverUrl} alt="" loading="lazy" />
    : <div className={`book-cover ${size} placeholder`} aria-hidden><BookOpen size={size === 'lg' ? 28 : 18} /></div>;
}

interface BookPickerProps {
  mode: PickerMode;
  books: Book[];
  activeBook: Book | null;
  onPickExisting: (book: Book) => void;
  onMoveToShelf: (book: Book) => void;
  onClose: () => void;
  onDone: () => Promise<void>;
}

/** Search Google Books (or type details manually) and wishlist, shelve, start, or record a finished book. */
function BookPicker({ mode, books, activeBook, onPickExisting, onMoveToShelf, onClose, onDone }: BookPickerProps) {
  const { showToast } = useForgeStore();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<BookSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<{ title: string; author: string; coverUrl?: string | null } | null>(null);
  const [manual, setManual] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualAuthor, setManualAuthor] = useState('');
  const [summary, setSummary] = useState('');
  const [saving, setSaving] = useState(false);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timeout.current) clearTimeout(timeout.current); }, []);

  const pickable = mode === 'start'
    ? books.filter(b => b.status === 'shelf' || b.status === 'paused')
    : [];

  const onQuery = (value: string) => {
    setQuery(value);
    setSelected(null);
    if (timeout.current) clearTimeout(timeout.current);
    if (value.trim().length < 3) { setResults([]); return; }
    timeout.current = setTimeout(async () => {
      setSearching(true);
      try { setResults(await readingDomain.searchBooks(value)); }
      catch { showToast('Search failed', 'error'); }
      finally { setSearching(false); }
    }, 400);
  };

  const candidate = manual
    ? (manualTitle.trim() && manualAuthor.trim() ? { title: manualTitle.trim(), author: manualAuthor.trim(), coverUrl: null } : null)
    : selected;
  const existing = candidate ? findSameBook(books, candidate.title, candidate.author) : undefined;

  /** What confirming will do, given any matching book you already have. */
  const plan: { label?: string; note?: string; blocked?: boolean } | null = (() => {
    if (!candidate) return null;
    if (mode === 'wishlist') {
      if (existing) return { blocked: true, note: `Already in your books (${statusWord(existing.status)}).` };
      return { label: 'Add to wishlist' };
    }
    if (mode === 'shelf') {
      if (existing?.status === 'wishlist') {
        return { label: 'Move from wishlist to shelf', note: "It's on your wishlist, so it will move to your shelf." };
      }
      if (existing) return { blocked: true, note: `Already in your books (${statusWord(existing.status)}).` };
      return { label: 'Add to shelf' };
    }
    if (mode === 'start') {
      if (existing?.status === 'active') return { blocked: true, note: "You're already reading this one." };
      if (existing && (existing.status === 'shelf' || existing.status === 'paused' || existing.status === 'wishlist')) {
        const label = existing.status === 'paused'
          ? 'Resume it'
          : existing.status === 'wishlist'
            ? 'Start it from your wishlist'
            : 'Start it from your shelf';
        return { label, note: `It's ${statusWord(existing.status)}, so that copy will be used.` };
      }
      return { label: 'Start reading', note: existing?.status === 'completed' ? "You've finished this before; this starts a re-read." : undefined };
    }
    // completed
    if (existing?.status === 'completed') return { blocked: true, note: "It's already in your finished books." };
    return { label: 'Add as finished', note: existing ? `It's ${statusWord(existing.status)}, so that copy will be marked finished.` : undefined };
  })();

  const confirm = async () => {
    if (!candidate || !plan || plan.blocked) return;
    if (mode === 'completed' && !summary.trim()) { showToast('Write a short summary or key takeaway first', 'error'); return; }
    setSaving(true);
    try {
      if (mode === 'start' && existing && (existing.status === 'shelf' || existing.status === 'paused' || existing.status === 'wishlist')) {
        onPickExisting(existing);
        return;
      }
      if (mode === 'shelf' && existing?.status === 'wishlist') {
        onMoveToShelf(existing);
        return;
      }
      if (mode === 'wishlist') {
        await readingDomain.wishlistBook(candidate.title, candidate.author, candidate.coverUrl);
        showToast(`"${candidate.title}" added to your wishlist`);
      } else if (mode === 'shelf') {
        await readingDomain.shelveBook(candidate.title, candidate.author, candidate.coverUrl);
        showToast(`"${candidate.title}" is on your shelf`);
      } else if (mode === 'start') {
        await readingDomain.startBook(candidate.title, candidate.author, candidate.coverUrl);
        showToast(`Started "${candidate.title}" ✓`);
      } else if (existing) {
        await readingDomain.finishBook(existing.id, summary.trim());
        showToast(`"${candidate.title}" marked finished. Rate it below.`);
      } else {
        await readingDomain.addCompletedBook(candidate.title, candidate.author, summary.trim(), candidate.coverUrl);
        showToast(`"${candidate.title}" added. Rate it below.`);
      }
      await onDone();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to save book', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card picker">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>{PICKER_TITLE[mode]}</h2>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button>
      </div>

      {mode === 'start' && activeBook && (
        <p style={{ margin: 0, fontSize: 13 }}>"{activeBook.title}" will be paused. You can resume it any time.</p>
      )}

      {pickable.length > 0 && (
        <>
          <div className="section-title" style={{ margin: '4px 0 0' }}>From your shelf</div>
          <div className="pick-row">
            {pickable.map(b => (
              <button key={b.id} className="pick-book" onClick={() => onPickExisting(b)} title={`${b.title} by ${b.author}`}>
                <BookCover book={b} />
                <span className="clamp-2">{b.title}</span>
                {b.status === 'paused' && <span className="badge">paused</span>}
              </button>
            ))}
          </div>
          <div className="section-title" style={{ margin: '4px 0 0' }}>Or a new book</div>
        </>
      )}

      {!manual ? (
        <div style={{ position: 'relative' }}>
          <div className="search-box">
            <Search size={15} />
            <input type="text" autoFocus value={query} onChange={e => onQuery(e.target.value)} placeholder="Search by title or author…" />
            {searching && <span style={{ fontSize: 12 }}>Searching…</span>}
          </div>
          {results.length > 0 && !selected && (
            <div className="search-results">
              {results.map((r, i) => {
                const owned = findSameBook(books, r.title, r.author);
                return (
                  <button key={r.googleBooksId ?? i} className="search-result" onClick={() => { setSelected(r); setQuery(r.title); setResults([]); }}>
                    <BookCover book={r} size="sm" />
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <strong>{r.title}</strong>
                      <span style={{ display: 'block', fontSize: 13, color: 'var(--text-faint)' }}>{r.author}</span>
                    </span>
                    {owned && <span className="badge badge-cool">{statusWord(owned.status)}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <input type="text" autoFocus placeholder="Title" value={manualTitle} onChange={e => setManualTitle(e.target.value)} />
          <input type="text" placeholder="Author" value={manualAuthor} onChange={e => setManualAuthor(e.target.value)} />
        </div>
      )}
      <button className="btn btn-ghost" style={{ justifySelf: 'start', padding: '4px 8px', fontSize: 13 }}
        onClick={() => { setManual(m => !m); setSelected(null); setResults([]); }}>
        {manual ? 'Search Google Books instead' : "Can't find it? Enter it manually"}
      </button>

      {candidate && (
        <div className="picked">
          <BookCover book={candidate} />
          <div style={{ minWidth: 0 }}>
            <strong>{candidate.title}</strong>
            <div style={{ fontSize: 13, color: 'var(--text-faint)' }}>{candidate.author}</div>
            {plan?.note && <div style={{ fontSize: 13, marginTop: 6, color: plan.blocked ? 'var(--danger)' : 'var(--cool)' }}>{plan.note}</div>}
          </div>
        </div>
      )}

      {mode === 'completed' && candidate && !plan?.blocked && (
        <textarea rows={4} value={summary} onChange={e => setSummary(e.target.value)} placeholder="What was it about? What's the idea you'll keep?" />
      )}

      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn btn-fire" onClick={confirm} disabled={!plan || !!plan.blocked || saving}>
          {saving ? 'Saving…' : plan?.label ?? ({ wishlist: 'Add to wishlist', shelf: 'Add to shelf', start: 'Start reading', completed: 'Add as finished' }[mode])}
        </button>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}

function statusWord(status: Book['status']): string {
  return {
    wishlist: 'on your wishlist',
    shelf: 'on your shelf',
    active: 'being read',
    paused: 'paused',
    completed: 'finished',
  }[status];
}
