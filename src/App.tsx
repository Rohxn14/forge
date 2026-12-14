import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { useForgeStore } from './store/useForgeStore';
import { IdentityScreen } from './components/screens/Identity';
import { IdentityViewScreen } from './components/screens/IdentityView';
import { HomeScreen } from './components/screens/Home';
import { FitnessScreen } from './components/screens/domains/FitnessScreen';
import { SpanishScreen } from './components/screens/domains/SpanishScreen';
import { ReadingScreen } from './components/screens/domains/ReadingScreen';
import { SpeakingScreen } from './components/screens/domains/SpeakingScreen';
import { StudyScreen } from './components/screens/domains/StudyScreen';
import { ReflectionScreen } from './components/screens/domains/ReflectionScreen';
import { DomainTimelineScreen } from './components/screens/DomainTimeline';
import { AnalyticsScreen } from './components/screens/Analytics';
import { BookLibraryScreen } from './components/screens/BookLibrary';
import { ProjectsScreen } from './components/screens/Projects';
import { JournalScreen } from './components/screens/Journal';
import { ReviewsScreen } from './components/screens/Reviews';
import { AppShell } from './components/layout/AppShell';
import { Toast } from './components/ui/Toast';
import { ConfirmDialog } from './components/ui/ConfirmDialog';

import './styles/theme.css';

/** Screens rendered inside the app shell (sidebar + content). */
const SCREENS: Record<string, () => ReactNode> = {
  home: () => <HomeScreen />,
  fitness: () => <FitnessScreen />,
  spanish: () => <SpanishScreen />,
  reading: () => <ReadingScreen />,
  speaking: () => <SpeakingScreen />,
  study: () => <StudyScreen />,
  reflection: () => <ReflectionScreen />,
  timeline: () => <DomainTimelineScreen />,
  'domain-timeline': () => <DomainTimelineScreen />,
  analytics: () => <AnalyticsScreen />,
  'book-library': () => <BookLibraryScreen />,
  'identity-view': () => <IdentityViewScreen />,
  projects: () => <ProjectsScreen />,
  journal: () => <JournalScreen />,
  reviews: () => <ReviewsScreen />,
};

function App() {
  const { loadChallenge, currentScreen, toast, hideToast } = useForgeStore();

  useEffect(() => {
    loadChallenge();
  }, [loadChallenge]);

  let content: ReactNode;
  if (currentScreen === 'loading') {
    content = (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh', color: 'var(--text-muted)' }}>
        Loading Forge…
      </div>
    );
  } else if (currentScreen === 'identity') {
    content = <IdentityScreen />;
  } else {
    const render = SCREENS[currentScreen] ?? SCREENS.home;
    content = <AppShell>{render()}</AppShell>;
  }

  return (
    <>
      {content}
      {toast && <Toast message={toast.message} type={toast.type} onClose={hideToast} />}
      <ConfirmDialog />
    </>
  );
}

export default App;
