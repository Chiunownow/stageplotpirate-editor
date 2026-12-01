import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { useEditor } from '../store';
import { PRESETS, assetHref } from '../lib/catalog';
import { REPO_URL } from '../lib/links';
import { downloadDocumentJson } from '../lib/export';
import { Icon, type IconName } from './Icons';
import { Button, IconButton, MenuRow } from './ui';
import { LeftPanel, viewportCenterWorld } from './LeftPanel';
import { PropertiesPanel } from './PropertiesPanel';

export function MobileDock() {
  const tool = useEditor((s) => s.tool);
  const sheet = useEditor((s) => s.mobileSheet);
  const selection = useEditor((s) => s.selection);
  const st = () => useEditor.getState();

  const item = (icon: IconName, label: string, active: boolean, onClick: () => void, badge?: number) => (
    <button type="button" className={active ? 'active' : ''} onClick={onClick}>
      <span className="dock-icon">
        <Icon name={icon} size={22} />
        {badge ? <span className="dock-badge">{badge}</span> : null}
      </span>
      <span>{label}</span>
    </button>
  );

  return (
    <nav className="dock" aria-label="移动端工具栏">
      {item('select', '选择', tool === 'select' && !sheet, () => {
        st().setTool('select');
        st().setMobileSheet(null);
      })}
      {item('image', '素材', sheet === 'assets' || sheet === 'layers', () => st().setMobileSheet(sheet === 'assets' ? null : 'assets'))}
      {item('plus', '添加', sheet === 'actions', () => st().setMobileSheet(sheet === 'actions' ? null : 'actions'))}
      {item(
        'settings',
        '属性',
        sheet === 'props',
        () => st().setMobileSheet(sheet === 'props' ? null : 'props'),
        selection.length,
      )}
      {item('menu', '更多', sheet === 'menu', () => st().setMobileSheet(sheet === 'menu' ? null : 'menu'))}
    </nav>
  );
}

