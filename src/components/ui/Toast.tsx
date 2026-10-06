import { useEffect } from 'react';

interface ToastProps {
  message: string;
  type?: 'success' | 'error' | 'info';
  onClose: () => void;
}

const COLORS = {
  success: 'var(--success)',
  error: 'var(--danger)',
  info: 'var(--cool)',
};

export function Toast({ message, type = 'success', onClose }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div
      role="status"
      style={{
        position: 'fixed', top: 20, right: 20, zIndex: 9999,
        display: 'flex', alignItems: 'center', gap: 12,
        minWidth: 260, maxWidth: 440, padding: '12px 16px',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-strong)',
        borderLeft: `3px solid ${COLORS[type]}`,
        borderRadius: 'var(--radius-sm)',
        color: 'var(--text)', fontSize: 14,
        boxShadow: 'var(--shadow)',
        animation: 'slideIn 0.25s ease',
      }}
    >
      <span style={{ flex: 1 }}>{message}</span>
      <button
        onClick={onClose}
        aria-label="Dismiss"
        style={{ background: 'none', border: 'none', color: 'var(--text-faint)', fontSize: 18, cursor: 'pointer', lineHeight: 1 }}
      >
        ×
      </button>
    </div>
  );
}
