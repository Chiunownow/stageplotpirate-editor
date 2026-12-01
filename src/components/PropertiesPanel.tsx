import { useState } from 'react';
import { useEditor } from '../store';
import type { Item, ItemLabel, LabelPos, LineItem, ShapeItem, TextItem } from '../types';
import {
  getSelectionFrame,
  moveItemBy,
  normalizeAngle,
  rotateItemsAround,
  scaleItemsInBounds,
} from '../lib/geometry';
import { PAGE_PRESETS } from '../lib/doc';
import { downloadDocumentJson } from '../lib/export';
import { Button, ColorField, Field, IconButton, NumberField, Section, Segmented, Switch, TextField } from './ui';
import { Icon } from './Icons';

const LABEL_POS_OPTIONS: { value: LabelPos; label: string }[] = [
  { value: 'bottom', label: '下' },
  { value: 'center', label: '中' },
  { value: 'top', label: '上' },
  { value: 'none', label: '无' },
];

function PageProperties() {
  const doc = useEditor((s) => s.doc);
  const st = () => useEditor.getState();
  const presetId =
    PAGE_PRESETS.find((p) => p.width === doc.page.width && p.height === doc.page.height)?.id || 'custom';
  const imageCount = doc.items.filter((i) => i.type === 'image').length;
  const textCount = doc.items.filter((i) => i.type === 'text').length;
  const otherCount = doc.items.length - imageCount - textCount;

  return (
    <div className="props-content">
      <div className="props-title">
        <div>
          <h3>页面</h3>
          <p className="muted">舞台画布与网格设置</p>
        </div>
      </div>

      <Section title="页面尺寸" icon="rect">
        <Field label="预设">
          <select
            className="input select"
            value={presetId}
            onChange={(e) => {
              if (e.target.value !== 'custom') st().applyPagePreset(e.target.value);
            }}
          >
            {PAGE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.width}×{p.height}
              </option>
            ))}
            <option value="custom">自定义</option>
          </select>
        </Field>
        <div className="grid-2">
          <Field label="宽度">
            <NumberField value={doc.page.width} min={100} max={8000} onChange={(v) => st().setPage({ width: v })} />
          </Field>
          <Field label="高度">
            <NumberField value={doc.page.height} min={100} max={8000} onChange={(v) => st().setPage({ height: v })} />
          </Field>
        </div>
        <Field label="背景">
          <ColorField value={doc.page.background} onChange={(v) => st().setPage({ background: v })} />
        </Field>
        <div className="row-actions">
          <Button size="sm" icon="fit" onClick={() => st().fitView()}>
            适应画布
          </Button>
          <Button size="sm" icon="download" onClick={() => st().openExport('png')}>
            导出
          </Button>
        </div>
      </Section>

      <Section title="网格与吸附" icon="grid">
        <Field label="显示网格">
          <Switch checked={doc.grid.visible} onChange={(v) => st().setGrid({ visible: v })} label="显示网格" />
        </Field>
        <Field label="吸附">
          <Switch checked={doc.grid.snap} onChange={(v) => st().setGrid({ snap: v })} label="吸附到网格" />
        </Field>
        <Field label="网格大小">
          <NumberField
            value={doc.grid.size}
            min={2}
            max={200}
            suffix="px"
            onChange={(v) => st().setGrid({ size: v })}
          />
        </Field>
        <p className="hint">按住 Alt 拖动可临时关闭吸附；Shift 保持水平/垂直或等比。</p>
      </Section>

      <Section title="文档" icon="file" defaultOpen={false}>
        <div className="stat-grid">
          <div className="stat">
            <span className="stat-num">{doc.items.length}</span>
            <span className="stat-label">对象</span>
          </div>
          <div className="stat">
            <span className="stat-num">{imageCount}</span>
            <span className="stat-label">图片</span>
          </div>
          <div className="stat">
            <span className="stat-num">{textCount}</span>
            <span className="stat-label">文字</span>
          </div>
          <div className="stat">
            <span className="stat-num">{otherCount}</span>
            <span className="stat-label">图形</span>
          </div>
        </div>
        <div className="row-actions">
          <Button size="sm" icon="save" onClick={() => downloadDocumentJson(doc)}>
            保存 JSON
          </Button>
          <Button size="sm" icon="sparkles" onClick={() => st().openAgent()}>
            Agent 控制台
          </Button>
        </div>
        <p className="hint">文档结构版本 v1 · 自动保存到浏览器本地。</p>
      </Section>
    </div>
  );
}