function AddSheet() {
  const st = () => useEditor.getState();
  const close = () => st().setMobileSheet(null);
  const customPresets = useEditor((s) => s.customPresets);

  const addText = () => {
    st().addTextAt(viewportCenterWorld(), '文字', { edit: true });
    close();
  };
  const addShape = (kind: 'rect' | 'ellipse') => {
    const c = viewportCenterWorld();
    st().addShape(kind, c.x - 90, c.y - 60, 180, 120);
    close();
  };
  const addLine = (arrow: boolean) => {
    const c = viewportCenterWorld();
    st().addLine(c.x - 90, c.y, c.x + 90, c.y, arrow);
    close();
  };
  const addPreset = (id: string, name?: string) => {
    st().addPresetAt(id, viewportCenterWorld());
    close();
    st().showToast(name ? `已添加预设「${name}」` : '已添加预设组合', { tone: 'success' });
  };
  const savePreset = () => {
    close();
    st().openPresetDialog();
  };

  return (
    <div className="add-sheet">
      <div className="add-grid">
        <button type="button" onClick={addText}>
          <Icon name="text" size={22} />
          <span>文字</span>
        </button>
        <button type="button" onClick={() => addShape('rect')}>
          <Icon name="rect" size={22} />
          <span>矩形</span>
        </button>
        <button type="button" onClick={() => addShape('ellipse')}>
          <Icon name="ellipse" size={22} />
          <span>椭圆</span>
        </button>
        <button type="button" onClick={() => addLine(false)}>
          <Icon name="line" size={22} />
          <span>直线</span>
        </button>
        <button type="button" onClick={() => addLine(true)}>
          <Icon name="arrow" size={22} />
          <span>箭头</span>
        </button>
        <button
          type="button"
          onClick={() => {
            st().loadSample();
            close();
            st().showToast('已加载示例舞台', { tone: 'success' });
          }}
        >
          <Icon name="stage" size={22} />
          <span>示例舞台</span>
        </button>
      </div>

      <div className="strip-head">
        <span>我的预设</span>
        <button type="button" className="strip-action" onClick={savePreset}>
          <Icon name="plus" size={13} />
          保存当前
        </button>
      </div>
      {customPresets.length ? (
        <div className="preset-strip">
          {customPresets.map((p) => (
            <button key={p.id} type="button" className="preset-card custom" onClick={() => addPreset(p.id, p.name)}>
              {p.preview ? (
                <img src={p.preview} alt="" loading="lazy" draggable={false} />
              ) : (
                <span className="preset-fallback">
                  <Icon name="preset" size={20} />
                </span>
              )}
              <span>{p.name}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="preset-empty">
          <span>选择对象后点「保存当前」，创建自己的舞台预设。</span>
        </div>
      )}

      <div className="strip-head">
        <span>内置预设</span>
        <span className="muted">点击添加到画布中央</span>
      </div>
      <div className="preset-strip">
        {PRESETS.map((p) => (
          <button key={p.id} type="button" className="preset-card" onClick={() => addPreset(p.id, p.nameZh)}>
            <img src={assetHref(p.preview)} alt="" loading="lazy" draggable={false} />
            <span>{p.nameZh}</span>
          </button>
        ))}
      </div>

      <div className="sheet-actions">
        <Button icon="download" onClick={() => st().openExport('png')}>
          导出 PNG
        </Button>
        <Button icon="file" onClick={() => st().openExport('pdf')}>
          导出 PDF
        </Button>
      </div>
    </div>
  );
}

function MenuSheet() {
  const st = () => useEditor.getState();
  const fileRef = useRef<HTMLInputElement>(null);
  const doc = useEditor((s) => s.doc);
  const close = () => st().setMobileSheet(null);

  const onOpenFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      st().loadDocument(parsed, { fit: true });
      close();
      st().showToast('已打开 JSON 文件', { tone: 'success' });
    } catch {
      st().showToast('无法读取该 JSON 文件', { tone: 'error' });
    }
  };

  return (
    <div className="menu-sheet">
      <MenuRow icon="file" label="新建空白舞台" onClick={() => {
        close();
        st().confirm({
          title: '新建空白舞台？',
          message: '当前内容将被替换（自动保存会被覆盖）。',
          confirmLabel: '新建',
          onConfirm: () => st().newDocument(),
        });
      }} />
      <MenuRow icon="stage" label="加载示例舞台" onClick={() => {
        close();
        st().confirm({
          title: '加载示例舞台？',
          message: '当前内容将被示例替换（自动保存会被覆盖）。',
          confirmLabel: '加载',
          onConfirm: () => st().loadSample(),
        });
      }} />
      <MenuRow icon="upload" label="打开 JSON 文件…" onClick={() => fileRef.current?.click()} />
      <MenuRow icon="save" label="保存 JSON" onClick={() => { downloadDocumentJson(doc); close(); st().showToast('已保存 JSON 文件', { tone: 'success' }); }} />
      <div className="menu-sep" />
      <MenuRow icon="undo" label="撤销" onClick={() => { st().undo(); close(); }} />
      <MenuRow icon="redo" label="重做" onClick={() => { st().redo(); close(); }} />
      <MenuRow icon="selectAll" label="全选" onClick={() => { st().selectAll(); close(); }} />
      <MenuRow icon="fit" label="适应画布" onClick={() => { st().fitView(); close(); }} />
      <div className="menu-sep" />
      <MenuRow icon="grid" label="显示网格" checked={doc.grid.visible} onClick={() => st().setGrid({ visible: !doc.grid.visible })} />
      <MenuRow icon="magnet" label="吸附到网格" checked={doc.grid.snap} onClick={() => st().setGrid({ snap: !doc.grid.snap })} />
      <div className="menu-sep" />
      <MenuRow icon="sparkles" label="AI Agent 控制台" onClick={() => { close(); st().openAgent(); }} />
      <MenuRow icon="help" label="快捷键与帮助" onClick={() => { close(); st().openHelp('shortcuts'); }} />
      <MenuRow icon="info" label="关于与素材版权" onClick={() => { close(); st().openHelp('about'); }} />
      <MenuRow
        icon="github"
        label="GitHub 开源仓库"
        onClick={() => {
          close();
          window.open(REPO_URL, '_blank', 'noopener,noreferrer');
        }}
      />
      <MenuRow
        icon="trash"
        label="清除本地数据"
        danger
        onClick={() => {
          close();
          st().confirm({
            title: '清除本地数据？',
            message: '将删除自动保存与偏好并重新加载示例。',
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
          });
        }}
      />
      <input ref={fileRef} type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={onOpenFile} />
    </div>
  );
}

export function MobileSheets() {
  const sheet = useEditor((s) => s.mobileSheet);
  const setSheet = useEditor((s) => s.setMobileSheet);
  if (!sheet) return null;

  const titles: Record<string, string> = {
    assets: '素材与图层',
    layers: '素材与图层',
    props: '属性',
    actions: '添加对象',
    menu: '菜单',
  };

  return createPortal(
    <div
      className="sheet-backdrop"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setSheet(null);
      }}
    >
      <div className={`sheet sheet-${sheet}`} role="dialog" aria-label={titles[sheet] || ''}>
        <div className="sheet-grab" />
        <div className="sheet-head">
          <h3>{titles[sheet]}</h3>
          {sheet === 'props' ? (
            <IconButton
              icon="close"
              label="收起"
              onClick={() => {
                useEditor.getState().setRightOpen(false);
                setSheet(null);
              }}
            />
          ) : (
            <IconButton icon="close" label="关闭" onClick={() => setSheet(null)} />
          )}
        </div>
        <div className="sheet-body">
          {sheet === 'assets' || sheet === 'layers' ? <LeftPanel /> : null}
          {sheet === 'props' ? <PropertiesPanel compact /> : null}
          {sheet === 'actions' ? <AddSheet /> : null}
          {sheet === 'menu' ? <MenuSheet /> : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
