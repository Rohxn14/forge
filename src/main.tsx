import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import "./styles/theme.css";

// Leftovers from removed features: the old browser-only project list and the Train timer.
try {
  localStorage.removeItem('forge.projects.v1');
  localStorage.removeItem('forge.timer.fitness');
} catch {
  /* storage unavailable */
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
