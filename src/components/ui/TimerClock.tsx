import { Pause, Play } from 'lucide-react';
import { formatClock } from '../../timer/useTimer';

interface TimerClockProps {
  elapsedMs: number;
  running: boolean;
  onPause: () => void;
  onResume: () => void;
  /** Replaces "Resume", e.g. when resuming must pause another timer first */
  resumeLabel?: string;
}

/** Big hh:mm:ss readout with a pause/resume toggle. */
export function TimerClock({ elapsedMs, running, onPause, onResume, resumeLabel = 'Resume' }: TimerClockProps) {
  return (
    <div className="timer-clock">
      <span className={`timer-dot ${running ? 'on' : ''}`} aria-hidden />
      <span className="timer-digits" role="timer" aria-label={`Elapsed ${formatClock(elapsedMs)}`}>{formatClock(elapsedMs)}</span>
      <button type="button" className="btn btn-ice" onClick={running ? onPause : onResume} style={{ padding: '8px 12px' }}>
        {running ? <><Pause size={15} /> Pause</> : <><Play size={15} /> {resumeLabel}</>}
      </button>
    </div>
  );
}
