import type { Express } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { db } from '../src/db';
import { projects } from '../src/db/schema';

interface Location { id: string; kind: string; label: string; value: string }

const toRow = (r: typeof projects.$inferSelect) => ({
  ...r,
  tags: JSON.parse(r.tags) as string[],
  locations: JSON.parse(r.locations) as Location[],
});

const cleanLocations = (input: unknown): Location[] =>
  (Array.isArray(input) ? input : [])
    .filter((l: any) => l && typeof l.value === 'string' && l.value.trim())
    .map((l: any) => ({
      id: l.id || randomUUID(),
      kind: String(l.kind || 'other'),
      label: String(l.label || ''),
      value: l.value.trim(),
    }));

const cleanTags = (input: unknown): string[] =>
  (Array.isArray(input) ? input : []).map(t => String(t).trim()).filter(Boolean);

/** Open a local path in the OS file manager, or in VS Code. Fire and forget. */
function openLocal(target: string, app: 'folder' | 'code') {
  if (app === 'code') {
    // `code` is a .cmd shim on Windows, which needs a shell; refuse metacharacters.
    if (/[&|<>^"%`$;]/.test(target)) throw new Error('Path contains unsupported characters');
    const child = spawn('code', [target], { shell: true, detached: true, stdio: 'ignore' });
    child.unref();
    return;
  }
  const [cmd, args] =
    process.platform === 'win32' ? ['explorer.exe', [target]]
    : process.platform === 'darwin' ? ['open', [target]]
    : ['xdg-open', [target]];
  const child = spawn(cmd, args, { detached: true, stdio: 'ignore' });
  child.unref();
}

const SKIP_DIRS = new Set(['node_modules', '.git', '.venv', 'venv', '__pycache__', 'dist', 'build', '$RECYCLE.BIN', 'AppData']);

/** git@github.com:user/repo.git -> https://github.com/user/repo */
function normalizeRemote(url: string): string {
  const ssh = url.match(/^git@([^:]+):(.+?)(?:\.git)?$/);
  if (ssh) return `https://${ssh[1]}/${ssh[2]}`;
  return url.replace(/\.git$/, '');
}

function readOriginUrl(repoDir: string): string | null {
  try {
    const cfg = fs.readFileSync(path.join(repoDir, '.git', 'config'), 'utf8');
    const m = cfg.match(/\[remote "origin"\][^[]*?url\s*=\s*(.+)/);
    return m ? normalizeRemote(m[1].trim()) : null;
  } catch {
    return null;
  }
}

function findRepos(root: string, maxDepth: number): { name: string; path: string; remote: string | null }[] {
  const found: { name: string; path: string; remote: string | null }[] = [];
  const walk = (dir: string, depth: number) => {
    if (fs.existsSync(path.join(dir, '.git'))) {
      found.push({ name: path.basename(dir), path: dir, remote: readOriginUrl(dir) });
      return;
    }
    if (depth >= maxDepth) return;
    let entries: fs.Dirent[];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.isDirectory() && !SKIP_DIRS.has(e.name) && !e.name.startsWith('.')) walk(path.join(dir, e.name), depth + 1);
    }
  };
  walk(root, 0);
  return found;
}

export function registerProjectRoutes(app: Express) {
  db.run(sql`CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    tags TEXT NOT NULL DEFAULT '[]',
    locations TEXT NOT NULL DEFAULT '[]',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_opened_at TEXT
  )`);

  app.get('/api/projects', (_req, res) => {
    res.json(db.select().from(projects).all().map(toRow));
  });

  app.post('/api/projects', (req, res) => {
    const { name, description, status, tags, locations, notes } = req.body ?? {};
    if (!name?.trim()) return res.status(400).json({ error: 'Name is required' });
    const now = new Date().toISOString();
    const row = {
      id: randomUUID(),
      name: name.trim(),
      description: description ?? '',
      status: status || 'active',
      tags: JSON.stringify(cleanTags(tags)),
      locations: JSON.stringify(cleanLocations(locations)),
      notes: notes ?? '',
      createdAt: now,
      updatedAt: now,
      lastOpenedAt: null,
    };
    db.insert(projects).values(row).run();
    res.json(toRow(row));
  });

  // Bulk import (used by the folder scanner). Skips projects whose local path already exists.
  app.post('/api/projects/import', (req, res) => {
    const items: any[] = Array.isArray(req.body?.items) ? req.body.items : [];
    const existing = new Set(
      db.select().from(projects).all().flatMap(p => (JSON.parse(p.locations) as Location[]).map(l => l.value.toLowerCase())),
    );
    let imported = 0;
    const now = new Date().toISOString();
    for (const it of items) {
      if (!it?.name || !it?.path || existing.has(String(it.path).toLowerCase())) continue;
      const locations: Location[] = [{ id: randomUUID(), kind: 'local', label: '', value: it.path }];
      if (it.remote) locations.push({ id: randomUUID(), kind: detectKind(it.remote), label: '', value: it.remote });
      db.insert(projects).values({
        id: randomUUID(), name: it.name, description: '', status: 'active', tags: '[]',
        locations: JSON.stringify(locations), notes: '', createdAt: now, updatedAt: now, lastOpenedAt: null,
      }).run();
      imported++;
    }
    res.json({ imported });
  });

  app.put('/api/projects/:id', (req, res) => {
    const { name, description, status, tags, locations, notes } = req.body ?? {};
    if (!name?.trim()) return res.status(400).json({ error: 'Name is required' });
    const result = db.update(projects).set({
      name: name.trim(),
      description: description ?? '',
      status: status || 'active',
      tags: JSON.stringify(cleanTags(tags)),
      locations: JSON.stringify(cleanLocations(locations)),
      notes: notes ?? '',
      updatedAt: new Date().toISOString(),
    }).where(eq(projects.id, req.params.id)).run();
    if (!result.changes) return res.status(404).json({ error: 'Not found' });
    res.json(toRow(db.select().from(projects).where(eq(projects.id, req.params.id)).get()!));
  });

  app.delete('/api/projects/:id', (req, res) => {
    db.delete(projects).where(eq(projects.id, req.params.id)).run();
    res.json({ success: true });
  });

  app.post('/api/projects/:id/touch', (req, res) => {
    db.update(projects).set({ lastOpenedAt: new Date().toISOString() }).where(eq(projects.id, req.params.id)).run();
    res.json({ success: true });
  });

  // Open a saved local location. Only paths stored on a project can be opened.
  app.post('/api/projects/:id/open', (req, res) => {
    try {
      const { locationId, app: appName } = req.body ?? {};
      const project = db.select().from(projects).where(eq(projects.id, req.params.id)).get();
      const loc = project && (JSON.parse(project.locations) as Location[]).find(l => l.id === locationId);
      if (!loc || loc.kind !== 'local') return res.status(404).json({ error: 'Local location not found' });
      if (!fs.existsSync(loc.value)) return res.status(410).json({ error: `Path no longer exists: ${loc.value}` });
      openLocal(loc.value, appName === 'code' ? 'code' : 'folder');
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: String(error instanceof Error ? error.message : error) });
    }
  });

  // Find git repositories under a folder so they can be imported in one go.
  app.post('/api/projects/scan', (req, res) => {
    const root = String(req.body?.root ?? '').trim();
    if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
      return res.status(400).json({ error: 'Folder not found' });
    }
    const existing = new Set(
      db.select().from(projects).all().flatMap(p => (JSON.parse(p.locations) as Location[]).map(l => l.value.toLowerCase())),
    );
    const repos = findRepos(path.resolve(root), 3).map(r => ({ ...r, alreadyAdded: existing.has(r.path.toLowerCase()) }));
    res.json(repos.slice(0, 200));
  });
}

function detectKind(url: string): string {
  const host = (() => { try { return new URL(url).hostname; } catch { return ''; } })();
  if (host.includes('github.com')) return 'github';
  if (host.includes('gitlab.com')) return 'gitlab';
  if (host.includes('kaggle.com')) return 'kaggle';
  return 'url';
}
