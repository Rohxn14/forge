const API_BASE = import.meta.env?.VITE_API_BASE || 'http://localhost:3001/api';

/** Parses a JSON response, throwing the server's error message on a non-2xx status. */
const json = async (r: Response) => {
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `Request failed (${r.status})`);
  return body;
};

export const api = {
  // Challenge
  getChallenge: () => fetch(`${API_BASE}/challenge`).then(json),
  createChallenge: (data: any) => fetch(`${API_BASE}/challenge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }).then(json),

  updateIdentity: (data: { identityName: string; identityStatement: string; identityPrinciples: string }) =>
    fetch(`${API_BASE}/challenge`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).then(r => { if (!r.ok) throw new Error('Failed to update identity'); return r.json(); }),

  // Study categories (user-created)
  getStudyCategories: () => fetch(`${API_BASE}/study/categories`).then(json),
  createStudyCategory: (name: string) =>
    fetch(`${API_BASE}/study/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    }).then(async r => { const b = await r.json(); if (!r.ok) throw new Error(b.error || 'Could not create category'); return b; }),
  renameStudyCategory: (id: string, name: string) =>
    fetch(`${API_BASE}/study/categories/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    }).then(async r => { const b = await r.json(); if (!r.ok) throw new Error(b.error || 'Could not rename category'); return b; }),
  deleteStudyCategory: (id: string) =>
    fetch(`${API_BASE}/study/categories/${id}`, { method: 'DELETE' }).then(json),

  // Projects
  getProjects: () => fetch(`${API_BASE}/projects`).then(json),
  saveProject: (data: any, id?: string) =>
    fetch(`${API_BASE}/projects${id ? `/${id}` : ''}`, {
      method: id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).then(async r => { if (!r.ok) throw new Error((await r.json()).error || 'Failed to save project'); return r.json(); }),
  deleteProject: (id: string) => fetch(`${API_BASE}/projects/${id}`, { method: 'DELETE' }).then(json),
  touchProject: (id: string) => fetch(`${API_BASE}/projects/${id}/touch`, { method: 'POST' }),
  openProjectLocation: (id: string, locationId: string, app: 'folder' | 'code' = 'folder') =>
    fetch(`${API_BASE}/projects/${id}/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ locationId, app }),
    }).then(async r => { if (!r.ok) throw new Error((await r.json()).error || 'Could not open'); }),
  /** Opens the native folder dialog on this machine. Resolves null if cancelled. */
  pickFolder: (): Promise<{ path: string; name: string; isGitRepo: boolean; remote: string | null; alreadyAdded: boolean } | null> =>
    fetch(`${API_BASE}/system/pick-folder`, { method: 'POST' })
      .then(async r => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.error || 'Could not open the folder dialog');
        return body.cancelled ? null : body;
      }),
  scanProjects: (root: string) =>
    fetch(`${API_BASE}/projects/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ root }),
    }).then(async r => { if (!r.ok) throw new Error((await r.json()).error || 'Scan failed'); return r.json(); }),
  importProjects: (items: { name: string; path: string; remote: string | null }[]) =>
    fetch(`${API_BASE}/projects/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    }).then(json),

  // Days
  getDay: (date: string) => fetch(`${API_BASE}/days/${encodeURIComponent(date)}`).then(json),
  saveDay: (data: any) => fetch(`${API_BASE}/days`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }).then(json),
  getAllDays: () => fetch(`${API_BASE}/days`).then(json),

  // Events
  createEvent: (data: any) => fetch(`${API_BASE}/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }).then(json),
  getEvents: (domain?: string) => {
    const url = domain ? `${API_BASE}/events?domain=${encodeURIComponent(domain)}` : `${API_BASE}/events`;
    return fetch(url).then(json);
  },

  // Books
  getBooks: () => fetch(`${API_BASE}/books`).then(json),
  searchBooks: (q: string) => fetch(`${API_BASE}/books/search?q=${encodeURIComponent(q)}`).then(json),
  createBook: (data: any) => fetch(`${API_BASE}/books`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }).then(async r => {
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || 'Failed to save book');
    return body;
  }),
  updateBook: (id: string, data: any) => fetch(`${API_BASE}/books/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }).then(async r => {
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || 'Failed to update book');
    return body;
  }),
  deleteBook: (id: string) => fetch(`${API_BASE}/books/${id}`, { method: 'DELETE' }).then(async r => {
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || 'Failed to remove book');
    return body;
  }),
  rateBook: (id: string, ratings: any) => fetch(`${API_BASE}/books/${id}/rate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ratings }),
  }).then(async r => {
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || 'Failed to rate book');
    return body;
  }),

  // Languages
  getLanguages: () => fetch(`${API_BASE}/languages`).then(json),
  createLanguage: (data: { name: string; nativeName?: string; currentLevel?: number }) =>
    fetch(`${API_BASE}/languages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).then(json),
  languageLevelUp: (id: string) => fetch(`${API_BASE}/languages/${encodeURIComponent(id)}/level-up`, {
    method: 'POST',
  }).then(json),
  updateLanguageLevel: (id: string, currentLevel: number) =>
    fetch(`${API_BASE}/languages/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentLevel }),
    }).then(json),

  // Spanish (legacy compatibility)
  getSpanishState: () => fetch(`${API_BASE}/spanish`).then(json),
  spanishLevelUp: () => fetch(`${API_BASE}/spanish/level-up`, {
    method: 'POST',
  }).then(json),
  spanishReset: () => fetch(`${API_BASE}/spanish/reset`, {
    method: 'POST',
  }).then(json),

  // Weekly and monthly reviews
  getReviews: () => fetch(`${API_BASE}/reviews`).then(json),
  saveReview: (id: string, data: any) =>
    fetch(`${API_BASE}/reviews/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).then(async r => { const b = await r.json().catch(() => ({})); if (!r.ok) throw new Error(b.error || 'Could not save review'); return b; }),

  // Training sessions & workout cycles (Train screen)
  getWorkouts: () => fetch(`${API_BASE}/workouts`).then(json),
  createWorkout: (data: any) => fetch(`${API_BASE}/workouts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }).then(json),
  updateWorkout: (id: string, data: any) => fetch(`${API_BASE}/workouts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }).then(json),
  finishWorkout: (id: string) => fetch(`${API_BASE}/workouts/${encodeURIComponent(id)}/finish`, { method: 'POST' }).then(json),
  deleteWorkout: (id: string) => fetch(`${API_BASE}/workouts/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(json),

  getWorkoutCycles: () => fetch(`${API_BASE}/workouts/cycles`).then(json),
  createWorkoutCycle: (data: any) => fetch(`${API_BASE}/workouts/cycles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }).then(json),
  updateWorkoutCycle: (id: string, data: any) => fetch(`${API_BASE}/workouts/cycles/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }).then(json),
  activateWorkoutCycle: (id: string) => fetch(`${API_BASE}/workouts/cycles/${encodeURIComponent(id)}/activate`, {
    method: 'POST',
  }).then(json),
  deleteWorkoutCycle: (id: string) => fetch(`${API_BASE}/workouts/cycles/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  }).then(json),
  searchExercises: (q: string) => fetch(`${API_BASE}/exercises/search?q=${encodeURIComponent(q)}`).then(json),

  // Book Summaries
  getBookSummaries: () => fetch(`${API_BASE}/books/summaries`).then(json),

};