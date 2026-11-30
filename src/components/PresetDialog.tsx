import { useEffect, useState } from 'react';
import { useEditor } from '../store';
import { Button, Modal } from './ui';

export function PresetDialog() {
  const open = useEditor((s) => s.presetDialogOpen);
  const close = useEditor((s) => s.closePresetDialog);
  const docName = useEditor((s) => s.doc.name);
  const selectionCount = useEditor((s) => s.selection.length);
  const total = useEditor((s) => s.doc.items.filter((item) => item.visible).length);
  const presetCount = useEditor((s) => s.customPresets.length);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(selectionCount ? `自定义预设 ${presetCount + 1}` : `${docName || '舞台'} 预设`);
    setBusy(false);
    // Only seed the name when the dialog opens; typing must not be overwritten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const count = selectionCount || total;

  const save = async () => {
    if (busy || !count) return;
    setBusy(true);
    const preset = await useEditor.getState().saveSelectionAsPreset(name);
    if (!preset) setBusy(false);
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="保存舞台预设"
      className="preset-dialog"
      footer={
        <>
          <Button onClick={close} disabled={busy}>
            取消
          </Button>
          <Button variant="primary" onClick={save} disabled={busy || !count}>
            {busy ? '保存中…' : '保存预设'}
          </Button>
        </>
      }
    >
      <label className="field-label" htmlFor="preset-name">
        预设名称
      </label>
      <input
        id="preset-name"
        className="input preset-name-input"
        value={name}
        maxLength={40}
        autoFocus
        placeholder="例如：主唱 + 吉他"
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void save();
          }
        }}
      />
      <p className="hint">
        {selectionCount
          ? `将保存当前选区的 ${selectionCount} 个可见对象`
          : `未选择对象，将保存整个舞台的 ${total} 个可见对象`}
        。预设保存在本机浏览器（IndexedDB），之后可一键放回画布。
      </p>
      {!count ? <p className="hint warn">画布中没有可保存的对象。</p> : null}
    </Modal>
  );
}
