import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookCopy, BookOpen, X } from 'lucide-react';
import { useForgeStore } from '../../store/useForgeStore';
import { api } from '../../api/client';
import { readingDomain } from '../../domains/reading';
import type { Book } from '../../domains/reading';
import { BookRatingDisplay } from '../ui/BookRatingDisplay';
import { RateBookDialog } from '../ui/RateBookDialog';
import { BackButton } from '../ui/BackButton';

/** A finished, shelved, or wishlisted book, joined with its summary (finished books only). */
interface LibraryBook {
  key: string;
  /** Null for very old finished books that only exist as a log entry */
  bookId: string | null;
  title: string;
  author: string;
  coverUrl: string | null;
  status: 'completed' | 'shelf' | 'wishlist';
  overallRating: number | null;
  summary: string;
  /** When it was finished, added to the shelf, or added to the wishlist */
  date: string;
}

interface Summary {
  bookId: string | null;
  timestamp: string;
  title: string;
  author: string;
  description: string;
  coverUrl?: string | null;
  overallRating?: number | null;
}

type Filter = 'all' | 'completed' | 'shelf' | 'wishlist';

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });

function Cover({ book, size }: { book: LibraryBook; size?: 'lg' }) {
  return book.coverUrl
    ? <img className={`book-cover ${size ?? ''}`} src={book.coverUrl} alt="" />
    : <div className={`book-cover placeholder ${size ?? ''}`}><BookOpen size={size ? 28 : 20} /></div>;
}

