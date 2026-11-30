import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useEditor } from '../store';
import { useIsMobile } from '../lib/hooks';
import { MenuRow } from './ui';
import type { IconName } from './Icons';

interface Entry {
  key: string;
  label?: string;
  icon?: IconName;
  shortcut?: string;
  disabled?: boolean;
  separator?: boolean;
  danger?: boolean;
  onClick?: () => void;
}

export function ContextMenu() {
  const menu = useEditor((s) => s.contextMenu);
  const doc = useEditor((s) => s.doc);
  const selection = useEditor((s) => s.selection);
  const isMobile = useIsMobile();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const st = () => useEditor.getState();

  useLayoutEffect(() => {
    if (!menu || isMobile || menu.sheet) return;
    const el = ref.current;
    if (!el) return;
    const pad = 8;
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    setPos({
      left: Math.max(pad, Math.min(menu.x, window.innerWidth - width - pad)),
      top: Math.max(pad, Math.min(menu.y, window.innerHeight - height - pad)),
    });
  }, [menu, isMobile]);

  useEffect(() => {
    if (!menu) return;
    const onDoc = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) st().setContextMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') st().setContextMenu(null);
    };
    document.addEventListener('pointerdown', onDoc, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDoc, true);
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu]);

  if (!menu) return null;

  const close = () => st().setContextMenu(null);
  const selItems = doc.items.filter((i) => selection.includes(i.id));
  const single = selItems.length === 1 ? selItems[0] : null;
  const hasSel = selItems.length > 0;
  const multi = selItems.length > 1;
  const anyGroup = selItems.some((i) => i.groupId);
  const allLocked = hasSel && selItems.every((i) => i.locked);
  const allVisible = hasSel && selItems.every((i) => i.visible);

  const run = (fn: () => void) => () => {
    close();
    fn();
  };

  const entries: Entry[] = [];
  if (hasSel) {
    if (single) {
      entries.push({
        key: 'edit',
        label: single.type === 'text' ? '编辑文字' : '编辑标签',
        icon: 'text',
        shortcut: 'Enter',
        onClick: run(() => st().startEditing(single.id, single.type === 'text' ? 'text' : 'label')),
      });
    }
    entries.push(
      { key: 'cut', label: '剪切', icon: 'cut', shortcut: 'Ctrl+X', onClick: run(() => void st().cutSelection()) },
      { key: 'copy', label: '复制', icon: 'copy', shortcut: 'Ctrl+C', onClick: run(() => void st().copySelection()) },
      { key: 'dup', label: '创建副本', icon: 'duplicate', shortcut: 'Ctrl+D', onClick: run(() => st().duplicateSelection()) },
      {
        key: 'del',
        label: '删除',
        icon: 'trash',
        shortcut: 'Del',
        danger: true,
        onClick: run(() => st().deleteSelection()),
      },
      { key: 'sep1', separator: true },
      { key: 'front', label: '置于顶层', icon: 'bringFront', onClick: run(() => st().orderSelection('front')) },
      { key: 'forward', label: '上移一层', icon: 'bringForward', onClick: run(() => st().orderSelection('forward')) },
      { key: 'backward', label: '下移一层', icon: 'sendBackward', onClick: run(() => st().orderSelection('backward')) },
      { key: 'back', label: '置于底层', icon: 'sendBack', onClick: run(() => st().orderSelection('back')) },
      { key: 'sep2', separator: true },
    );
    if (single && single.type === 'image') {
      entries.push(
        {
          key: 'flipH',
          label: '水平翻转',
          icon: 'flipH',
          onClick: run(() => st().updateItems([{ id: single.id, flipH: !single.flipH }])),
        },
        {
          key: 'flipV',
          label: '垂直翻转',
          icon: 'flipV',
          onClick: run(() => st().updateItems([{ id: single.id, flipV: !single.flipV }])),
        },
        { key: 'sep3', separator: true },
      );
    }
    entries.push(
      { key: 'group', label: '组合', icon: 'group', disabled: !multi, onClick: run(() => st().groupSelection()) },
      { key: 'ungroup', label: '取消组合', icon: 'ungroup', disabled: !anyGroup, onClick: run(() => st().ungroupSelection()) },
      {
        key: 'lock',
        label: allLocked ? '解锁' : '锁定',
        icon: allLocked ? 'unlock' : 'lock',
        onClick: run(() => st().lockItems(selection, !allLocked)),
      },
      {
        key: 'hide',
        label: allVisible ? '隐藏' : '显示',
        icon: allVisible ? 'eyeOff' : 'eye',
        onClick: run(() => st().setVisibleItems(selection, !allVisible)),
      },
      { key: 'sep4', separator: true },
      { key: 'props', label: '属性面板', icon: 'settings', onClick: run(() => st().setRightOpen(true)) },
    );
  } else {
    entries.push(
      {
        key: 'paste',
        label: '粘贴',
        icon: 'clipboard',
        shortcut: 'Ctrl+V',
        onClick: run(() => void st().pasteFromSystem()),
      },
      {
        key: 'text',
        label: '插入文字',
        icon: 'text',
        onClick: run(() => {
          const stt = st();
          const v = stt.view;
          const w = stt.viewport.w || stt.doc.page.width;
          const h = stt.viewport.h || stt.doc.page.height;
          stt.addTextAt({ x: (w / 2 - v.x) / v.zoom, y: (h / 2 - v.y) / v.zoom }, '文字', { edit: true });
        }),
      },
      { key: 'all', label: '全选', icon: 'selectAll', shortcut: 'Ctrl+A', onClick: run(() => st().selectAll()) },
      { key: 'sep1', separator: true },
      { key: 'fit', label: '适应画布', icon: 'fit', onClick: run(() => st().fitView()) },
      { key: 'png', label: '导出 PNG…', icon: 'download', onClick: run(() => st().openExport('png')) },
      { key: 'pdf', label: '导出 PDF…', icon: 'file', onClick: run(() => st().openExport('pdf')) },
      { key: 'sep2', separator: true },
      { key: 'agent', label: 'AI Agent 控制台', icon: 'sparkles', onClick: run(() => st().openAgent()) },
    );
  }

  if (isMobile || menu.sheet) {
    return createPortal(
      <div className="sheet-backdrop context-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
        <div className="context-sheet" ref={ref} role="menu">
          <div className="sheet-grab" />
          <div className="context-sheet-head">
            <span>{hasSel ? `${selItems.length} 个对象` : '画布'}</span>
            <span className="muted">{hasSel ? '长按呼出' : ''}</span>
          </div>
          <div className="context-list">
            {entries.map((entry) =>
              entry.separator ? (
                <div key={entry.key} className="menu-sep" />
              ) : (
                <MenuRow
                  key={entry.key}
                  icon={entry.icon}
                  label={entry.label || ''}
                  shortcut={entry.shortcut}
                  disabled={entry.disabled}
                  danger={entry.danger}
                  onClick={entry.onClick}
                />
              ),
            )}
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div
      className="context-menu"
      ref={ref}
      style={{ left: pos.left, top: pos.top }}
      role="menu"
    >
      {entries.map((entry) =>
        entry.separator ? (
          <div key={entry.key} className="menu-sep" />
        ) : (
          <MenuRow
            key={entry.key}
            icon={entry.icon}
            label={entry.label || ''}
            shortcut={entry.shortcut}
            disabled={entry.disabled}
            danger={entry.danger}
            onClick={entry.onClick}
          />
        ),
      )}
    </div>,
    document.body,
  );
}
