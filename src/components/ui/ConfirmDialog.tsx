import { useEffect, useRef } from 'react';
import { useForgeStore } from '../../store/useForgeStore';

/** Themed replacement for window.confirm, driven by the store's `confirm()` action. */
export function ConfirmDialog() {
  const { confirmDialog, closeConfirm } = useForgeStore();
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!confirmDialog) return;
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeConfirm(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmDialog, closeConfirm]);

  if (!confirmDialog) return null;
  const { title, message, confirmLabel = 'Confirm', danger } = confirmDialog;

  return (
    <div className="palette-backdrop" style={{ alignItems: 'center', paddingTop: 0, zIndex: 12000 }} onMouseDown={() => closeConfirm(false)}>
      <div
        className="modal card"
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        style={{ width: 'min(420px, calc(100vw - 32px))' }}
        onMouseDown={e => e.stopPropagation()}
      >
        <h2 style={{ marginBottom: message ? 6 : 'var(--space-md)' }}>{title}</h2>
        {message && <p style={{ marginBottom: 'var(--space-md)' }}>{message}</p>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={() => closeConfirm(false)}>Cancel</button>
          <button ref={confirmRef} className={`btn ${danger ? 'btn-danger' : 'btn-fire'}`} onClick={() => closeConfirm(true)}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