export function BookLibraryScreen() {
  const { showToast } = useForgeStore();
  const [books, setBooks] = useState<LibraryBook[] | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [rating, setRating] = useState(false);

  const load = useCallback(() =>
    Promise.all([api.getBooks() as Promise<Book[]>, api.getBookSummaries() as Promise<Summary[]>])
      .then(([all, summaries]) => {
        const summaryOf = new Map(summaries.filter(s => s.bookId).map(s => [s.bookId!, s]));
        const known = new Set(all.map(b => b.id));
        const fromBooks: LibraryBook[] = all
          .filter((b): b is Book & { status: 'completed' | 'shelf' | 'wishlist' } =>
            b.status === 'completed' || b.status === 'shelf' || b.status === 'wishlist')
          .map(b => {
            const s = summaryOf.get(b.id);
            return {
              key: b.id, bookId: b.id, title: b.title, author: b.author, coverUrl: b.coverUrl ?? s?.coverUrl ?? null,
              status: b.status, overallRating: b.overallRating || null, summary: s?.description ?? '',
              date: s?.timestamp ?? b.createdAt,
            };
          });
        // Finished books logged before the books table tracked them
        const legacy: LibraryBook[] = summaries
          .filter(s => !s.bookId || !known.has(s.bookId))
          .map((s, i) => ({
            key: `legacy-${i}-${s.timestamp}`, bookId: null, title: s.title, author: s.author, coverUrl: s.coverUrl ?? null,
            status: 'completed', overallRating: s.overallRating || null, summary: s.description, date: s.timestamp,
          }));
        setBooks([...fromBooks, ...legacy].sort((a, b) => b.date.localeCompare(a.date)));
      })
      .catch(() => showToast('Could not load your library. Is the server running?', 'error')),
  [showToast]);

  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => (books ?? []).filter(b => filter === 'all' || b.status === filter), [books, filter]);
  const open = books?.find(b => b.key === openKey) ?? null;
  const count = (f: Filter) => (books ?? []).filter(b => f === 'all' || b.status === f).length;

  return (
    <div className="container screen-fade">
      <BackButton />
      <div className="page-header">
        <div className="eyebrow">Workspace</div>
        <h1 style={{ marginBottom: 4 }}>Library</h1>
        <p style={{ margin: 0 }}>{count('completed')} read · {count('shelf')} on your shelf · {count('wishlist')} on your wishlist</p>
      </div>

      {books === null ? <p>Loading…</p> : books.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 'var(--space-xl)' }}>
          <h3>Your library is empty</h3>
          <p style={{ margin: 0 }}>Books you finish, add to your shelf, or save to your wishlist on the Read screen show up here.</p>
        </div>
      ) : (
        <>
          <div className="toolbar">
            <div className="chips">
              {([['all', 'All'], ['completed', 'Read'], ['shelf', 'Shelf'], ['wishlist', 'Wishlist']] as const).map(([f, label]) => (
                <button key={f} className={`chip ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>{label} · {count(f)}</button>
              ))}
            </div>
          </div>

          <div className="shelf-wall">
            {shown.map(b => (
              <button key={b.key} className="card card-interactive shelf-tile library-tile" onClick={() => setOpenKey(b.key)}>
                <Cover book={b} size="lg" />
                <strong className="clamp-2" title={b.title}>{b.title}</strong>
                <span className="shelf-author">{b.author}</span>
                <StatusBadge book={b} />
              </button>
            ))}
          </div>
        </>
      )}

      {open && (
        <div className="palette-backdrop" style={{ alignItems: 'center', paddingTop: 0 }} onMouseDown={() => setOpenKey(null)}>
          <div className="modal card" role="dialog" aria-label={open.title} onMouseDown={e => e.stopPropagation()}>
            <div style={{ display: 'flex', gap: 'var(--space-md)', alignItems: 'flex-start' }}>
              <Cover book={open} size="lg" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <h2 style={{ marginBottom: 4 }}>{open.title}</h2>
                <p style={{ margin: '0 0 6px' }}>{open.author}</p>
                <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-faint)' }}>
                  {open.status === 'completed'
                    ? `Finished ${fmtDate(open.date)}`
                    : open.status === 'shelf'
                      ? `On your shelf since ${fmtDate(open.date)}`
                      : `On your wishlist since ${fmtDate(open.date)}`}
                </p>
                {open.status === 'completed' && (open.overallRating
                  ? <BookRatingDisplay overallRating={open.overallRating} compact />
                  : open.bookId
                    ? <button className="btn btn-fire" style={{ padding: '6px 14px' }} onClick={() => setRating(true)}>Rate this book ★</button>
                    : <span className="badge">Unrated</span>)}
              </div>
              <button className="icon-btn" onClick={() => setOpenKey(null)} aria-label="Close"><X size={16} /></button>
            </div>

            {open.status === 'completed' && (
              <>
                <div className="section-title">My summary</div>
                {open.summary
                  ? <p style={{ margin: 0, color: 'var(--text)', whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{open.summary}</p>
                  : <p style={{ margin: 0, fontStyle: 'italic' }}>No summary was written for this book.</p>}
              </>
            )}
            {open.status === 'shelf' && (
              <p style={{ margin: 'var(--space-md) 0 0' }}>You haven't started this one yet. Start it from the Read screen.</p>
            )}
            {open.status === 'wishlist' && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 'var(--space-md)' }}>
                <p style={{ margin: 0 }}>Books to read or buy. Move it to your shelf once you pick it up.</p>
                {open.bookId && (
                  <button
                    className="btn btn-ice"
                    style={{ padding: '6px 12px' }}
                    onClick={async () => {
                      try {
                        await readingDomain.moveToShelf(open.bookId!);
                        showToast(`"${open.title}" moved to your shelf`);
                        await load();
                      } catch (e) {
                        showToast(e instanceof Error ? e.message : 'Failed to move book', 'error');
                      }
                    }}
                  >
                    <BookCopy size={14} /> Move to shelf
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {rating && open?.bookId && (
        <RateBookDialog
          book={{ id: open.bookId, title: open.title, author: open.author }}
          onClose={() => setRating(false)}
          onRated={load}
        />
      )}
    </div>
  );
}

function StatusBadge({ book }: { book: LibraryBook }) {
  if (book.status === 'wishlist') return <span className="badge badge-wish">Wishlist</span>;
  if (book.status === 'shelf') return <span className="badge badge-cool">On shelf</span>;
  if (book.overallRating) return <BookRatingDisplay overallRating={book.overallRating} compact />;
  return <span className="badge badge-accent">Unrated</span>;
}
