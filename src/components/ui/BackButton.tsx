import type { CSSProperties } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useForgeStore } from '../../store/useForgeStore';

const SCREEN_LABELS: Record<string, string> = {
  home: 'Today',
  reading: 'Read',
  'book-library': 'Library',
  speaking: 'Speak',
  study: 'Study',
  'study-analytics': 'Study Analytics',
  fitness: 'Train',
  language: 'Language',
  spanish: 'Language',
  reflection: 'Journal',
  journal: 'Journal archive',
  projects: 'Projects',
  reviews: 'Reviews',
  analytics: 'Analytics',
  'domain-timeline': 'Logs',
  timeline: 'Logs',
  'identity-view': 'Identity',
};

export function BackButton({
  style,
  className = 'btn btn-ghost',
}: {
  style?: CSSProperties;
  className?: string;
}) {
  const { navHistory, goBack } = useForgeStore();
  const prevScreen = navHistory[navHistory.length - 1]?.screen ?? 'home';
  const label = SCREEN_LABELS[prevScreen] ?? 'Back';

  return (
    <button
      type="button"
      onClick={goBack}
      className={className}
      style={{ marginBottom: 'var(--space-sm)', padding: '6px 10px', ...style }}
    >
      <ArrowLeft size={16} /> {label}
    </button>
  );
}
