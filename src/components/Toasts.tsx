import { useEditor } from '../store';
import { Icon } from './Icons';

export function Toasts() {
  const toast = useEditor((s) => s.toast);
  const sheet = useEditor((s) => s.mobileSheet);
  const clear = useEditor((s) => s.clearToast);
  if (!toast) return null;

  return (
    <div className={`toast-wrap${sheet ? ' over-sheet' : ''}`} aria-live="polite">
      <button type="button" className={`toast ${toast.tone}`} onClick={() => clear(toast.id)}>
        <Icon name={toast.tone === 'error' ? 'warn' : toast.tone === 'success' ? 'check' : 'info'} size={15} />
        <span>{toast.message}</span>
      </button>
    </div>
  );
}
