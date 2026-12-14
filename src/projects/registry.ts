import { useCallback, useEffect, useState } from 'react';
import { Folder, Github, Gitlab, Globe, Database, Cloud, NotebookPen, Link2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { api } from '../api/client';

export type LocationKind =
  | 'local' | 'github' | 'gitlab' | 'kaggle' | 'colab' | 'huggingface' | 'drive' | 'url' | 'other';

export interface Location {
  id: string;
  kind: LocationKind;
  label: string;
  value: string;
}

/** active = being worked on (shows up in Study); archived = parked; closed = finished or dropped. */
export type ProjectStatus = 'active' | 'archived' | 'closed';

export interface Project {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  tags: string[];
  locations: Location[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string | null;
}

export const KIND_META: Record<LocationKind, { label: string; icon: LucideIcon }> = {
  local: { label: 'Local folder', icon: Folder },
  github: { label: 'GitHub', icon: Github },
  gitlab: { label: 'GitLab', icon: Gitlab },
  kaggle: { label: 'Kaggle', icon: Database },
  colab: { label: 'Colab', icon: NotebookPen },
  huggingface: { label: 'Hugging Face', icon: Cloud },
  drive: { label: 'Google Drive', icon: Cloud },
  url: { label: 'Link', icon: Globe },
  other: { label: 'Other', icon: Link2 },
};

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  active: 'Active', archived: 'Archived', closed: 'Closed',
};

/** Guess what a pasted location is: a folder path or a known site. */
export function detectKind(value: string): LocationKind {
  const v = value.trim();
  if (/^([a-zA-Z]:[\\/]|\\\\|\/|~)/.test(v)) return 'local';
  let host = '';
  try { host = new URL(/^https?:\/\//.test(v) ? v : `https://${v}`).hostname; } catch { return 'other'; }
  if (host.includes('github.com')) return 'github';
  if (host.includes('gitlab.com')) return 'gitlab';
  if (host.includes('kaggle.com')) return 'kaggle';
  if (host.includes('colab.research.google.com')) return 'colab';
  if (host.includes('huggingface.co')) return 'huggingface';
  if (host.includes('drive.google.com') || host.includes('docs.google.com')) return 'drive';
  return v.includes('.') ? 'url' : 'other';
}

export function locationHref(loc: Location): string {
  return /^https?:\/\//.test(loc.value) ? loc.value : `https://${loc.value}`;
}

/** Open a location: links in a new tab, local folders through the server. */
export async function openLocation(project: Project, loc: Location, app: 'folder' | 'code' = 'folder') {
  if (loc.kind === 'local') await api.openProjectLocation(project.id, loc.id, app);
  else window.open(locationHref(loc), '_blank', 'noopener,noreferrer');
  api.touchProject(project.id).catch(() => {});
}

export function useProjects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const rows: Project[] = await api.getProjects();
      setProjects(rows);
      setError(null);
    } catch {
      setError('Could not reach the Forge server. Is it running?');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  return { projects, loading, error, reload };
}
