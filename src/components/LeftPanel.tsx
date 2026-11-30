import { useMemo } from 'react';
import { useEditor } from '../store';
import {
  ASSETS,
  CATEGORIES,
  PRESETS,
  assetHref,
  searchAssets,
  type CatalogCategory,
  type CatalogItem,
  type Preset,
} from '../lib/catalog';
import { useIsMobile } from '../lib/hooks';
import type { Item, Point } from '../types';
import { Icon, type IconName } from './Icons';
import { IconButton } from './ui';

export function viewportCenterWorld(): Point {
  const st = useEditor.getState();
  const v = st.view;
  const w = st.viewport.w || st.doc.page.width;
  const h = st.viewport.h || st.doc.page.height;
  return { x: (w / 2 - v.x) / v.zoom, y: (h / 2 - v.y) / v.zoom };
}

function addAssetToCenter(assetKey: string) {
  const st = useEditor.getState();
  st.addAssetAt(assetKey, viewportCenterWorld());
}

function addPresetToCenter(presetId: string) {
  const st = useEditor.getState();
  st.addPresetAt(presetId, viewportCenterWorld());
}

function AssetCell({ entry }: { entry: CatalogItem }) {
  const add = () => addAssetToCenter(entry.asset);
  return (
    <button
      type="button"
      className="asset-cell"
      title={`${entry.title} · 点击添加，拖拽到画布`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-stageplot-asset', entry.asset);
        e.dataTransfer.setData('text/plain', entry.asset);
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onClick={add}
    >
      <img src={assetHref(entry.thumb)} alt="" loading="lazy" decoding="async" draggable={false} />
      <span>{entry.title}</span>
    </button>
  );
}

function PresetCard({ preset }: { preset: Preset }) {
  return (
    <button
      type="button"
      className="preset-card"
      title={`${preset.nameZh} · 点击添加，拖拽到画布`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-stageplot-preset', preset.id);
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onClick={() => addPresetToCenter(preset.id)}
    >
      <img src={assetHref(preset.preview)} alt="" loading="lazy" decoding="async" draggable={false} />
      <span>{preset.nameZh}</span>
    </button>
  );
}

function CategorySection({ category }: { category: CatalogCategory }) {
  const openMap = useEditor((s) => s.categoryOpen);
  const toggle = useEditor((s) => s.toggleCategory);
  const open = !!openMap[category.id];
  return (
    <div className={`cat${open ? ' open' : ''}`}>
      <button type="button" className="cat-head" onClick={() => toggle(category.id)}>
        <Icon name={open ? 'chevronDown' : 'chevronRight'} size={14} />
        <span className="zh">{category.nameZh}</span>
        <span className="en">{category.name}</span>
        <span className="count">{category.items.length}</span>
      </button>
      {open ? (
        <div className="asset-grid">
          {category.items.map((entry) => (
            <AssetCell key={entry.id} entry={entry} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function AssetsPanel() {
  const query = useEditor((s) => s.assetQuery);
  const setQuery = useEditor((s) => s.setAssetQuery);
  const recent = useEditor((s) => s.recentAssets);

  const results = useMemo(() => {
    if (!query.trim()) return null;
    return searchAssets(query, { limit: 160 });
  }, [query]);

  const recentItems = recent
    .map((key) => {
      const asset = ASSETS[key];
      return asset ? { key, asset } : null;
    })
    .filter((v): v is { key: string; asset: (typeof ASSETS)[string] } => !!v);

  return (
    <div className="assets-panel">
      <div className="panel-pad">
        <div className="search-box">
          <Icon name="search" size={15} />
          <input
            value={query}
            placeholder="搜索素材，如 Singer、话筒…"
            aria-label="搜索素材"
            onChange={(e) => setQuery(e.target.value)}
          />
          {query ? <IconButton icon="close" label="清除搜索" size={14} onClick={() => setQuery('')} /> : null}
        </div>
      </div>

      {results ? (
        <div className="search-results">
          <div className="strip-head">
            <span>搜索结果</span>
            <span className="muted">{results.length} 项</span>
          </div>
          {results.length ? (
            <div className="asset-grid">
              {results.map((r) => (
                <AssetCell key={r.item.id} entry={r.item} />
              ))}
            </div>
          ) : (
            <div className="empty-note">未找到匹配素材，试试英文关键词（如 mic、wedge、drum）。</div>
          )}
        </div>
      ) : (
        <>
          <div className="strip-head">
            <span>舞台预设</span>
            <span className="muted">一键组合</span>
          </div>
          <div className="preset-strip">
            {PRESETS.map((p) => (
              <PresetCard key={p.id} preset={p} />
            ))}
          </div>

          {recentItems.length ? (
            <>
              <div className="strip-head">
                <span>最近使用</span>
              </div>
              <div className="recent-strip">
                {recentItems.map(({ key, asset }) => (
                  <button
                    key={key}
                    type="button"
                    className="recent-cell"
                    title={`${asset.title} · 点击添加`}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-stageplot-asset', key);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => addAssetToCenter(key)}
                  >
                    <img src={assetHref(asset.thumb)} alt="" loading="lazy" draggable={false} />
                  </button>
                ))}
              </div>
            </>
          ) : null}

          <div className="strip-head">
            <span>素材库</span>
            <span className="muted">{CATEGORIES.length} 类</span>
          </div>
          <div className="cat-list">
            {CATEGORIES.map((cat) => (
              <CategorySection key={cat.id} category={cat} />
            ))}
          </div>
        </>
      )}
      <div className="panel-hint">点击添加到画布中央 · 拖拽可精确放置</div>
    </div>
  );
}

function groupHue(groupId: string): number {
  let hash = 0;
  for (let i = 0; i < groupId.length; i++) hash = (hash * 31 + groupId.charCodeAt(i)) | 0;
  return Math.abs(hash) % 360;
}

function itemDisplayName(item: Item): string {
  if (item.type === 'text') return item.text.split('\n')[0] || '文字';
  if (item.label.text.trim()) return item.label.text;
  if (item.type === 'image') return item.title || item.asset;
  if (item.type === 'line') return '连线';
  return item.type === 'rect' ? '矩形' : '椭圆';
}

function itemIcon(item: Item): IconName {
  if (item.type === 'text') return 'text';
  if (item.type === 'line') return 'line';
  if (item.type === 'rect') return 'rect';
  if (item.type === 'ellipse') return 'ellipse';
  return 'image';
}

function LayersPanel() {
  const doc = useEditor((s) => s.doc);
  const selection = useEditor((s) => s.selection);
  const items = useMemo(() => [...doc.items].reverse(), [doc.items]);
  const st = () => useEditor.getState();

  if (!items.length) {
    return <div className="empty-note">画布还没有对象。从「素材」拖入人物、乐器或使用顶部工具创建图形。</div>;
  }

  return (
    <div className="layers-panel">
      <div className="strip-head">
        <span>图层</span>
        <span className="muted">{items.length} 个对象 · 顶层在前</span>
      </div>
      <div className="layer-list">
        {items.map((item) => {
          const sel = selection.includes(item.id);
          const asset = item.type === 'image' ? ASSETS[item.asset] : undefined;
          return (
            <div
              key={item.id}
              className={`layer-row${sel ? ' sel' : ''}${item.visible ? '' : ' hidden'}`}
              onClick={(e) => st().selectWithMode(item.id, e.shiftKey || e.metaKey || e.ctrlKey ? 'toggle' : 'replace')}
              onDoubleClick={() => st().startEditing(item.id, item.type === 'text' ? 'text' : 'label')}
            >
              <span className="layer-icon">
                {asset ? (
                  <img src={assetHref(asset.thumb)} alt="" loading="lazy" draggable={false} />
                ) : (
                  <Icon name={itemIcon(item)} size={14} />
                )}
              </span>
              <span className="layer-name" title={itemDisplayName(item)}>
                {itemDisplayName(item)}
              </span>
              {item.groupId ? (
                <span
                  className="group-dot"
                  title="已组合"
                  style={{ background: `hsl(${groupHue(item.groupId)} 70% 55%)` }}
                />
              ) : null}
              <span className={`layer-actions${item.locked || !item.visible || sel ? ' always' : ''}`}>
                <IconButton
                  icon={item.visible ? 'eye' : 'eyeOff'}
                  label={item.visible ? '隐藏' : '显示'}
                  size={14}
                  onClick={(e) => {
                    e.stopPropagation();
                    st().setVisibleItems([item.id], !item.visible);
                  }}
                />
                <IconButton
                  icon={item.locked ? 'lock' : 'unlock'}
                  label={item.locked ? '解锁' : '锁定'}
                  size={14}
                  onClick={(e) => {
                    e.stopPropagation();
                    st().lockItems([item.id], !item.locked);
                  }}
                />
                <IconButton
                  icon="more"
                  label="更多"
                  size={14}
                  onClick={(e) => {
                    e.stopPropagation();
                    const rect = (e.currentTarget as HTMLButtonElement).getBoundingClientRect();
                    if (!st().selection.includes(item.id)) st().selectWithMode(item.id, 'replace');
                    st().setContextMenu({ x: rect.right, y: rect.bottom, itemId: item.id });
                  }}
                />
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LeftPanel() {
  const leftTab = useEditor((s) => s.leftTab);
  const setLeftTab = useEditor((s) => s.setLeftTab);
  const isMobile = useIsMobile();

  return (
    <aside className={`sidebar left-panel${isMobile ? ' in-sheet' : ''}`}>
      <div className="sidebar-tabs">
        <button
          type="button"
          className={leftTab === 'assets' ? 'active' : ''}
          onClick={() => setLeftTab('assets')}
        >
          <Icon name="image" size={15} />
          素材
        </button>
        <button
          type="button"
          className={leftTab === 'layers' ? 'active' : ''}
          onClick={() => setLeftTab('layers')}
        >
          <Icon name="layers" size={15} />
          图层
        </button>
      </div>
      <div className="sidebar-body">{leftTab === 'layers' ? <LayersPanel /> : <AssetsPanel />}</div>
    </aside>
  );
}
