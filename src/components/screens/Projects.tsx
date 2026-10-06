import { useMemo, useState } from 'react';
import { Copy, FolderSearch, Pencil, Plus, Search, Terminal, Trash2, X } from 'lucide-react';
import { api } from '../../api/client';
import { useForgeStore } from '../../store/useForgeStore';
import {
  KIND_META, STATUS_LABEL, detectKind, openLocation, useProjects,
} from '../../projects/registry';
import type { Location, LocationKind, Project, ProjectStatus } from '../../projects/registry';

interface Draft {
  id?: string;
  name: string;
  description: string;
  status: ProjectStatus;
  tags: string;
  notes: string;
  locations: Location[];
}

interface Candidate { name: string; path: string; remote: string | null; alreadyAdded: boolean }

const emptyDraft = (): Draft => ({
  name: '', description: '', status: 'active', tags: '', notes: '',
  locations: [{ id: crypto.randomUUID(), kind: 'local', label: '', value: '' }],
});

const toDraft = (p: Project): Draft => ({
  id: p.id, name: p.name, description: p.description, status: p.status,
  tags: p.tags.join(', '), notes: p.notes, locations: p.locations.map(l => ({ ...l })),
});

export function ProjectsScreen() {
  const { projects, loading, error, reload } = useProjects();
  const { showToast } = useForgeStore();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | 'all'>('all');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [scanOpen, setScanOpen] = useState(false);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects
      .filter(p => statusFilter === 'all' || p.status === statusFilter)
      .filter(p => !q || [p.name, p.description, p.notes, ...p.tags, ...p.locations.flatMap(l => [l.value, l.label])]
        .some(s => s.toLowerCase().includes(q)))
      .sort((a, b) => (b.lastOpenedAt ?? b.updatedAt).localeCompare(a.lastOpenedAt ?? a.updatedAt));
  }, [projects, query, statusFilter]);

  const run = async (fn: () => Promise<unknown>) => {
    try { await fn(); } catch (e) { showToast(e instanceof Error ? e.message : 'Something went wrong', 'error'); }
  };

  const open = (p: Project, loc: Location, app: 'folder' | 'code' = 'folder') =>
    run(async () => { await openLocation(p, loc, app); });

  const copy = (value: string) => navigator.clipboard.writeText(value).then(
    () => showToast('Copied'), () => showToast('Could not copy', 'error'));

  const remove = (p: Project) => {
    if (!window.confirm(`Remove "${p.name}" from Forge? Your files and links are not touched.`)) return;
    run(async () => { await api.deleteProject(p.id); await reload(); });
  };

  const save = () => run(async () => {
    if (!draft) return;
    await api.saveProject({
      name: draft.name,
      description: draft.description,
      status: draft.status,
      notes: draft.notes,
      tags: draft.tags.split(',').map(t => t.trim()).filter(Boolean),
      locations: draft.locations,
    }, draft.id);
    setDraft(null);
    await reload();
    showToast(draft.id ? 'Project updated' : 'Project added');
  });

  return (
    <div className="container screen-fade">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">Workspace</div>
          <h1 style={{ marginBottom: 6 }}>Projects</h1>
          <p style={{ margin: 0 }}>Every project and every place it lives, in one searchable list.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ice" onClick={() => setScanOpen(true)}><FolderSearch size={16} /> Scan folder</button>
          <button className="btn btn-fire" onClick={() => setDraft(emptyDraft())}><Plus size={16} /> Add project</button>
        </div>
      </div>

      <div className="toolbar">
        <div className="search-box">
          <Search size={15} />
          <input type="text" placeholder="Search names, tags, links, paths…" value={query} onChange={e => setQuery(e.target.value)} />
        </div>
        <div className="chips">
          {(['all', 'active', 'paused', 'done', 'idea'] as const).map(s => (
            <button key={s} className={`chip ${statusFilter === s ? 'on' : ''}`} onClick={() => setStatusFilter(s)}>
              {s === 'all' ? 'All' : STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="banner-hint" style={{ color: 'var(--danger)', borderColor: 'var(--danger)' }}>{error}</div>}

      {!loading && !error && projects.length === 0 && (
        <div className="card" style={{ textAlign: 'center', padding: 'var(--space-xl)' }}>
          <h3>No projects yet</h3>
          <p>Add one by hand, or scan a folder like <code>C:\Users\you\Desktop</code> to import every git repository inside it.</p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <button className="btn btn-ice" onClick={() => setScanOpen(true)}><FolderSearch size={16} /> Scan folder</button>
            <button className="btn btn-fire" onClick={() => setDraft(emptyDraft())}><Plus size={16} /> Add project</button>
          </div>
        </div>
      )}

      {projects.length > 0 && visible.length === 0 && <p>No projects match.</p>}

      <div className="project-grid">
        {visible.map(p => (
          <div key={p.id} className="card project-card">
            <div className="project-head">
              <div className="project-icon">{p.name.charAt(0).toUpperCase()}</div>
              <h3 style={{ margin: 0, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</h3>
              <span className={`badge ${p.status === 'active' ? 'badge-accent' : p.status === 'done' ? 'badge-success' : ''}`}>{STATUS_LABEL[p.status]}</span>
            </div>

            {p.description && <p>{p.description}</p>}

            <div className="loc-list">
              {p.locations.length === 0 && <span style={{ fontSize: 13, color: 'var(--text-faint)' }}>No locations saved</span>}
              {p.locations.map(l => {
                const Icon = KIND_META[l.kind]?.icon ?? KIND_META.other.icon;
                return (
                  <div key={l.id} className="loc-row">
                    <button className="loc-main" onClick={() => open(p, l)} title={l.value}>
                      <Icon size={15} />
                      <span className="loc-label">{l.label || KIND_META[l.kind]?.label}</span>
                      <span className="loc-value">{l.value}</span>
                    </button>
                    {l.kind === 'local' && (
                      <button className="icon-btn" title="Open in VS Code" onClick={() => open(p, l, 'code')}><Terminal size={14} /></button>
                    )}
                    <button className="icon-btn" title="Copy" onClick={() => copy(l.value)}><Copy size={14} /></button>
                  </div>
                );
              })}
            </div>

            {p.tags.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {p.tags.map(t => <span key={t} className="badge badge-cool">{t}</span>)}
              </div>
            )}

            <div className="project-foot">
              <span>{p.lastOpenedAt ? `Opened ${new Date(p.lastOpenedAt).toLocaleDateString()}` : 'Never opened'}</span>
              <span style={{ display: 'flex', gap: 2 }}>
                <button className="icon-btn" title="Edit" onClick={() => setDraft(toDraft(p))}><Pencil size={14} /></button>
                <button className="icon-btn" title="Remove" onClick={() => remove(p)}><Trash2 size={14} /></button>
              </span>
            </div>
          </div>
        ))}
      </div>

      {draft && <ProjectForm draft={draft} setDraft={setDraft} onSave={save} />}
      {scanOpen && <ScanDialog onClose={() => setScanOpen(false)} onImported={async n => { await reload(); showToast(`Imported ${n} project${n === 1 ? '' : 's'}`); }} />}
    </div>
  );
}

function ProjectForm({ draft, setDraft, onSave }: { draft: Draft; setDraft: (d: Draft | null) => void; onSave: () => void }) {
  const patch = (p: Partial<Draft>) => setDraft({ ...draft, ...p });
  const patchLoc = (id: string, p: Partial<Location>) =>
    patch({ locations: draft.locations.map(l => (l.id === id ? { ...l, ...p } : l)) });

  return (
    <div className="palette-backdrop" onMouseDown={() => setDraft(null)} style={{ alignItems: 'center', paddingTop: 0 }}>
      <div className="modal card" onMouseDown={e => e.stopPropagation()} role="dialog" aria-label="Project">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>{draft.id ? 'Edit project' : 'Add project'}</h2>
          <button className="icon-btn" onClick={() => setDraft(null)} aria-label="Close"><X size={16} /></button>
        </div>

        <div className="form-grid">
          <label>Name
            <input type="text" autoFocus value={draft.name} onChange={e => patch({ name: e.target.value })} placeholder="Titanic survival model" />
          </label>
          <label>Description
            <input type="text" value={draft.description} onChange={e => patch({ description: e.target.value })} placeholder="What is it?" />
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12 }}>
            <label>Status
              <select value={draft.status} onChange={e => patch({ status: e.target.value as ProjectStatus })}>
                {(Object.keys(STATUS_LABEL) as ProjectStatus[]).map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </label>
            <label>Tags (comma separated)
              <input type="text" value={draft.tags} onChange={e => patch({ tags: e.target.value })} placeholder="ml, kaggle, python" />
            </label>
          </div>

          <div>
            <div className="section-title" style={{ margin: '4px 0 8px' }}>Where it lives</div>
            {draft.locations.map(l => (
              <div key={l.id} className="loc-edit">
                <select value={l.kind} onChange={e => patchLoc(l.id, { kind: e.target.value as LocationKind })}>
                  {(Object.keys(KIND_META) as LocationKind[]).map(k => <option key={k} value={k}>{KIND_META[k].label}</option>)}
                </select>
                <input
                  type="text" value={l.value} placeholder="C:\Users\you\code\project  or  https://github.com/…"
                  onChange={e => patchLoc(l.id, { value: e.target.value, kind: e.target.value.trim() ? detectKind(e.target.value) : l.kind })}
                />
                <button className="icon-btn" aria-label="Remove location" onClick={() => patch({ locations: draft.locations.filter(x => x.id !== l.id) })}><X size={14} /></button>
              </div>
            ))}
            <button className="btn btn-ghost" style={{ padding: '6px 10px' }}
              onClick={() => patch({ locations: [...draft.locations, { id: crypto.randomUUID(), kind: 'github', label: '', value: '' }] })}>
              <Plus size={14} /> Add location
            </button>
          </div>

          <label>Notes
            <textarea rows={3} value={draft.notes} onChange={e => patch({ notes: e.target.value })} placeholder="Anything that helps you pick this up again" />
          </label>

          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-fire" onClick={onSave} disabled={!draft.name.trim()}>Save</button>
            <button className="btn btn-ghost" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ScanDialog({ onClose, onImported }: { onClose: () => void; onImported: (n: number) => void }) {
  const { showToast } = useForgeStore();
  const [root, setRoot] = useState('');
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Candidate[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const scan = async () => {
    setBusy(true);
    try {
      const found: Candidate[] = await api.scanProjects(root);
      setResults(found);
      setSelected(new Set(found.filter(f => !f.alreadyAdded).map(f => f.path)));
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Scan failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const importSelected = async () => {
    const items = (results ?? []).filter(r => selected.has(r.path));
    setBusy(true);
    try {
      const { imported } = await api.importProjects(items);
      onClose();
      onImported(imported);
    } catch {
      showToast('Import failed', 'error');
      setBusy(false);
    }
  };

  const toggle = (path: string) =>
    setSelected(s => { const n = new Set(s); if (n.has(path)) n.delete(path); else n.add(path); return n; });

  return (
    <div className="palette-backdrop" onMouseDown={onClose} style={{ alignItems: 'center', paddingTop: 0 }}>
      <div className="modal card" onMouseDown={e => e.stopPropagation()} role="dialog" aria-label="Scan folder">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>Scan a folder</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <p>Finds git repositories up to 3 levels deep and picks up their GitHub link from the git config.</p>

        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <input type="text" autoFocus value={root} onChange={e => setRoot(e.target.value)} placeholder="C:\Users\Rohan\Desktop"
            onKeyDown={e => e.key === 'Enter' && root.trim() && scan()} style={{ flex: 1 }} />
          <button className="btn btn-ice" onClick={scan} disabled={busy || !root.trim()}>{busy && !results ? 'Scanning…' : 'Scan'}</button>
        </div>

        {results && (results.length === 0 ? <p>No git repositories found there.</p> : (
          <>
            <div className="scan-list">
              {results.map(r => (
                <label key={r.path} className="scan-row" style={{ opacity: r.alreadyAdded ? 0.5 : 1 }}>
                  <input type="checkbox" disabled={r.alreadyAdded} checked={selected.has(r.path)} onChange={() => toggle(r.path)} />
                  <span style={{ minWidth: 0 }}>
                    <strong>{r.name}</strong> {r.alreadyAdded && <span className="badge">added</span>}
                    <span className="loc-value" style={{ display: 'block' }}>{r.path}</span>
                    {r.remote && <span className="loc-value" style={{ display: 'block' }}>{r.remote}</span>}
                  </span>
                </label>
              ))}
            </div>
            <button className="btn btn-fire" style={{ marginTop: 12 }} onClick={importSelected} disabled={busy || selected.size === 0}>
              Import {selected.size} project{selected.size === 1 ? '' : 's'}
            </button>
          </>
        ))}
      </div>
    </div>
  );
}
