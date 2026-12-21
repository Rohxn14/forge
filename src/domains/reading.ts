import { api } from '../api/client';
import type { BookRating } from './ratingMetrics';

export { RATING_METRICS, calculateOverallRating, emptyRating, isValidRating } from './ratingMetrics';
export type { BookRating, RatingKey } from './ratingMetrics';

export interface Book {
  id: string;
  title: string;
  author: string;
  /** 'wishlist' = want to read/buy, 'shelf' = owned but not started yet */
  status: BookStatus;
  createdAt: string;
  coverUrl?: string | null;
  ratings?: BookRating | null;
  overallRating?: number | null;
}

export type BookStatus = 'wishlist' | 'shelf' | 'active' | 'paused' | 'completed';

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** An existing book with the same title and author, ignoring case and punctuation. */
export function findSameBook(books: Book[], title: string, author: string): Book | undefined {
  const t = normalize(title);
  const a = normalize(author);
  return books.find(b => normalize(b.title) === t && normalize(b.author) === a);
}

export interface BookSearchResult {
  title: string;
  author: string;
  coverUrl?: string | null;
  googleBooksId?: string;
  allAuthors?: string[];
}

export const readingDomain = {
  async searchBooks(query: string): Promise<BookSearchResult[]> {
    if (!query || query.trim().length < 2) return [];
    return api.searchBooks(query.trim());
  },

  /** Pause whatever is being read now, so only one book is active. */
  async pauseActive(exceptId?: string): Promise<void> {
    const books: Book[] = await api.getBooks();
    for (const book of books) {
      if (book.status === 'active' && book.id !== exceptId) {
        await api.updateBook(book.id, { status: 'paused' });
      }
    }
  },

  async startBook(
    title: string, 
    author: string, 
    coverUrl?: string | null
  ): Promise<Book> {
    await this.pauseActive();

    const newBook: Book = {
      id: crypto.randomUUID(),
      title,
      author,
      status: 'active',
      createdAt: new Date().toISOString(),
      coverUrl: coverUrl ?? null,
    };

    await api.createBook(newBook);
    await api.createEvent({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      domain: 'reading',
      eventType: 'book_started',
      data: { bookId: newBook.id, title, author, coverUrl },
      metadata: { source: 'manual' },
    });
    
    return newBook;
  },

  /** Start (or resume) a book that is already on the wishlist, shelf, or paused. */
  async startExistingBook(book: Book): Promise<void> {
    await this.pauseActive(book.id);
    await api.updateBook(book.id, { status: 'active' });
    if (book.status === 'shelf' || book.status === 'wishlist') {
      await api.createEvent({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        domain: 'reading',
        eventType: 'book_started',
        data: { bookId: book.id, title: book.title, author: book.author, coverUrl: book.coverUrl },
        metadata: { source: book.status },
      });
    }
  },

  /** Save a book you want to read or buy later. */
  async wishlistBook(title: string, author: string, coverUrl?: string | null): Promise<Book> {
    const book: Book = {
      id: crypto.randomUUID(),
      title,
      author,
      status: 'wishlist',
      createdAt: new Date().toISOString(),
      coverUrl: coverUrl ?? null,
    };
    await api.createBook(book);
    return book;
  },

  /** Move a wishlisted book to your shelf once you own it. */
  async moveToShelf(bookId: string): Promise<void> {
    await api.updateBook(bookId, { status: 'shelf' });
  },

  async removeFromWishlist(bookId: string): Promise<void> {
    await api.deleteBook(bookId);
  },

  /** Add a book you own but have not started. */
  async shelveBook(title: string, author: string, coverUrl?: string | null): Promise<Book> {
    const book: Book = {
      id: crypto.randomUUID(),
      title,
      author,
      status: 'shelf',
      createdAt: new Date().toISOString(),
      coverUrl: coverUrl ?? null,
    };
    await api.createBook(book);
    return book;
  },

  async removeFromShelf(bookId: string): Promise<void> {
    await api.deleteBook(bookId);
  },

  async addCompletedBook(
    title: string,
    author: string,
    description: string,
    coverUrl?: string | null
  ): Promise<Book> {
    const completedBook: Book = {
      id: crypto.randomUUID(),
      title,
      author,
      status: 'completed',
      createdAt: new Date().toISOString(),
      coverUrl: coverUrl ?? null,
    };

    await api.createBook(completedBook);
    await api.createEvent({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      domain: 'reading',
      eventType: 'book_finished',
      data: { 
        bookId: completedBook.id, 
        title, 
        author, 
        description, 
        coverUrl
      },
      metadata: { source: 'manual' },
    });
    
    return completedBook;
  },

  async logSession(bookId: string): Promise<void> {
    await api.createEvent({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      domain: 'reading',
      eventType: 'reading_session',
      data: { bookId },
      metadata: { source: 'manual' },
    });
  },

  async finishBook(bookId: string, description: string): Promise<void> {
    await api.updateBook(bookId, { status: 'completed' });

    const books = await api.getBooks();
    const targetBook = books.find((b: Book) => b.id === bookId);

    await api.createEvent({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      domain: 'reading',
      eventType: 'book_finished',
      data: { 
        bookId, 
        title: targetBook?.title,
        author: targetBook?.author,
        coverUrl: targetBook?.coverUrl ?? undefined,
        description
      },
      metadata: { source: 'manual' },
    });
  },

  /** Rate a book. The server accepts this once per book; later attempts are rejected. */
  async rateBook(bookId: string, ratings: BookRating): Promise<void> {
    await api.rateBook(bookId, ratings);
  },

  async getActiveBook(): Promise<Book | null> {
    const books = await api.getBooks();
    return books.find((b: Book) => b.status === 'active') || null;
  },

  async getAllBooks(): Promise<Book[]> {
    return api.getBooks();
  },

  async getLogs() {
    return api.getEvents('reading');
  },
};