function selectedItemsOf(items: Item[], selection: string[]): Item[] {
  const set = new Set(selection);
  return items.filter((i) => set.has(i.id));
}

export function PropertiesPanel({ compact = false }: { compact?: boolean }) {
  const doc = useEditor((s) => s.doc);
  const selection = useEditor((s) => s.selection);
  const items = selectedItemsOf(doc.items, selection);
  const st = () => useEditor.getState();

  if (!items.length) {
    return (
      <aside className={`sidebar right-panel${compact ? ' in-sheet' : ''}`}>
        <PageProperties />
      </aside>
    );
  }

  return (
    <aside className={`sidebar right-panel${compact ? ' in-sheet' : ''}`}>
      <SelectionProperties items={items} onPage={() => st().clearSelection()} />
    </aside>
  );
}

function SelectionProperties({ items, onPage }: { items: Item[]; onPage: () => void }) {
  const doc = useEditor((s) => s.doc);
  const selection = useEditor((s) => s.selection);
  const st = () => useEditor.getState();

  const [alignBase, setAlignBase] = useState<'selection' | 'page'>('selection');
  const [aspect, setAspect] = useState(false);

  const single = items.length === 1 ? items[0] : null;
  const frame = getSelectionFrame(items);
  const images = items.filter((i): i is Extract<Item, { type: 'image' }> => i.type === 'image');
  const shapes = items.filter((i): i is ShapeItem => i.type === 'rect' || i.type === 'ellipse');
  const lines = items.filter((i): i is LineItem => i.type === 'line');
  const texts = items.filter((i): i is TextItem => i.type === 'text');
  const labelled = items.filter((i) => i.type !== 'text');
  const firstLabelItem = labelled[0];
  const anyGroup = items.some((i) => i.groupId);
  const allLocked = items.every((i) => i.locked);
  const allVisible = items.every((i) => i.visible);

  const update = (changes: Array<{ id: string } & Record<string, unknown>>) => st().updateItems(changes);
  const patchAll = (patch: Record<string, unknown>, filter?: (i: Item) => boolean) => {
    const target = filter ? items.filter(filter) : items;
    update(target.map((i) => ({ id: i.id, ...patch })));
  };
  const patchLabel = (patch: Partial<ItemLabel>) => {
    update(labelled.map((i) => ({ id: i.id, label: { ...i.label, ...patch } })));
  };

  const setFramePos = (axis: 'x' | 'y', value: number) => {
    if (!frame) return;
    const dx = axis === 'x' ? value - frame.x : 0;
    const dy = axis === 'y' ? value - frame.y : 0;
    if (!dx && !dy) return;
    st().mutate((d) => ({
      ...d,
      items: d.items.map((i) => (selection.includes(i.id) && !i.locked ? moveItemBy(i, dx, dy) : i)),
    }));
  };

  const setFrameSize = (axis: 'w' | 'h', value: number) => {
    if (single && single.type !== 'line') {
      const v = Math.max(8, value);
      if (axis === 'w') {
        const patch: Record<string, unknown> = { w: v };
        if (aspect && single.w > 0) patch.h = Math.round((single.h * v) / single.w);
        update([{ id: single.id, ...patch }]);
      } else {
        const patch: Record<string, unknown> = { h: v };
        if (aspect && single.h > 0) patch.w = Math.round((single.w * v) / single.h);
        update([{ id: single.id, ...patch }]);
      }
      return;
    }
    if (!frame) return;
    // Multi-selection / group: scale uniformly on both axes so the internal
    // layout of the selection is preserved instead of stretching each item.
    const unit = axis === 'w' ? frame.w : frame.h;
    if (unit <= 0) return;
    const s = Math.max(1, value) / unit;
    st().mutate((d) => ({
      ...d,
      items: scaleItemsInBounds(d.items, selection, frame, {
        x: frame.x,
        y: frame.y,
        w: frame.w * s,
        h: frame.h * s,
      }),
    }));
  };

  const beginOp = () => st().beginBatch();
  const endOp = () => {
    const state = useEditor.getState();
    if (state.batchSnapshot) state.endBatch();
  };
  const rotateSelection = (delta: number) => {
    if (!frame) return;
    st().beginBatch();
    st().mutate((d) => ({
      ...d,
      items: rotateItemsAround(d.items, selection, frame.center, delta),
    }), { history: false });
    st().endBatch();
  };
  const opacityValue = items[0]?.opacity ?? 1;

  const summary = [
    images.length ? `${images.length} 图片` : '',
    texts.length ? `${texts.length} 文字` : '',
    shapes.length ? `${shapes.length} 图形` : '',
    lines.length ? `${lines.length} 连线` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="props-content">
      <div className="props-title">
        <div>
          <h3>
            {single ? (single.type === 'image' ? '图片' : single.type === 'text' ? '文字' : single.type === 'line' ? '连线' : '图形') : `${items.length} 个对象`}
          </h3>
          <p className="muted">{summary || '已选择对象'}</p>
        </div>
        <div className="props-title-actions">
          <IconButton icon="duplicate" label="创建副本" onClick={() => st().duplicateSelection()} />
          <IconButton icon="trash" label="删除" onClick={() => st().deleteSelection()} />
        </div>
      </div>

      <div className="quick-actions">
        <IconButton icon="alignLeft" label="左对齐" onClick={() => st().alignSelection('left', alignBase)} />
        <IconButton icon="alignCenterH" label="水平居中" onClick={() => st().alignSelection('hcenter', alignBase)} />
        <IconButton icon="alignRight" label="右对齐" onClick={() => st().alignSelection('right', alignBase)} />
        <IconButton icon="alignTop" label="顶对齐" onClick={() => st().alignSelection('top', alignBase)} />
        <IconButton icon="alignCenterV" label="垂直居中" onClick={() => st().alignSelection('vcenter', alignBase)} />
        <IconButton icon="alignBottom" label="底对齐" onClick={() => st().alignSelection('bottom', alignBase)} />
        <IconButton
          icon="distributeH"
          label="水平等距分布"
          disabled={items.length < 3}
          onClick={() => st().distributeSelection('h')}
        />
        <IconButton
          icon="distributeV"
          label="垂直等距分布"
          disabled={items.length < 3}
          onClick={() => st().distributeSelection('v')}
        />
      </div>

      <Section title="位置与尺寸" icon="select" defaultOpen>
        {single && single.type === 'line' ? (
          <>
            <div className="grid-2">
              <Field label="X1">
                <NumberField value={single.x1} onChange={(v) => update([{ id: single.id, x1: v }])} />
              </Field>
              <Field label="Y1">
                <NumberField value={single.y1} onChange={(v) => update([{ id: single.id, y1: v }])} />
              </Field>
              <Field label="X2">
                <NumberField value={single.x2} onChange={(v) => update([{ id: single.id, x2: v }])} />
              </Field>
              <Field label="Y2">
                <NumberField value={single.y2} onChange={(v) => update([{ id: single.id, y2: v }])} />
              </Field>
            </div>
            <p className="hint">
              长度 {Math.round(Math.hypot(single.x2 - single.x1, single.y2 - single.y1))} px · 角度{' '}
              {Math.round((Math.atan2(single.y2 - single.y1, single.x2 - single.x1) * 180) / Math.PI)}°
            </p>
          </>
        ) : frame ? (
          <>
            <div className="grid-2">
              <Field label="X">
                <NumberField
                  value={Math.round(frame.x)}
                  onChange={(v) => (single ? update([{ id: single.id, x: v }]) : setFramePos('x', v))}
                />
              </Field>
              <Field label="Y">
                <NumberField
                  value={Math.round(frame.y)}
                  onChange={(v) => (single ? update([{ id: single.id, y: v }]) : setFramePos('y', v))}
                />
              </Field>
              <Field label="宽">
                <NumberField value={Math.round(frame.w)} min={1} onChange={(v) => setFrameSize('w', v)} />
              </Field>
              <Field label="高">
                <NumberField value={Math.round(frame.h)} min={1} onChange={(v) => setFrameSize('h', v)} />
              </Field>
            </div>
            {single ? (
              <div className="row-between">
                <span className="hint">锁定宽高比</span>
                <IconButton
                  icon="link"
                  label="锁定宽高比"
                  active={aspect}
                  onClick={() => setAspect(!aspect)}
                />
              </div>
            ) : (
              <p className="hint">多选 / 组合整体等比缩放，保持素材之间的比例与位置关系。</p>
            )}
            {single ? (
              <>
                <Field label="旋转">
                  <div className="inline-row">
                    <NumberField
                      value={single.rotation}
                      min={0}
                      max={359.9}
                      precision={1}
                      suffix="°"
                      onChange={(v) => update([{ id: single.id, rotation: normalizeAngle(v) }])}
                    />
                    {[0, 90, 180, 270].map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        className="mini-chip"
                        onClick={() => update([{ id: single.id, rotation: deg }])}
                      >
                        {deg}°
                      </button>
                    ))}
                  </div>
                </Field>
                <Field label="透明度">
                  <div className="slider-row">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(opacityValue * 100)}
                      onPointerDown={beginOp}
                      onPointerUp={endOp}
                      onChange={(e) =>
                        st().updateItems(
                          items.map((i) => ({ id: i.id, opacity: Number(e.target.value) / 100 })),
                          { history: false },
                        )
                      }
                    />
                    <span className="slider-value">{Math.round(opacityValue * 100)}%</span>
                  </div>
                </Field>
              </>
            ) : (
              <Field label="整体旋转">
                <div className="inline-row">
                  {[-90, 90, 180].map((deg) => (
                    <button key={deg} type="button" className="mini-chip" onClick={() => rotateSelection(deg)}>
                      {deg > 0 ? `+${deg}°` : `${deg}°`}
                    </button>
                  ))}
                </div>
                <p className="hint">也可拖动选区上方的旋转手柄，整组一起旋转。</p>
              </Field>
            )}
          </>
        ) : null}
        <div className="row-between">
          <Segmented
            value={alignBase}
            options={[
              { value: 'selection', label: '相对选区' },
              { value: 'page', label: '相对页面' },
            ]}
            onChange={setAlignBase}
          />
        </div>
      </Section>

      {texts.length ? (
        <Section title="文字" icon="text" defaultOpen>
          <Field label="内容">
            <TextField
              multiline
              rows={3}
              value={texts[0].text}
              onChange={(v) => update(texts.map((t) => ({ id: t.id, text: v })))}
            />
          </Field>
          <div className="grid-2">
            <Field label="字号">
              <NumberField
                value={texts[0].fontSize}
                min={4}
                max={400}
                precision={1}
                onChange={(v) => update(texts.map((t) => ({ id: t.id, fontSize: v })))}
              />
            </Field>
            <Field label="行高">
              <NumberField
                value={texts[0].lineHeight}
                min={0.8}
                max={3}
                step={0.05}
                precision={2}
                onChange={(v) => update(texts.map((t) => ({ id: t.id, lineHeight: v })))}
              />
            </Field>
          </div>
          <Field label="颜色">
            <ColorField value={texts[0].color} onChange={(v) => update(texts.map((t) => ({ id: t.id, color: v })))} />
          </Field>
          <Field label="对齐">
            <div className="inline-row">
              <Segmented
                value={texts[0].align}
                options={[
                  { value: 'left', icon: 'alignTextLeft', title: '左对齐' },
                  { value: 'center', icon: 'alignTextCenter', title: '居中' },
                  { value: 'right', icon: 'alignTextRight', title: '右对齐' },
                ]}
                onChange={(v) => update(texts.map((t) => ({ id: t.id, align: v })))}
              />
              <IconButton
                icon="bold"
                label="加粗"
                active={texts[0].bold}
                onClick={() => update(texts.map((t) => ({ id: t.id, bold: !texts[0].bold })))}
              />
              <IconButton
                icon="italic"
                label="斜体"
                active={texts[0].italic}
                onClick={() => update(texts.map((t) => ({ id: t.id, italic: !texts[0].italic })))}
              />
            </div>
          </Field>
        </Section>
      ) : null}

      {labelled.length && firstLabelItem ? (
        <Section title="标签" icon="text" defaultOpen={false}>
          <Field label="文字">
            <TextField
              value={firstLabelItem.label.text}
              placeholder="例如：主唱 / LEAD VOX"
              onChange={(v) => patchLabel({ text: v })}
            />
          </Field>
          <Field label="位置">
            <Segmented value={firstLabelItem.label.pos} options={LABEL_POS_OPTIONS} onChange={(v) => patchLabel({ pos: v })} />
          </Field>
          <div className="grid-2">
            <Field label="字号">
              <NumberField
                value={firstLabelItem.label.size}
                min={4}
                max={200}
                onChange={(v) => patchLabel({ size: v })}
              />
            </Field>
            <Field label="颜色">
              <ColorField value={firstLabelItem.label.color} onChange={(v) => patchLabel({ color: v })} />
            </Field>
          </div>
          <Field label="加粗">
            <Switch checked={firstLabelItem.label.bold} onChange={(v) => patchLabel({ bold: v })} label="标签加粗" />
          </Field>
          <p className="hint">双击对象可直接编辑标签；Enter 确认，Esc 取消。</p>
        </Section>
      ) : null}

      {shapes.length ? (
        <Section title="图形样式" icon="swatch" defaultOpen>
          <Field label="填充">
            <ColorField
              value={shapes[0].fill}
              onChange={(v) => update(shapes.map((s) => ({ id: s.id, fill: v })))}
            />
          </Field>
          <Field label="描边">
            <ColorField
              value={shapes[0].stroke}
              onChange={(v) => update(shapes.map((s) => ({ id: s.id, stroke: v })))}
            />
          </Field>
          <div className="grid-2">
            <Field label="线宽">
              <NumberField
                value={shapes[0].strokeWidth}
                min={0}
                max={40}
                precision={1}
                onChange={(v) => update(shapes.map((s) => ({ id: s.id, strokeWidth: v })))}
              />
            </Field>
            <Field label="圆角">
              <NumberField
                value={shapes[0].radius}
                min={0}
                max={400}
                onChange={(v) => update(shapes.map((s) => ({ id: s.id, radius: v })))}
              />
            </Field>
          </div>
          <Field label="虚线">
            <Switch
              checked={shapes[0].dash}
              onChange={(v) => update(shapes.map((s) => ({ id: s.id, dash: v })))}
              label="虚线描边"
            />
          </Field>
        </Section>
      ) : null}

      {lines.length ? (
        <Section title="连线样式" icon="line" defaultOpen>
          <Field label="颜色">
            <ColorField
              value={lines[0].stroke}
              onChange={(v) => update(lines.map((l) => ({ id: l.id, stroke: v })))}
            />
          </Field>
          <div className="grid-2">
            <Field label="线宽">
              <NumberField
                value={lines[0].strokeWidth}
                min={0.5}
                max={40}
                precision={1}
                onChange={(v) => update(lines.map((l) => ({ id: l.id, strokeWidth: v })))}
              />
            </Field>
            <Field label="虚线">
              <Switch
                checked={lines[0].dash}
                onChange={(v) => update(lines.map((l) => ({ id: l.id, dash: v })))}
                label="虚线"
              />
            </Field>
          </div>
          <div className="row-between">
            <span className="hint">箭头</span>
            <div className="inline-row">
              <button
                type="button"
                className={`mini-chip${lines[0].arrowStart ? ' active' : ''}`}
                onClick={() => update(lines.map((l) => ({ id: l.id, arrowStart: !lines[0].arrowStart })))}
              >
                ← 起点
              </button>
              <button
                type="button"
                className={`mini-chip${lines[0].arrowEnd ? ' active' : ''}`}
                onClick={() => update(lines.map((l) => ({ id: l.id, arrowEnd: !lines[0].arrowEnd })))}
              >
                终点 →
              </button>
            </div>
          </div>
        </Section>
      ) : null}

      {images.length ? (
        <Section title="图片" icon="image" defaultOpen>
          <Field label="翻转">
            <div className="inline-row">
              <IconButton
                icon="flipH"
                label="水平翻转"
                active={images.every((i) => i.flipH)}
                onClick={() => {
                  const v = !images.every((i) => i.flipH);
                  update(images.map((i) => ({ id: i.id, flipH: v })));
                }}
              />
              <IconButton
                icon="flipV"
                label="垂直翻转"
                active={images.every((i) => i.flipV)}
                onClick={() => {
                  const v = !images.every((i) => i.flipV);
                  update(images.map((i) => ({ id: i.id, flipV: v })));
                }}
              />
              <IconButton
                icon="rotate"
                label="重置旋转"
                onClick={() => update(images.map((i) => ({ id: i.id, rotation: 0 })))}
              />
            </div>
          </Field>
          <div className="asset-meta">
            <Icon name="image" size={14} />
            <span className="asset-title">{images[0].title}</span>
            <code>{images[0].asset}</code>
          </div>
          <Button
            size="sm"
            full
            icon="search"
            onClick={() => {
              st().setAssetQuery(images[0].title);
              st().setLeftTab('assets');
            }}
          >
            在素材库中查找相似素材
          </Button>
        </Section>
      ) : null}

      <Section title="排列与图层" icon="layers" defaultOpen={false}>
        <div className="action-grid">
          <Button size="sm" icon="bringFront" onClick={() => st().orderSelection('front')}>
            顶层
          </Button>
          <Button size="sm" icon="bringForward" onClick={() => st().orderSelection('forward')}>
            上移
          </Button>
          <Button size="sm" icon="sendBackward" onClick={() => st().orderSelection('backward')}>
            下移
          </Button>
          <Button size="sm" icon="sendBack" onClick={() => st().orderSelection('back')}>
            底层
          </Button>
        </div>
        <div className="action-grid">
          <Button size="sm" icon="group" disabled={items.length < 2} onClick={() => st().groupSelection()}>
            组合
          </Button>
          <Button size="sm" icon="ungroup" disabled={!anyGroup} onClick={() => st().ungroupSelection()}>
            取消组合
          </Button>
        </div>
        <div className="row-between">
          <span className="hint">锁定</span>
          <Switch checked={allLocked} onChange={(v) => st().lockItems(selection, v)} label="锁定" />
        </div>
        <div className="row-between">
          <span className="hint">可见</span>
          <Switch checked={allVisible} onChange={(v) => st().setVisibleItems(selection, v)} label="可见" />
        </div>
      </Section>

      <div className="props-footer">
        <Button variant="danger" full icon="trash" onClick={() => st().deleteSelection()}>
          删除对象
        </Button>
        <Button variant="ghost" size="sm" full onClick={onPage}>
          返回页面设置
        </Button>
        <p className="hint center">{doc.name}</p>
      </div>
    </div>
  );
}
