import { useEffect } from 'react';
import { useEditor } from '../store';
import { Button, Modal } from './ui';

export function ConfirmDialog() {
  const state = useEditor((s) => s.confirmState);
  const close = useEditor((s) => s.closeConfirm);

  useEffect(() => {
    if (!state) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.repeat) {
        e.preventDefault();
        useEditor.getState().closeConfirm();
        state.onConfirm();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state]);

  if (!state) return null;

  const run = () => {
    close();
    state.onConfirm();
  };

  return (
    <Modal
      open={!!state}
      onClose={close}
      title={state.title}
      className="confirm-modal"
      footer={
        <>
          <Button onClick={close}>{state.cancelLabel || '取消'}</Button>
          <Button variant={state.danger ? 'danger' : 'primary'} onClick={run}>
            {state.confirmLabel || '确定'}
          </Button>
        </>
      }
    >
      <p className="confirm-message">{state.message}</p>
    </Modal>
  );
}
