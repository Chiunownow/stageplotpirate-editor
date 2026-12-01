import { useEffect, useRef, useState } from 'react';
import { useEditor } from '../store';
import { useIsMobile, useIsTablet } from '../lib/hooks';
import { downloadDocumentJson } from '../lib/export';
import { ASSETS } from '../lib/catalog';
import { REPO_URL } from '../lib/links';
import { Icon, Logo, type IconName } from './Icons';
import { IconButton, MenuRow } from './ui';

interface MenuEntry {
  key: string;
  label?: string;
  icon?: IconName;
  shortcut?: string;
  disabled?: boolean;
  separator?: boolean;
  checked?: boolean;
  danger?: boolean;
  onClick?: () => void;
}

function MenuButton({ label, entries }: { label: string; entries: MenuEntry[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDoc, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDoc, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="menu-wrap" ref={ref}>
      <button
        type="button"
        className={`menu-btn${open ? ' open' : ''}`}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
        <Icon name="chevronDown" size={12} />
      </button>
      {open ? (
        <div className="menu-pop">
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
                checked={entry.checked}
                danger={entry.danger}
                onClick={() => {
                  setOpen(false);
                  entry.onClick?.();
                }}
              />
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}

export function TopBar() {
  const doc = useEditor((s) => s.doc);
  const selection = useEditor((s) => s.selection);
  const pastCount = useEditor((s) => s.past.length);
  const futureCount = useEditor((s) => s.future.length);
  const clipboardReady = useEditor((s) => s.clipboardReady);
  const customAssetCount = useEditor((s) => Object.keys(s.customAssets).length);
  const isMobile = useIsMobile();
  const isTablet = useIsTablet();

  const [nameDraft, setNameDraft] = useState(doc.name);
  const nameFocused = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!nameFocused.current) setNameDraft(doc.name);
  }, [doc.name]);

  const commitName = () => {
    const clean = nameDraft.trim() || '未命名舞台';
    setNameDraft(clean);
    useEditor.getState().setDocName(clean);
  };

  const st = () => useEditor.getState();
  const hasSel = selection.length > 0;
  const multi = selection.length > 1;
  const selectedItems = doc.items.filter((i) => selection.includes(i.id));
  const anyGroup = selectedItems.some((i) => i.groupId);
  const allLocked = hasSel && selectedItems.every((i) => i.locked);

  const confirmReplace = (title: string, message: string, action: () => void) => {
    if (!doc.items.length) {
      action();
      return;
    }
    st().confirm({ title, message, confirmLabel: '继续', onConfirm: action });
  };

  const onOpenFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      st().loadDocument(parsed, { fit: true });
      st().showToast(`已打开「${parsed?.name || file.name}」`, { tone: 'success' });
    } catch {
      st().showToast('无法读取该 JSON 文件', { tone: 'error' });
    }
  };

  const fileMenu: MenuEntry[] = [
    {
      key: 'new',
      label: '新建空白舞台',
      icon: 'file',
      onClick: () =>
        confirmReplace('新建空白舞台？', '当前内容将被替换（自动保存会被覆盖）。', () => {
          st().newDocument();
          st().showToast('已新建空白舞台', { tone: 'success' });
        }),
    },
    {
      key: 'sample',
      label: '加载示例舞台',
      icon: 'stage',
      onClick: () =>
        confirmReplace('加载示例舞台？', '当前内容将被示例替换（自动保存会被覆盖）。', () => {
          st().loadSample();
          st().showToast('已加载示例舞台', { tone: 'success' });
        }),
    },
    { key: 's1', separator: true },
    { key: 'open', label: '打开 JSON 文件…', icon: 'upload', onClick: () => fileRef.current?.click() },
    {
      key: 'save',
      label: '保存 JSON',
      icon: 'save',
      shortcut: 'Ctrl+S',
      onClick: () => {
        downloadDocumentJson(doc);
        st().showToast('已保存 JSON 文件', { tone: 'success' });
      },
    },
    {
      key: 'copyjson',
      label: '复制文档 JSON',
      icon: 'copy',
      onClick: async () => {
        try {
          await navigator.clipboard.writeText(JSON.stringify(doc, null, 2));
          st().showToast('文档 JSON 已复制到剪贴板', { tone: 'success' });
        } catch {
          st().showToast('复制失败，请使用保存 JSON', { tone: 'error' });
        }
      },
    },
    { key: 's2', separator: true },
    { key: 'png', label: '导出 PNG…', icon: 'download', shortcut: 'Ctrl+E', onClick: () => st().openExport('png') },
    { key: 'pdf', label: '导出 PDF…', icon: 'download', onClick: () => st().openExport('pdf') },
    { key: 's3', separator: true },
    { key: 'agent', label: 'AI Agent 控制台', icon: 'sparkles', onClick: () => st().openAgent() },
  ];

  const editMenu: MenuEntry[] = [
    { key: 'undo', label: '撤销', icon: 'undo', shortcut: 'Ctrl+Z', disabled: !pastCount, onClick: () => st().undo() },
    { key: 'redo', label: '重做', icon: 'redo', shortcut: 'Ctrl+Shift+Z', disabled: !futureCount, onClick: () => st().redo() },
    { key: 'e1', separator: true },
    { key: 'cut', label: '剪切', icon: 'cut', shortcut: 'Ctrl+X', disabled: !hasSel, onClick: () => void st().cutSelection() },
    { key: 'copy', label: '复制', icon: 'copy', shortcut: 'Ctrl+C', disabled: !hasSel, onClick: () => void st().copySelection() },
    { key: 'paste', label: '粘贴', icon: 'clipboard', shortcut: 'Ctrl+V', disabled: !clipboardReady, onClick: () => void st().pasteFromSystem() },
    { key: 'dup', label: '创建副本', icon: 'duplicate', shortcut: 'Ctrl+D', disabled: !hasSel, onClick: () => st().duplicateSelection() },
    { key: 'del', label: '删除', icon: 'trash', shortcut: 'Delete', disabled: !hasSel, danger: true, onClick: () => st().deleteSelection() },
    { key: 'e2', separator: true },
    { key: 'all', label: '全选', icon: 'selectAll', shortcut: 'Ctrl+A', onClick: () => st().selectAll() },
  ];

  const viewMenu: MenuEntry[] = [
    { key: 'fit', label: '适应画布', icon: 'fit', shortcut: 'Ctrl+0', onClick: () => st().fitView() },
    { key: '100', label: '实际大小 100%', icon: 'zoomIn', shortcut: 'Ctrl+1', onClick: () => st().actualSize() },
    { key: 'zin', label: '放大', icon: 'zoomIn', shortcut: 'Ctrl+=', onClick: () => st().zoomBy(1.2) },
    { key: 'zout', label: '缩小', icon: 'zoomOut', shortcut: 'Ctrl+-', onClick: () => st().zoomBy(1 / 1.2) },
    { key: 'v1', separator: true },
    {
      key: 'grid',
      label: '显示网格',
      icon: 'grid',
      checked: doc.grid.visible,
      onClick: () => st().setGrid({ visible: !doc.grid.visible }),
    },
    {
      key: 'snap',
      label: '吸附到网格',
      icon: 'magnet',
      checked: doc.grid.snap,
      onClick: () => st().setGrid({ snap: !doc.grid.snap }),
    },
    { key: 'v2', separator: true },
    {
      key: 'panel',
      label: '属性面板',
      icon: 'panelRight',
      checked: st().rightOpen,
      onClick: () => st().setRightOpen(!st().rightOpen),
    },
  ];

  const arrangeMenu: MenuEntry[] = [
    {
      key: 'front',
      label: '置于顶层',
      icon: 'bringFront',
      shortcut: 'Ctrl+]',
      disabled: !hasSel,
      onClick: () => st().orderSelection('front'),
    },
    {
      key: 'back',
      label: '置于底层',
      icon: 'sendBack',
      shortcut: 'Ctrl+[',
      disabled: !hasSel,
      onClick: () => st().orderSelection('back'),
    },
    {
      key: 'forward',
      label: '上移一层',
      icon: 'bringForward',
      disabled: !hasSel,
      onClick: () => st().orderSelection('forward'),
    },
    {
      key: 'backward',
      label: '下移一层',
      icon: 'sendBackward',
      disabled: !hasSel,
      onClick: () => st().orderSelection('backward'),
    },
    { key: 'a1', separator: true },
    { key: 'gl', label: '左对齐', icon: 'alignLeft', disabled: !hasSel, onClick: () => st().alignSelection('left') },
    { key: 'ghc', label: '水平居中', icon: 'alignCenterH', disabled: !hasSel, onClick: () => st().alignSelection('hcenter') },
    { key: 'gr', label: '右对齐', icon: 'alignRight', disabled: !hasSel, onClick: () => st().alignSelection('right') },
    { key: 'gt', label: '顶对齐', icon: 'alignTop', disabled: !hasSel, onClick: () => st().alignSelection('top') },
    { key: 'gvc', label: '垂直居中', icon: 'alignCenterV', disabled: !hasSel, onClick: () => st().alignSelection('vcenter') },
    { key: 'gb', label: '底对齐', icon: 'alignBottom', disabled: !hasSel, onClick: () => st().alignSelection('bottom') },
    { key: 'a2', separator: true },
    { key: 'dh', label: '水平等距分布', icon: 'distributeH', disabled: selection.length < 3, onClick: () => st().distributeSelection('h') },
    { key: 'dv', label: '垂直等距分布', icon: 'distributeV', disabled: selection.length < 3, onClick: () => st().distributeSelection('v') },
    { key: 'a3', separator: true },
    { key: 'group', label: '组合', icon: 'group', shortcut: 'Ctrl+G', disabled: !multi, onClick: () => st().groupSelection() },
    { key: 'ungroup', label: '取消组合', icon: 'ungroup', shortcut: 'Ctrl+Shift+G', disabled: !anyGroup, onClick: () => st().ungroupSelection() },
    { key: 'a4', separator: true },
    {
      key: 'lock',
      label: allLocked ? '解锁' : '锁定',
      icon: allLocked ? 'unlock' : 'lock',
      shortcut: 'Ctrl+L',
      disabled: !hasSel,
      onClick: () => st().lockItems(selection, !allLocked),
    },
  ];

  const helpMenu: MenuEntry[] = [
    { key: 'shortcuts', label: '快捷键与帮助', icon: 'help', shortcut: '?', onClick: () => st().openHelp('shortcuts') },
    { key: 'agentdoc', label: 'AI Agent API 文档', icon: 'code', onClick: () => st().openHelp('agent') },
    { key: 'about', label: '关于与素材版权', icon: 'info', onClick: () => st().openHelp('about') },
    {
      key: 'github',
      label: 'GitHub 开源仓库',
      icon: 'github',
      onClick: () => window.open(REPO_URL, '_blank', 'noopener,noreferrer'),
    },
    { key: 'h1', separator: true },
    {
      key: 'reset',
      label: '清除本地数据',
      icon: 'trash',
      danger: true,
      onClick: () =>
        st().confirm({
          title: '清除本地数据？',
          message: '将删除自动保存、最近使用的素材与面板偏好，并重新加载示例。',
          confirmLabel: '清除',
          danger: true,
          onConfirm: () => {
            try {
              localStorage.removeItem('stageplot:autosave:v1');
              localStorage.removeItem('stageplot:recent');
              localStorage.removeItem('stageplot:categoryOpen');
            } catch {
              /* ignore */
            }
            st().loadSample();
            st().showToast('本地数据已清除', { tone: 'success' });
          },
        }),
    },
  ];

  return (
    <header className="topbar">
      <Logo size={30} />
      {!isMobile ? (
        <div className="brand">
          StagePlot<span>Pirate</span>
        </div>
      ) : null}
      <input
        className="doc-name"
        value={nameDraft}
        title="舞台名称"
        aria-label="舞台名称"
        onChange={(e) => setNameDraft(e.target.value)}
        onFocus={(e) => {
          nameFocused.current = true;
          e.currentTarget.select();
        }}
        onBlur={() => {
          nameFocused.current = false;
          commitName();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setNameDraft(doc.name);
            e.currentTarget.blur();
          }
        }}
      />
      {!isMobile ? (
        <nav className="top-menus">
          <MenuButton label="文件" entries={fileMenu} />
          <MenuButton label="编辑" entries={editMenu} />
          <MenuButton label="视图" entries={viewMenu} />
          <MenuButton label="排列" entries={arrangeMenu} />
          <MenuButton label="帮助" entries={helpMenu} />
        </nav>
      ) : null}
      <div className="spacer" />
      {isMobile ? (
        <>
          <IconButton icon="undo" label="撤销" disabled={!pastCount} onClick={() => st().undo()} />
          <IconButton icon="redo" label="重做" disabled={!futureCount} onClick={() => st().redo()} />
        </>
      ) : null}
      {!isMobile ? (
        <button type="button" className="tb-agent" onClick={() => st().openAgent()} title="AI Agent 控制台">
          <Icon name="sparkles" size={15} />
          <span>{isTablet ? 'AI' : 'AI Agent'}</span>
        </button>
      ) : null}
      <button type="button" className="tb-export" onClick={() => st().openExport('png')} title="导出 PNG / PDF">
        <Icon name="download" size={16} />
        {!isMobile ? <span>导出</span> : null}
      </button>
      {!isMobile ? <IconButton icon="help" label="帮助" onClick={() => st().openHelp('shortcuts')} /> : null}
      <a
        className="icon-btn gh-link"
        href={REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        title="GitHub 开源仓库"
        aria-label="GitHub 开源仓库"
      >
        <Icon name="github" size={17} />
      </a>

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={onOpenFile}
      />
      <span className="sr-only" aria-live="polite">
        {doc.items.length} 个对象 · {Object.keys(ASSETS).length + customAssetCount} 个可用素材
      </span>
    </header>
  );
}
