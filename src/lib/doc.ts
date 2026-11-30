import type {
  ImageItem,
  Item,
  ItemLabel,
  LabelPos,
  LineItem,
  ShapeItem,
  StageDocument,
  TextItem,
} from '../types';
import { getAsset, getPreset } from './catalog';
import { clamp, normalizeAngle, round, uid } from './geometry';
import { textBlockHeight, wrapText } from './text';

export const DEFAULT_PAGE = { width: 1056, height: 816, background: '#ffffff' };

export const PAGE_PRESETS = [
  { id: 'letter-landscape', name: 'Letter 横向', width: 1056, height: 816 },
  { id: 'a4-landscape', name: 'A4 横向', width: 1123, height: 794 },
  { id: 'a3-landscape', name: 'A3 横向', width: 1587, height: 1123 },
  { id: 'stage-16-9', name: '16:9 宽屏', width: 1440, height: 810 },
  { id: 'square', name: '正方形', width: 1000, height: 1000 },
  { id: 'tabloid-landscape', name: 'Tabloid 横向', width: 1632, height: 1056 },
];

export function defaultLabel(pos: LabelPos = 'bottom'): ItemLabel {
  return { text: '', pos, size: 12, color: '#0f172a', bold: false };
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function createDocument(partial: Partial<StageDocument> = {}): StageDocument {
  return {
    version: 1,
    app: 'stageplotpirate',
    name: partial.name || '未命名舞台',
    page: { ...DEFAULT_PAGE, ...(partial.page || {}) },
    grid: { visible: true, size: 10, snap: true, ...(partial.grid || {}) },
    items: partial.items || [],
    createdAt: partial.createdAt || nowIso(),
    updatedAt: partial.updatedAt || nowIso(),
  };
}

function num(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function str(v: unknown, fallback: string): string {
  return typeof v === 'string' ? v : fallback;
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function normalizeLabel(raw: unknown, pos: LabelPos = 'bottom'): ItemLabel {
  const base = defaultLabel(pos);
  if (typeof raw === 'string') return { ...base, text: raw };
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const allowed: LabelPos[] = ['bottom', 'top', 'center', 'none'];
  const p = allowed.includes(r.pos as LabelPos) ? (r.pos as LabelPos) : pos;
  return {
    text: str(r.text, ''),
    pos: p,
    size: clamp(num(r.size, 12), 4, 200),
    color: str(r.color, '#0f172a'),
    bold: bool(r.bold, false),
  };
}

export function normalizeTextItem(item: TextItem): TextItem {
  const fontSize = clamp(num(item.fontSize, 16), 4, 400);
  const w = clamp(num(item.w, 240), 12, 8000);
  const lineHeight = clamp(num(item.lineHeight, 1.3), 1, 3);
  const lines = wrapText(item.text || '', Math.max(8, w - 4), fontSize, item.bold, item.italic);
  const h = round(textBlockHeight(lines, fontSize, lineHeight));
  return { ...item, w: round(w), h, fontSize: round(fontSize, 1), lineHeight: round(lineHeight, 2) };
}

export function normalizeItem(raw: unknown): Item | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, any>;
  let type = r.type;
  if (!type) {
    if (typeof r.text === 'string' && !r.asset && !r.shape) type = 'text';
    else if (r.asset || r.assetKey) type = 'image';
    else if (r.shape) type = r.shape;
  }
  if (type === 'image' || r.asset) {
    const assetKey = str(r.asset, str(r.assetKey, ''));
    const asset = getAsset(assetKey);
    const w = clamp(num(r.w, asset?.w ?? 80), 1, 8000);
    const h = clamp(num(r.h, asset?.h ?? 80), 1, 8000);
    const item: ImageItem = {
      id: str(r.id, uid('img')),
      type: 'image',
      asset: assetKey,
      title: str(r.title, asset?.title || assetKey || 'Image'),
      src: typeof r.src === 'string' ? r.src : undefined,
      x: round(num(r.x, 0)),
      y: round(num(r.y, 0)),
      w: round(w),
      h: round(h),
      rotation: normalizeAngle(num(r.rotation, 0)),
      opacity: clamp(num(r.opacity, 1), 0, 1),
      locked: bool(r.locked, false),
      visible: bool(r.visible, true),
      groupId: typeof r.groupId === 'string' && r.groupId ? r.groupId : null,
      label: normalizeLabel(r.label, 'bottom'),
      flipH: bool(r.flipH, false),
      flipV: bool(r.flipV, false),
    };
    return item;
  }
  if (type === 'rect' || type === 'ellipse') {
    const w = clamp(num(r.w, 160), 1, 8000);
    const h = clamp(num(r.h, 100), 1, 8000);
    const item: ShapeItem = {
      id: str(r.id, uid('shp')),
      type,
      x: round(num(r.x, 0)),
      y: round(num(r.y, 0)),
      w: round(w),
      h: round(h),
      rotation: normalizeAngle(num(r.rotation, 0)),
      opacity: clamp(num(r.opacity, 1), 0, 1),
      locked: bool(r.locked, false),
      visible: bool(r.visible, true),
      groupId: typeof r.groupId === 'string' && r.groupId ? r.groupId : null,
      label: normalizeLabel(r.label, 'center'),
      fill: str(r.fill, '#ffffff'),
      stroke: str(r.stroke, '#334155'),
      strokeWidth: clamp(num(r.strokeWidth, 2), 0, 40),
      dash: bool(r.dash, false),
      radius: clamp(num(r.radius, 0), 0, 1000),
    };
    return item;
  }
  if (type === 'text') {
    const w = clamp(num(r.w, 240), 12, 8000);
    const text: string = str(r.text, '文字');
    const fontSize = clamp(num(r.fontSize, 16), 4, 400);
    const align = ['left', 'center', 'right'].includes(r.align) ? r.align : 'left';
    const item: TextItem = {
      id: str(r.id, uid('txt')),
      type: 'text',
      x: round(num(r.x, 0)),
      y: round(num(r.y, 0)),
      w: round(w),
      h: 20,
      rotation: normalizeAngle(num(r.rotation, 0)),
      opacity: clamp(num(r.opacity, 1), 0, 1),
      locked: bool(r.locked, false),
      visible: bool(r.visible, true),
      groupId: typeof r.groupId === 'string' && r.groupId ? r.groupId : null,
      label: normalizeLabel(r.label, 'none'),
      text,
      fontSize: round(fontSize, 1),
      color: str(r.color, '#0f172a'),
      align,
      bold: bool(r.bold, false),
      italic: bool(r.italic, false),
      lineHeight: clamp(num(r.lineHeight, 1.3), 1, 3),
    };
    return normalizeTextItem(item);
  }
  if (type === 'line') {
    const x1 = num(r.x1, 0);
    const y1 = num(r.y1, 0);
    const x2 = num(r.x2, x1 + 120);
    const y2 = num(r.y2, y1);
    const item: LineItem = {
      id: str(r.id, uid('lin')),
      type: 'line',
      x1: round(x1),
      y1: round(y1),
      x2: round(x2),
      y2: round(y2),
      stroke: str(r.stroke, '#0f172a'),
      strokeWidth: clamp(num(r.strokeWidth, 2), 0.5, 40),
      dash: bool(r.dash, false),
      arrowStart: bool(r.arrowStart, false),
      arrowEnd: bool(r.arrowEnd, r.shape === 'arrow'),
      opacity: clamp(num(r.opacity, 1), 0, 1),
      locked: bool(r.locked, false),
      visible: bool(r.visible, true),
      groupId: typeof r.groupId === 'string' && r.groupId ? r.groupId : null,
      label: normalizeLabel(r.label, 'bottom'),
    };
    return item;
  }
  return null;
}

export function normalizeDocument(raw: unknown): StageDocument {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const doc = createDocument({
    name: str(r.name, '未命名舞台'),
    createdAt: str(r.createdAt, nowIso()),
    updatedAt: str(r.updatedAt, nowIso()),
  });
  const page = (r.page && typeof r.page === 'object' ? r.page : {}) as Record<string, unknown>;
  doc.page = {
    width: round(clamp(num(page.width, doc.page.width), 100, 8000)),
    height: round(clamp(num(page.height, doc.page.height), 100, 8000)),
    background: str(page.background, '#ffffff'),
  };
  const grid = (r.grid && typeof r.grid === 'object' ? r.grid : {}) as Record<string, unknown>;
  doc.grid = {
    visible: bool(grid.visible, true),
    size: clamp(num(grid.size, 10), 1, 500),
    snap: bool(grid.snap, true),
  };
  const itemsRaw = Array.isArray(r.items) ? r.items : [];
  const items: Item[] = [];
  const seen = new Set<string>();
  for (const rawItem of itemsRaw.slice(0, 5000)) {
    const item = normalizeItem(rawItem);
    if (!item) continue;
    let id = item.id;
    while (seen.has(id)) id = uid('itm');
    seen.add(id);
    items.push({ ...item, id });
  }
  doc.items = items;
  return doc;
}

export interface CreateImageOptions {
  x: number;
  y: number;
  w?: number;
  h?: number;
  scale?: number;
  rotation?: number;
  opacity?: number;
  label?: string | ItemLabel;
  groupId?: string | null;
  flipH?: boolean;
  flipV?: boolean;
  locked?: boolean;
  visible?: boolean;
}

export function createImageItem(assetKey: string, opts: CreateImageOptions): ImageItem {
  const asset = getAsset(assetKey);
  const baseW = asset?.w || 80;
  const baseH = asset?.h || 80;
  const scale = opts.scale ?? 1;
  const w = clamp(opts.w ?? baseW * scale, 1, 8000);
  const h = clamp(opts.h ?? (opts.w ? (opts.w / baseW) * baseH : baseH * scale), 1, 8000);
  const label = typeof opts.label === 'string' ? { ...defaultLabel('bottom'), text: opts.label } : opts.label || defaultLabel('bottom');
  return {
    id: uid('img'),
    type: 'image',
    asset: assetKey,
    title: asset?.title || assetKey,
    x: round(opts.x),
    y: round(opts.y),
    w: round(w),
    h: round(h),
    rotation: normalizeAngle(opts.rotation || 0),
    opacity: clamp(opts.opacity ?? 1, 0, 1),
    locked: opts.locked ?? false,
    visible: opts.visible ?? true,
    groupId: opts.groupId ?? null,
    label,
    flipH: opts.flipH ?? false,
    flipV: opts.flipV ?? false,
  };
}

export interface CreateTextOptions {
  width?: number;
  fontSize?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
  bold?: boolean;
  italic?: boolean;
  lineHeight?: number;
  rotation?: number;
  opacity?: number;
  groupId?: string | null;
  anchorCenter?: boolean;
}

export function createTextItem(text: string, x: number, y: number, opts: CreateTextOptions = {}): TextItem {
  const width = clamp(opts.width ?? 240, 12, 8000);
  const item: TextItem = {
    id: uid('txt'),
    type: 'text',
    x: round(x),
    y: round(y),
    w: width,
    h: 20,
    rotation: normalizeAngle(opts.rotation || 0),
    opacity: clamp(opts.opacity ?? 1, 0, 1),
    locked: false,
    visible: true,
    groupId: opts.groupId ?? null,
    label: defaultLabel('none'),
    text,
    fontSize: opts.fontSize ?? 16,
    color: opts.color || '#0f172a',
    align: opts.align || 'left',
    bold: opts.bold ?? false,
    italic: opts.italic ?? false,
    lineHeight: opts.lineHeight ?? 1.3,
  };
  return normalizeTextItem(item);
}

export function createShapeItem(
  shape: 'rect' | 'ellipse',
  x: number,
  y: number,
  w: number,
  h: number,
  opts: Partial<Pick<ShapeItem, 'fill' | 'stroke' | 'strokeWidth' | 'dash' | 'radius' | 'label' | 'opacity' | 'groupId' | 'rotation'>> = {},
): ShapeItem {
  return {
    id: uid('shp'),
    type: shape,
    x: round(x),
    y: round(y),
    w: round(Math.max(1, w)),
    h: round(Math.max(1, h)),
    rotation: normalizeAngle(opts.rotation || 0),
    opacity: clamp(opts.opacity ?? 1, 0, 1),
    locked: false,
    visible: true,
    groupId: opts.groupId ?? null,
    label: opts.label || defaultLabel('center'),
    fill: opts.fill ?? '#ffffff',
    stroke: opts.stroke ?? '#334155',
    strokeWidth: opts.strokeWidth ?? 2,
    dash: opts.dash ?? false,
    radius: opts.radius ?? 0,
  };
}

export function createLineItem(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  opts: Partial<Pick<LineItem, 'stroke' | 'strokeWidth' | 'dash' | 'arrowStart' | 'arrowEnd' | 'label' | 'opacity' | 'groupId'>> = {},
): LineItem {
  return {
    id: uid('lin'),
    type: 'line',
    x1: round(x1),
    y1: round(y1),
    x2: round(x2),
    y2: round(y2),
    stroke: opts.stroke ?? '#0f172a',
    strokeWidth: opts.strokeWidth ?? 2,
    dash: opts.dash ?? false,
    arrowStart: opts.arrowStart ?? false,
    arrowEnd: opts.arrowEnd ?? true,
    opacity: clamp(opts.opacity ?? 1, 0, 1),
    locked: false,
    visible: true,
    groupId: opts.groupId ?? null,
    label: opts.label || defaultLabel('bottom'),
  };
}

export function buildPresetItems(presetId: string, x: number, y: number, scale = 1, groupId?: string | null): Item[] | null {
  const preset = getPreset(presetId);
  if (!preset) return null;
  const group = groupId === undefined ? uid('grp') : groupId;
  return preset.items.map((pi) =>
    createImageItem(pi.asset, {
      x: x + pi.x * scale,
      y: y + pi.y * scale,
      w: pi.w * scale,
      h: pi.h * scale,
      groupId: group,
    }),
  );
}

export function buildPresetItemsByName(name: string, x: number, y: number, scale = 1): Item[] | null {
  const preset = getPreset(name) || getPreset(name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
  if (!preset) return null;
  return buildPresetItems(preset.id, x, y, scale);
}

export function touchDocument(doc: StageDocument): StageDocument {
  return { ...doc, updatedAt: nowIso() };
}

export function createSampleDocument(): StageDocument {
  const items: Item[] = [];
  const text = (content: string, x: number, y: number, width: number, size: number, color = '#334155', bold = false, align: 'left' | 'center' | 'right' = 'left') => {
    items.push(createTextItem(content, x, y, { width, fontSize: size, color, bold, align }));
  };
  const image = (asset: string, x: number, y: number, scale = 1) => {
    items.push(createImageItem(asset, { x, y, scale }));
  };
  const preset = (id: string, x: number, y: number, scale = 1) => {
    const built = buildPresetItems(id, x, y, scale);
    if (built) items.push(...built);
  };

  // Stage boundary, drawn first (behind everything).
  const stage = createShapeItem('rect', 48, 112, 960, 612, {
    fill: '#f8fafc',
    stroke: '#94a3b8',
    strokeWidth: 2,
    dash: true,
    radius: 10,
    opacity: 1,
  });
  stage.id = 'sample_stage';
  items.push(stage);

  image('arrow/a_up.png', 507, 760, 1.2);
  text('观众 / AUDIENCE', 428, 790, 200, 11, '#64748b', true, 'center');
  text('STAGE', 68, 126, 120, 11, '#94a3b8', true);
  text('NIGHT SHOW — STAGE PLOT', 64, 34, 620, 24, '#0f172a', true);
  text('2026.11.30 · MAIN STAGE · 乐队站位 · 素材 StagePlotPirate', 66, 72, 720, 11, '#64748b');

  // Drum riser + drum kit.
  const riser = createShapeItem('rect', 318, 138, 426, 372, {
    fill: '#eef2f7',
    stroke: '#cbd5e1',
    strokeWidth: 1.5,
    radius: 8,
  });
  riser.id = 'sample_riser';
  items.push(riser);
  preset('drum-kit-setup', 340, 162, 1);
  text('鼓组 / DRUMS', 421, 502, 200, 13, '#334155', true, 'center');

  // Instrument positions.
  preset('keyboard-setup', 800, 148, 1.05);
  text('键盘 / KEYS', 785, 330, 170, 13, '#334155', true, 'center');

  preset('bass-setup', 108, 144, 1.02);
  text('贝斯 / BASS', 128, 458, 140, 13, '#334155', true, 'center');

  preset('electric-guitar-setup', 772, 424, 1);
  text('吉他 / GTR', 758, 690, 170, 13, '#334155', true, 'center');

  // Lead vocal.
  image('singer/singer.png', 496, 448, 1.2);
  image('mic_stand/Center_Vocal.png', 506, 516, 1.22);
  image('monitor/IEMwired.png', 562, 540, 0.9);
  text('主唱 / LEAD VOX', 436, 656, 190, 13, '#334155', true, 'center');

  // Backing vocals.
  image('artist/GirlR.png', 258, 420, 1.05);
  image('mic_stand/Center_Vocal.png', 270, 486, 1.1);
  text('和声 1 / BGV', 214, 604, 150, 12, '#475569', true, 'center');

  image('artist/Man1R.png', 668, 448, 1.15);
  image('mic_stand/Center_Vocal.png', 676, 508, 1.1);
  text('和声 2 / BGV', 622, 622, 150, 12, '#475569', true, 'center');

  // Wedges and utility.
  image('monitor/Wedge.png', 502, 468, 1.1);
  image('monitor/Wedge.png', 606, 652, 1.05);
  image('monitor/Wedge.png', 116, 468, 1);
  image('monitor/Wedge.png', 844, 640, 1);
  image('device/DI.png', 218, 520, 0.9);
  image('device/DI.png', 704, 536, 0.9);
  image('power/electric.png', 72, 160, 0.9);

  text('技术联系 / TECH: hello@stageplot.studio', 66, 778, 420, 10, '#94a3b8');

  return createDocument({
    name: 'Night Show · 示例舞台',
    items,
  });
}
