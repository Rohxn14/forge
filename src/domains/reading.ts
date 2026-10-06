import { api } from '../api/client';

export interface BookRating {
  writing: number;   // 1-5 (Writing Quality & Prose)
  content: number;   // 1-5 (Content Depth & Insights)
  structure: number; // 1-5 (Structure & Pacing)
  impact: number;    // 1-5 (Personal Impact & Value)
}

export interface Book {
  id: string;
  title: string;
  author: string;
  totalPages: number;
  status: 'active' | 'paused' | 'completed';
  createdAt: string;
  ratings?: BookRating | null;
  overallRating?: number | null;
}

export interface BookSearchResult {
  title: string;
  author: string;
  coverUrl?: string | null;
  googleBooksId?: string;
  allAuthors?: string[];
}

export function calculateOverallRating(ratings: BookRating): number {
  const sum = ratings.writing + ratings.content + ratings.structure + ratings.impact;
  return Math.round((sum / 4) * 10) / 10;
}

export const RATING_METRICS = [
  { key: 'writing', label: 'Writing & Prose', description: 'Readability, style, and flow' },
  { key: 'content', label: 'Content & Depth', description: 'Depth of insights, research, or plot' },
  { key: 'structure', label: 'Structure & Pacing', description: 'Organization and logical progression' },
  { key: 'impact', label: 'Impact & Value', description: 'Personal resonance and key takeaways' },
] as const;

export const readingDomain = {
  async searchBooks(query: string): Promise<BookSearchResult[]> {
    if (!query || query.trim().length < 2) return [];
    
    const response = await fetch(
      `http://localhost:3001/api/books/search?q=${encodeURIComponent(query)}`
    );
    
    if (!response.ok) return [];
    return response.json();
  },

  async startBook(
    title: string, 
    author: string, 
    coverUrl?: string | null
  ): Promise<Book> {
    const books = await api.getBooks();
    
    for (const book of books) {
      if (book.status === 'active') {
        await api.updateBook(book.id, { status: 'paused' });
      }
    }

    const newBook: Book = {
      id: crypto.randomUUID(),
      title,
      author,
      totalPages: 0,
      status: 'active',
      createdAt: new Date().toISOString(),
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

  async addCompletedBook(
    title: string,
    author: string,
    description: string,
    coverUrl?: string | null,
    ratings?: BookRating
  ): Promise<Book> {
    const overallRating = ratings ? calculateOverallRating(ratings) : undefined;

    const completedBook: Book = {
      id: crypto.randomUUID(),
      title,
      author,
      totalPages: 0,
      status: 'completed',
      createdAt: new Date().toISOString(),
      ratings: ratings || null,
      overallRating: overallRating || null,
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
        coverUrl,
        ratings,
        overallRating
      },
      metadata: { source: 'manual' },
    });
    
    return completedBook;
  },

  async logSession(bookId: string, pagesRead: number): Promise<void> {
    await api.createEvent({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      domain: 'reading',
      eventType: 'reading_session',
      data: { bookId, pagesRead },
      metadata: { source: 'manual' },
    });
  },

  async finishBook(bookId: string, description: string, ratings?: BookRating): Promise<void> {
    const overallRating = ratings ? calculateOverallRating(ratings) : undefined;

    await api.updateBook(bookId, { 
      status: 'completed',
      ratings,
      overallRating
    });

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
        description,
        ratings,
        overallRating
      },
      metadata: { source: 'manual' },
    });
  },

  async rateBook(bookId: string, ratings: BookRating): Promise<void> {
    const overallRating = calculateOverallRating(ratings);
    await api.rateBook(bookId, ratings, overallRating);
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