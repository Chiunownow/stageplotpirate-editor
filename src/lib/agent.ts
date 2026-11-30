import { useEditor } from '../store';
import type {
  AlignMode,
  Item,
  ItemLabel,
  LabelPos,
  OrderMode,
  StageDocument,
} from '../types';
import {
  ASSETS,
  CATEGORIES,
  PRESETS,
  assetHref,
  getAsset,
  getPreset,
  listCustomAssets,
  searchAssets,
} from './catalog';
import {
  createImageItem,
  createLineItem,
  createShapeItem,
  createTextItem,
  defaultLabel,
  normalizeItem,
} from './doc';
import {
  downloadBlob,
  downloadDataUrl,
  downloadDocumentJson,
  renderPdf,
  renderPng,
  sanitizeFilename,
  toSvgString,
} from './export';
import { moveItemBy, uid } from './geometry';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type AgentOp = Record<string, unknown>;

export interface AgentApplyOptions {
  atomic?: boolean;
}

export interface AgentState {
  doc: StageDocument;
  selection: string[];
  view: { x: number; y: number; zoom: number };
  tool: string;
  canUndo: boolean;
  canRedo: boolean;
  committedRev: number;
}

export interface AgentExportPngOptions {
  area?: 'page' | 'content' | 'selection';
  scale?: number;
  background?: 'page' | 'transparent' | string;
  padding?: number;
  filename?: string;
  download?: boolean;
  returnDataUrl?: boolean;
}

export interface AgentExportPdfOptions {
  area?: 'page' | 'content' | 'selection';
  pageSize?: 'fit' | 'a4' | 'a3' | 'letter';
  orientation?: 'auto' | 'portrait' | 'landscape';
  dpi?: number;
  margin?: number;
  background?: 'page' | string;
  filename?: string;
  download?: boolean;
  returnBase64?: boolean;
}

export interface AgentSvgOptions {
  area?: 'page' | 'content' | 'selection';
  background?: 'page' | 'transparent';
  download?: boolean;
}

export interface StagePlotApi {
  readonly version: string;
  readonly api: string;
  readonly ready: true;

  getDocument: () => StageDocument;
  setDocument: (doc: unknown, opts?: { fit?: boolean }) => StageDocument;
  newDocument: (opts?: { width?: number; height?: number; background?: string; name?: string }) => StageDocument;
  loadSample: () => StageDocument;
  getState: () => AgentState;
  getSelection: () => Item[];
  setSelection: (ids: string[], opts?: { expandGroups?: boolean }) => string[];

  listCategories: () => Array<{ id: string; name: string; nameZh: string; count: number }>;
  listAssets: (query?: string, category?: string | null, limit?: number) => Array<Record<string, unknown>>;
  getAsset: (key: string) => Record<string, unknown> | null;
  listPresets: () => Array<Record<string, unknown>>;

  apply: (ops: AgentOp[], opts?: AgentApplyOptions) => { ok: true; results: Array<Record<string, unknown>>; selection: string[] };
  addAsset: (asset: string, opts?: Record<string, unknown>) => string | null;
  addPreset: (preset: string, opts?: Record<string, unknown>) => string[] | null;
  addText: (text: string, opts?: Record<string, unknown>) => string;
  addShape: (shape: 'rect' | 'ellipse', opts?: Record<string, unknown>) => string;
  addLine: (opts?: Record<string, unknown>) => string;
  addItems: (items: unknown[], opts?: Record<string, unknown>) => string[];
  updateItems: (changes: Array<{ id: string } & Record<string, unknown>>) => void;
  removeItems: (ids?: string[], opts?: { force?: boolean }) => number;
  duplicate: (ids?: string[], opts?: { dx?: number; dy?: number }) => string[];
  move: (ids?: string[], dx?: number, dy?: number) => number;
  select: (ids: string[]) => string[];
  selectAll: () => string[];
  clearSelection: () => void;
  align: (mode: AlignMode, relativeTo?: 'selection' | 'page') => void;
  distribute: (axis: 'h' | 'v') => void;
  group: (ids?: string[]) => string | null;
  ungroup: (ids?: string[]) => void;
  order: (mode: OrderMode, ids?: string[]) => string[];
  lock: (ids: string[] | undefined, locked?: boolean) => void;
  setVisible: (ids: string[] | undefined, visible?: boolean) => void;
  setPage: (patch: { width?: number; height?: number; background?: string }) => void;
  setGrid: (patch: { visible?: boolean; snap?: boolean; size?: number }) => void;
  setName: (name: string) => void;
  fit: () => { zoom: number };
  zoom: (zoom: number) => { zoom: number };
  undo: () => boolean;
  redo: () => boolean;

  exportPNG: (opts?: AgentExportPngOptions) => Promise<Record<string, unknown>>;
  exportPDF: (opts?: AgentExportPdfOptions) => Promise<Record<string, unknown>>;
  toSVG: (opts?: AgentSvgOptions) => Promise<{ svg: string; width: number; height: number; warnings: string[] }>;
  saveJSON: () => string;
  loadJSON: (doc: unknown, opts?: { fit?: boolean }) => StageDocument;

  on: (event: 'change' | 'selection' | string, cb: (payload: unknown) => void) => () => void;
  off: (event: string, cb: (payload: unknown) => void) => void;
  describe: () => string;
  schema: () => Record<string, unknown>;
  toolDefinitions: () => Array<Record<string, unknown>>;
  prompt: () => string;
}

declare global {
  interface Window {
    StagePlot?: StagePlotApi;
  }
}

const API_VERSION = '1.0.0';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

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

function opName(raw: AgentOp): string {
  return String(raw.op ?? raw.action ?? '').trim();
}

function stringIds(v: unknown): string[] | null {
  if (typeof v === 'string') return v ? [v] : [];
  if (Array.isArray(v)) return v.map((x) => String(x)).filter(Boolean);
  return null;
}

function selectionOr(raw: AgentOp, st: ReturnType<typeof useEditor.getState>): string[] {
  const explicit = stringIds(raw.ids);
  if (explicit) return explicit;
  return [...st.selection];
}

function labelFrom(raw: AgentOp, defaultPos: LabelPos = 'bottom'): ItemLabel | undefined {
  const value = raw.label;
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') {
    if (!value.trim()) return undefined;
    return {
      ...defaultLabel(defaultPos),
      text: value,
      size: num(raw.labelSize, 12),
      color: str(raw.labelColor, '#0f172a'),
      bold: bool(raw.labelBold, false),
    };
  }
  if (typeof value === 'object') {
    return { ...defaultLabel(defaultPos), ...(value as Partial<ItemLabel>), text: str((value as ItemLabel).text, '') };
  }
  return undefined;
}

const ALIGN_MODES: AlignMode[] = ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom'];
const ORDER_MODES: OrderMode[] = ['front', 'back', 'forward', 'backward'];

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/* ------------------------------------------------------------------ */
/* Operation executor                                                  */
/* ------------------------------------------------------------------ */

function execOp(raw: AgentOp): Record<string, unknown> {
  const name = opName(raw);
  if (!name) throw new Error('缺少 op 字段（如 {"op":"addAsset", ...}）');
  const st = useEditor.getState();

  switch (name) {
    case 'addAsset': {
      const key = str(raw.asset ?? raw.key, '');
      const asset = getAsset(key);
      if (!asset) throw new Error(`未知素材键「${key}」，可用 listAssets(query) 搜索`);
      const scale = num(raw.scale, 1);
      const w = num(raw.w, asset.w * scale);
      const h = num(raw.h, asset.h * scale);
      const item = createImageItem(key, {
        x: num(raw.x, 0),
        y: num(raw.y, 0),
        w,
        h,
        rotation: num(raw.rotation, 0),
        opacity: num(raw.opacity, 1),
        label: labelFrom(raw, 'bottom'),
        flipH: bool(raw.flipH, false),
        flipV: bool(raw.flipV, false),
      });
      st.addItems([item], { select: bool(raw.select, true) });
      return { ids: [item.id], asset: key, w: item.w, h: item.h };
    }

    case 'addPreset': {
      const presetId = str(raw.preset ?? raw.id, '');
      const exists = !!getPreset(presetId) || st.customPresets.some((p) => p.id === presetId);
      if (!exists) throw new Error(`未知预设「${presetId}」，可用 listPresets() 查询`);
      const page = st.doc.page;
      const ids = st.addPresetAt(
        presetId,
        { x: num(raw.x, page.width / 2), y: num(raw.y, page.height / 2) },
        { scale: num(raw.scale, 1), centered: bool(raw.centered, true), grouped: bool(raw.grouped, true) },
      );
      if (!ids) throw new Error(`预设「${presetId}」创建失败`);
      return { ids };
    }

    case 'addText': {
      const text = str(raw.text, '');
      if (!text) throw new Error('addText 需要 text 字段');
      const width = num(raw.w ?? raw.width, 240);
      const item = createTextItem(text, num(raw.x, 0), num(raw.y, 0), {
        width,
        fontSize: num(raw.fontSize, 16),
        color: str(raw.color, '#0f172a'),
        align: (raw.align === 'center' || raw.align === 'right' ? raw.align : 'left') as 'left' | 'center' | 'right',
        bold: bool(raw.bold, false),
        italic: bool(raw.italic, false),
        lineHeight: num(raw.lineHeight, 1.3),
        rotation: num(raw.rotation, 0),
        opacity: num(raw.opacity, 1),
      });
      st.addItems([item], { select: bool(raw.select, true) });
      return { ids: [item.id], w: item.w, h: item.h };
    }

    case 'addShape': {
      const shape = raw.shape === 'ellipse' || raw.kind === 'ellipse' ? 'ellipse' : 'rect';
      const item = createShapeItem(shape, num(raw.x, 0), num(raw.y, 0), num(raw.w, 180), num(raw.h, 120), {
        fill: str(raw.fill, '#ffffff'),
        stroke: str(raw.stroke, '#334155'),
        strokeWidth: num(raw.strokeWidth, 2),
        dash: bool(raw.dash, false),
        radius: num(raw.radius, 0),
        opacity: num(raw.opacity, 1),
        rotation: num(raw.rotation, 0),
        label: labelFrom(raw, 'center'),
      });
      st.addItems([item], { select: bool(raw.select, true) });
      return { ids: [item.id] };
    }

    case 'addLine': {
      const item = createLineItem(num(raw.x1, 0), num(raw.y1, 0), num(raw.x2, 200), num(raw.y2, 0), {
        stroke: str(raw.stroke, '#0f172a'),
        strokeWidth: num(raw.strokeWidth, 2),
        dash: bool(raw.dash, false),
        arrowStart: bool(raw.arrowStart, false),
        arrowEnd: bool(raw.arrowEnd, bool(raw.arrow, false)),
        opacity: num(raw.opacity, 1),
        label: labelFrom(raw, 'bottom'),
      });
      st.addItems([item], { select: bool(raw.select, true) });
      return { ids: [item.id] };
    }

    case 'addItems': {
      if (!Array.isArray(raw.items)) throw new Error('addItems 需要 items 数组');
      const groupId = bool(raw.group, false) ? uid('grp') : null;
      const items: Item[] = [];
      raw.items.forEach((entry, i) => {
        const normalized = normalizeItem(entry);
        if (!normalized) throw new Error(`items[${i}] 不是有效的对象`);
        if (groupId) normalized.groupId = groupId;
        items.push(normalized);
      });
      if (!items.length) throw new Error('items 为空');
      st.addItems(items, { select: bool(raw.select, true), atBottom: bool(raw.atBottom, false) });
      return { ids: items.map((i) => i.id) };
    }

    case 'update':
    case 'updateItems': {
      let changes: Array<{ id: string } & Record<string, unknown>> = [];
      if (Array.isArray(raw.items ?? raw.changes)) {
        changes = (raw.items ?? raw.changes) as Array<{ id: string } & Record<string, unknown>>;
      } else if (typeof raw.id === 'string') {
        const patch = raw.patch && typeof raw.patch === 'object' ? (raw.patch as Record<string, unknown>) : {};
        changes = [{ id: raw.id, ...patch }];
      } else {
        throw new Error('update 需要 items 数组或 id + patch');
      }
      for (const change of changes) {
        if (!change || typeof change.id !== 'string') throw new Error('update.items 的每一项都必须包含 id');
      }
      st.updateItems(changes);
      return { updated: changes.length };
    }

    case 'remove':
    case 'removeItems': {
      const ids = selectionOr(raw, st);
      if (!ids.length) throw new Error('没有可删除的对象（selection 为空且未提供 ids）');
      const before = st.doc.items.length;
      st.removeItems(ids, { force: bool(raw.force, false) });
      const after = useEditor.getState().doc.items;
      return { removed: before - after.length, ids };
    }

    case 'duplicate': {
      const ids = selectionOr(raw, st);
      if (!ids.length) throw new Error('没有可复制的对象');
      const clones = st.duplicateItems(ids, {
        dx: num(raw.dx, 16),
        dy: num(raw.dy, 16),
        select: bool(raw.select, true),
      });
      return { ids: clones };
    }

    case 'move': {
      const ids = new Set(selectionOr(raw, st));
      const dx = num(raw.dx, 0);
      const dy = num(raw.dy, 0);
      if (!ids.size) throw new Error('没有可移动的对象');
      if (!dx && !dy) return { moved: 0 };
      const movable = st.doc.items.filter((i) => ids.has(i.id) && !i.locked);
      if (!movable.length) return { moved: 0, skippedLocked: true };
      st.mutate((doc) => ({
        ...doc,
        items: doc.items.map((i) => (ids.has(i.id) && !i.locked ? moveItemBy(i, dx, dy) : i)),
      }));
      return { moved: movable.length };
    }

    case 'select': {
      if (raw.all === true) {
        st.selectAll();
      } else {
        const ids = stringIds(raw.ids) ?? [];
        st.setSelection(ids, { expandGroups: bool(raw.expandGroups, true) });
      }
      return { selection: useEditor.getState().selection };
    }

    case 'deselect':
    case 'clearSelection':
      st.clearSelection();
      return { selection: [] };

    case 'align': {
      const mode = str(raw.mode, 'left') as AlignMode;
      if (!ALIGN_MODES.includes(mode)) throw new Error(`align.mode 必须是 ${ALIGN_MODES.join('/')}`);
      st.alignSelection(mode, raw.relativeTo === 'page' ? 'page' : 'selection');
      return { mode };
    }

    case 'distribute': {
      const axis = raw.axis === 'v' || raw.axis === 'vertical' ? 'v' : 'h';
      st.distributeSelection(axis);
      return { axis };
    }

    case 'group': {
      const ids = selectionOr(raw, st);
      if (ids.length < 2) throw new Error('组合至少需要 2 个对象');
      const groupId = st.groupItems(ids);
      return { groupId };
    }

    case 'ungroup': {
      st.ungroupItems(selectionOr(raw, st));
      return { ok: true };
    }

    case 'order': {
      const mode = str(raw.mode, 'front') as OrderMode;
      if (!ORDER_MODES.includes(mode)) throw new Error(`order.mode 必须是 ${ORDER_MODES.join('/')}`);
      const ids = stringIds(raw.ids);
      if (ids && ids.length) st.setSelection(ids);
      st.orderSelection(mode);
      return { mode, selection: useEditor.getState().selection };
    }

    case 'lock': {
      const ids = selectionOr(raw, st);
      const locked = bool(raw.locked, true);
      st.lockItems(ids, locked);
      return { count: ids.length, locked };
    }

    case 'visible':
    case 'setVisible': {
      const ids = selectionOr(raw, st);
      const visible = bool(raw.visible, true);
      st.setVisibleItems(ids, visible);
      return { count: ids.length, visible };
    }

    case 'page':
    case 'setPage': {
      const patch: { width?: number; height?: number; background?: string } = {};
      if (raw.width !== undefined) patch.width = num(raw.width, st.doc.page.width);
      if (raw.height !== undefined) patch.height = num(raw.height, st.doc.page.height);
      if (typeof raw.background === 'string') patch.background = raw.background;
      st.setPage(patch);
      return { page: useEditor.getState().doc.page };
    }

    case 'grid':
    case 'setGrid': {
      const patch: { visible?: boolean; snap?: boolean; size?: number } = {};
      if (raw.visible !== undefined) patch.visible = bool(raw.visible, true);
      if (raw.snap !== undefined) patch.snap = bool(raw.snap, true);
      if (raw.size !== undefined) patch.size = num(raw.size, 10);
      st.setGrid(patch);
      return { grid: useEditor.getState().doc.grid };
    }

    case 'name':
    case 'setName': {
      const name = str(raw.name ?? raw.value, '');
      if (!name) throw new Error('name 不能为空');
      st.setDocName(name);
      return { name: useEditor.getState().doc.name };
    }

    case 'fit': {
      st.fitView();
      return { zoom: useEditor.getState().view.zoom };
    }

    case 'zoom': {
      const zoom = num(raw.zoom ?? raw.value, useEditor.getState().view.zoom);
      st.zoomTo(zoom);
      return { zoom: useEditor.getState().view.zoom };
    }

    case 'undo':
    case 'redo':
      throw new Error('undo/redo 不能在 apply 中执行，请单独调用 StagePlot.undo() / redo()');

    case 'loadSample':
    case 'newDocument':
    case 'setDocument':
      throw new Error('文档级操作不能在 apply 中执行，请单独调用 StagePlot.loadSample() / newDocument() / setDocument()');

    default:
      throw new Error(`未知操作「${name}」`);
  }
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

type Listener = (payload: unknown) => void;
const listeners = new Map<string, Set<Listener>>();

function emit(name: string, payload: unknown): void {
  const set = listeners.get(name);
  if (set) {
    for (const cb of [...set]) {
      try {
        cb(payload);
      } catch {
        /* listener errors must not break editing */
      }
    }
  }
  try {
    window.dispatchEvent(new CustomEvent(name, { detail: payload }));
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/* Bridge (postMessage)                                                */
/* ------------------------------------------------------------------ */

function replyTo(source: MessageEventSource | null, payload: Record<string, unknown>): void {
  if (source && typeof (source as Window).postMessage === 'function') {
    try {
      (source as Window).postMessage(payload, '*');
      return;
    } catch {
      /* fall through */
    }
  }
  try {
    window.postMessage(payload, '*');
  } catch {
    /* ignore */
  }
}

let bridgeInstalled = false;

function installBridge(api: StagePlotApi): void {
  if (bridgeInstalled) return;
  bridgeInstalled = true;
  window.addEventListener('message', (event: MessageEvent) => {
    const data = event.data as Record<string, unknown> | null;
    if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;
    const type = data.type;
    if (type !== 'stageplot:ping' && type !== 'stageplot:get' && type !== 'stageplot:exec') return;
    // Only accept commands from same-origin windows (or local file pages).
    if (window.location.protocol === 'file:') {
      if (event.origin !== 'null' && !event.origin.startsWith('file:')) return;
    } else if (event.origin !== window.location.origin) {
      return;
    }
    const id = data.id ?? null;

    if (type === 'stageplot:ping') {
      replyTo(event.source, {
        type: 'stageplot:pong',
        id,
        ok: true,
        ready: true,
        version: api.version,
        name: useEditor.getState().doc.name,
      });
      return;
    }

    try {
      if (type === 'stageplot:get') {
        const what = str(data.what, 'state');
        let result: unknown;
        if (what === 'document' || what === 'doc') result = api.getDocument();
        else if (what === 'selection') result = api.getSelection();
        else if (what === 'state') result = api.getState();
        else if (what === 'assets') result = api.listAssets(str(data.query, ''), data.category as string | null, num(data.limit, 80));
        else if (what === 'presets') result = api.listPresets();
        else if (what === 'categories') result = api.listCategories();
        else if (what === 'schema') result = api.schema();
        else if (what === 'tools' || what === 'toolDefinitions') result = api.toolDefinitions();
        else throw new Error(`未知的 what「${what}」`);
        replyTo(event.source, { type: 'stageplot:result', id, ok: true, result });
        return;
      }

      const ops = Array.isArray(data.ops)
        ? (data.ops as AgentOp[])
        : typeof data.op === 'string'
          ? [{ ...(data.args && typeof data.args === 'object' ? (data.args as Record<string, unknown>) : {}), op: data.op }]
          : null;
      if (!ops) throw new Error('stageplot:exec 需要 ops 数组或 op 字符串');
      const result = api.apply(ops, { atomic: bool(data.atomic, true) });
      replyTo(event.source, { type: 'stageplot:result', id, ok: true, result });
    } catch (error) {
      replyTo(event.source, {
        type: 'stageplot:error',
        id,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });
}

/* ------------------------------------------------------------------ */
/* Schema / prompt / tools                                             */
/* ------------------------------------------------------------------ */

const TOOL_DEFINITIONS: Array<Record<string, unknown>> = [
  {
    name: 'stageplot_get_document',
    description: '读取当前舞台文档：页面尺寸、网格、全部对象（图片素材、文字、图形、连线、标签）。',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'stageplot_list_assets',
    description:
      '搜索 StagePlotPirate 素材库（1889 个素材）。query 支持英文关键词，如 singer、drum、mic、wedge、DI、keyboard。用户上传的自定义素材（键以 custom/ 开头）也会一起返回。',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '搜索关键词，可留空' },
        category: {
          type: 'string',
          description: '分类 id，如 drum-kit、microphone-stands、custom（本机上传素材）',
        },
        limit: { type: 'number', description: '返回条数，默认 80' },
      },
    },
  },
  {
    name: 'stageplot_apply',
    description:
      '原子执行一组舞台编辑操作。常用 op：addAsset、addPreset、addText、addShape、addLine、addItems、update、remove、duplicate、move、select、align、distribute、group、ungroup、order、lock、visible、page、grid、name、fit。所有坐标单位为舞台像素，原点在页面左上角。',
    input_schema: {
      type: 'object',
      properties: {
        ops: { type: 'array', items: { type: 'object' }, description: '操作数组，按顺序执行' },
        atomic: { type: 'boolean', description: '为 true 时整组操作合并为一步撤销，默认 true' },
      },
      required: ['ops'],
    },
  },
  {
    name: 'stageplot_export_png',
    description: '导出 PNG 位图。返回尺寸与文件名；设置 download=true 触发浏览器下载，返回 dataUrl 需设置 returnDataUrl=true。',
    input_schema: {
      type: 'object',
      properties: {
        area: { type: 'string', enum: ['page', 'content', 'selection'], description: '导出范围，默认 page' },
        scale: { type: 'number', description: '像素倍率，默认 2' },
        background: { type: 'string', enum: ['page', 'transparent', 'white'], description: '背景，默认 page' },
        download: { type: 'boolean', description: '是否下载到本地' },
        returnDataUrl: { type: 'boolean', description: '是否在结果中返回 dataUrl' },
      },
    },
  },
  {
    name: 'stageplot_export_pdf',
    description: '导出 PDF。fit 页面尺寸贴合画布；a4/a3/letter 自动适配方向。设置 download=true 触发下载。',
    input_schema: {
      type: 'object',
      properties: {
        area: { type: 'string', enum: ['page', 'content', 'selection'] },
        pageSize: { type: 'string', enum: ['fit', 'a4', 'a3', 'letter'], description: '默认 fit' },
        orientation: { type: 'string', enum: ['auto', 'portrait', 'landscape'] },
        dpi: { type: 'number', description: '嵌入图像 DPI，默认 200' },
        margin: { type: 'number', description: '页边距（pt），fit 模式忽略' },
        download: { type: 'boolean' },
      },
    },
  },
  {
    name: 'stageplot_undo_redo',
    description: '撤销或重做一步编辑。',
    input_schema: {
      type: 'object',
      properties: { action: { type: 'string', enum: ['undo', 'redo'] } },
      required: ['action'],
    },
  },
];

const OP_SCHEMA_DOC: Record<string, string> = {
  addAsset: 'asset(素材键), x, y, w?, h?, scale?, rotation?, opacity?, label?, labelPos?, labelSize?, flipH?, flipV?, select?',
  addPreset: 'preset(预设 id), x?, y?, scale?, centered?, grouped?',
  addText: 'text, x, y, w?, fontSize?, color?, align?, bold?, italic?, lineHeight?, rotation?, opacity?, select?',
  addShape: 'shape(rect|ellipse), x, y, w, h, fill?, stroke?, strokeWidth?, dash?, radius?, label?, select?',
  addLine: 'x1, y1, x2, y2, stroke?, strokeWidth?, dash?, arrow/arrowStart/arrowEnd?, label?, select?',
  addItems: 'items(完整对象数组), group?, select?, atBottom?',
  update: 'items:[{id, ...patch}] 或 id + patch（可修改 x/y/w/h/rotation/opacity/label/text/fill 等）',
  remove: 'ids?（默认当前选区）, force?',
  duplicate: 'ids?, dx?, dy?, select?',
  move: 'ids?, dx, dy（连线会移动两个端点）',
  select: 'ids 或 all:true, expandGroups?',
  align: 'mode(left|hcenter|right|top|vcenter|bottom), relativeTo(selection|page)?',
  distribute: 'axis(h|v)（至少 3 个对象）',
  group: 'ids?（默认当前选区，至少 2 个）',
  ungroup: 'ids?',
  order: 'mode(front|back|forward|backward), ids?',
  lock: 'ids?, locked?（默认 true）',
  visible: 'ids?, visible?（默认 true）',
  page: 'width?, height?, background?',
  grid: 'visible?, snap?, size?',
  name: 'name',
  fit: '（无参数，视图适应画布）',
  zoom: 'zoom',
};

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

function createApi(): StagePlotApi {
  const api: StagePlotApi = {
    version: API_VERSION,
    api: 'stageplot-agent/1',
    ready: true,

    getDocument() {
      return clone(useEditor.getState().doc);
    },

    setDocument(doc, opts = {}) {
      useEditor.getState().loadDocument(doc, { fit: opts.fit !== false });
      return api.getDocument();
    },

    newDocument(opts = {}) {
      const page =
        opts.width || opts.height || opts.background
          ? { width: num(opts.width, 1056), height: num(opts.height, 816), background: str(opts.background, '#ffffff') }
          : undefined;
      useEditor.getState().newDocument(page, opts.name);
      return api.getDocument();
    },

    loadSample() {
      useEditor.getState().loadSample();
      return api.getDocument();
    },

    getState() {
      const st = useEditor.getState();
      return {
        doc: clone(st.doc),
        selection: [...st.selection],
        view: { ...st.view },
        tool: st.tool,
        canUndo: st.past.length > 0,
        canRedo: st.future.length > 0,
        committedRev: st.committedRev,
      };
    },

    getSelection() {
      const st = useEditor.getState();
      return clone(st.doc.items.filter((i) => st.selection.includes(i.id)));
    },

    setSelection(ids, opts = {}) {
      useEditor.getState().setSelection(ids, { expandGroups: opts.expandGroups !== false });
      return [...useEditor.getState().selection];
    },

    listCategories() {
      const custom = listCustomAssets();
      const categories = CATEGORIES.map((c) => ({ id: c.id, name: c.name, nameZh: c.nameZh, count: c.items.length }));
      if (custom.length) categories.unshift({ id: 'custom', name: 'Custom', nameZh: '我的素材', count: custom.length });
      return categories;
    },

    listAssets(query = '', category = null, limit = 80) {
      const max = Math.max(1, Math.min(500, Math.round(limit)));
      const q = query.trim().toLowerCase();
      const custom = listCustomAssets()
        .filter((a) => (!category || category === 'custom') && (!q || `${a.title} ${a.key}`.toLowerCase().includes(q)))
        .slice(0, max)
        .map((a) => ({
          key: a.key,
          title: a.title,
          category: 'custom',
          categoryZh: '我的素材',
          w: a.w,
          h: a.h,
          thumb: a.thumb,
          custom: true,
        }));
      if (category === 'custom') return custom;
      if (q) {
        return [
          ...custom,
          ...searchAssets(query, { category, limit: max }).map((r) => ({
            key: r.asset.key,
            title: r.item.title,
            category: r.category.id,
            categoryZh: r.category.nameZh,
            w: r.asset.w,
            h: r.asset.h,
            src: r.asset.src,
            thumb: r.asset.thumb,
          })),
        ].slice(0, max);
      }
      const out: Array<Record<string, unknown>> = [...custom];
      const seen = new Set<string>();
      for (const cat of CATEGORIES) {
        if (category && cat.id !== category) continue;
        for (const entry of cat.items) {
          if (seen.has(entry.asset)) continue;
          seen.add(entry.asset);
          const asset = ASSETS[entry.asset];
          if (!asset) continue;
          out.push({
            key: asset.key,
            title: entry.title,
            category: cat.id,
            categoryZh: cat.nameZh,
            w: asset.w,
            h: asset.h,
            src: asset.src,
            thumb: asset.thumb,
          });
          if (out.length >= max) return out;
        }
      }
      return out.slice(0, max);
    },

    getAsset(key) {
      const asset = getAsset(key);
      if (!asset) return null;
      return { ...asset, url: assetHref(asset.src), thumbUrl: assetHref(asset.thumb) };
    },

    listPresets() {
      const st = useEditor.getState();
      return [
        ...st.customPresets.map((p) => ({
          id: p.id,
          name: p.name,
          nameZh: p.name,
          w: p.w,
          h: p.h,
          previewUrl: p.preview,
          itemCount: p.items.length,
          custom: true,
        })),
        ...PRESETS.map((p) => ({
          id: p.id,
          name: p.name,
          nameZh: p.nameZh,
          w: p.w,
          h: p.h,
          preview: p.preview,
          previewUrl: assetHref(p.preview),
          itemCount: p.items.length,
        })),
      ];
    },

    apply(ops, opts = {}) {
      if (!Array.isArray(ops)) throw new Error('ops 必须是操作数组');
      const atomic = opts.atomic !== false;
      const initial = useEditor.getState();
      const hadBatch = !!initial.batchSnapshot;
      if (atomic && !hadBatch) initial.beginBatch();
      const results: Array<Record<string, unknown>> = [];
      try {
        ops.forEach((raw, index) => {
          if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
            throw new Error(`第 ${index + 1} 个操作不是对象`);
          }
          const name = opName(raw as AgentOp) || '?';
          try {
            const result = execOp(raw as AgentOp);
            results.push({ op: name, ...result });
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            throw new Error(`第 ${index + 1} 个操作（${name}）失败：${message}`);
          }
        });
        if (atomic && !hadBatch) {
          const st = useEditor.getState();
          if (st.batchSnapshot) st.endBatch();
        }
        return { ok: true, results, selection: [...useEditor.getState().selection] };
      } catch (error) {
        if (atomic && !hadBatch) {
          const st = useEditor.getState();
          if (st.batchSnapshot) st.cancelBatch();
        }
        throw error;
      }
    },

    addAsset(asset, opts = {}) {
      const result = execOp({ op: 'addAsset', asset, ...opts });
      return (result.ids as string[])[0] || null;
    },

    addPreset(preset, opts = {}) {
      const result = execOp({ op: 'addPreset', preset, ...opts });
      return result.ids as string[];
    },

    addText(text, opts = {}) {
      const result = execOp({ op: 'addText', text, ...opts });
      return (result.ids as string[])[0];
    },

    addShape(shape, opts = {}) {
      const result = execOp({ op: 'addShape', shape, ...opts });
      return (result.ids as string[])[0];
    },

    addLine(opts = {}) {
      const result = execOp({ op: 'addLine', ...opts });
      return (result.ids as string[])[0];
    },

    addItems(items, opts = {}) {
      const result = execOp({ op: 'addItems', items, ...opts });
      return result.ids as string[];
    },

    updateItems(changes) {
      execOp({ op: 'update', items: changes });
    },

    removeItems(ids, opts = {}) {
      const result = execOp({ op: 'remove', ids, force: opts.force });
      return num(result.removed, 0);
    },

    duplicate(ids, opts = {}) {
      const result = execOp({ op: 'duplicate', ids, dx: opts.dx, dy: opts.dy });
      return result.ids as string[];
    },

    move(ids, dx, dy) {
      const result = execOp({ op: 'move', ids, dx, dy });
      return num(result.moved, 0);
    },

    select(ids) {
      return api.setSelection(ids, { expandGroups: false });
    },

    selectAll() {
      useEditor.getState().selectAll();
      return [...useEditor.getState().selection];
    },

    clearSelection() {
      useEditor.getState().clearSelection();
    },

    align(mode, relativeTo = 'selection') {
      execOp({ op: 'align', mode, relativeTo });
    },

    distribute(axis) {
      execOp({ op: 'distribute', axis });
    },

    group(ids) {
      const result = execOp({ op: 'group', ids });
      return (result.groupId as string | null) ?? null;
    },

    ungroup(ids) {
      execOp({ op: 'ungroup', ids });
    },

    order(mode, ids) {
      const result = execOp({ op: 'order', mode, ids });
      return result.selection as string[];
    },

    lock(ids, locked = true) {
      execOp({ op: 'lock', ids, locked });
    },

    setVisible(ids, visible = true) {
      execOp({ op: 'visible', ids, visible });
    },

    setPage(patch) {
      execOp({ op: 'page', ...patch });
    },

    setGrid(patch) {
      execOp({ op: 'grid', ...patch });
    },

    setName(name) {
      execOp({ op: 'name', name });
    },

    fit() {
      useEditor.getState().fitView();
      return { zoom: useEditor.getState().view.zoom };
    },

    zoom(zoom) {
      useEditor.getState().zoomTo(zoom);
      return { zoom: useEditor.getState().view.zoom };
    },

    undo() {
      const st = useEditor.getState();
      if (!st.past.length) return false;
      st.undo();
      return true;
    },

    redo() {
      const st = useEditor.getState();
      if (!st.future.length) return false;
      st.redo();
      return true;
    },

    async exportPNG(opts = {}) {
      const st = useEditor.getState();
      const area = opts.area === 'content' || opts.area === 'selection' ? opts.area : 'page';
      if (area === 'selection' && !st.selection.length) throw new Error('area 为 selection 时必须先选中对象');
      const background =
        opts.background === 'transparent'
          ? 'transparent'
          : opts.background === 'white'
            ? '#ffffff'
            : 'page';
      const res = await renderPng(st.doc, {
        area,
        selectionIds: st.selection,
        scale: opts.scale ?? 2,
        background,
        padding: opts.padding,
        filename: opts.filename || st.doc.name,
      });
      if (opts.download === true) downloadDataUrl(res.dataUrl, res.filename);
      return {
        width: res.width,
        height: res.height,
        scale: res.scale,
        filename: res.filename,
        area: res.area,
        dataUrl: opts.returnDataUrl === true ? res.dataUrl : undefined,
        warnings: res.warnings,
      };
    },

    async exportPDF(opts = {}) {
      const st = useEditor.getState();
      const area = opts.area === 'content' || opts.area === 'selection' ? opts.area : 'page';
      if (area === 'selection' && !st.selection.length) throw new Error('area 为 selection 时必须先选中对象');
      const pageSize =
        opts.pageSize === 'a4' || opts.pageSize === 'a3' || opts.pageSize === 'letter' ? opts.pageSize : 'fit';
      const orientation =
        opts.orientation === 'portrait' || opts.orientation === 'landscape' ? opts.orientation : 'auto';
      const res = await renderPdf(st.doc, {
        area,
        selectionIds: st.selection,
        pageSize,
        orientation,
        dpi: opts.dpi ?? 200,
        margin: opts.margin,
        background: 'page',
        filename: opts.filename || st.doc.name,
      });
      if (opts.download === true) {
        downloadBlob(new Blob([res.bytes.buffer.slice(res.bytes.byteOffset, res.bytes.byteOffset + res.bytes.byteLength) as ArrayBuffer], { type: 'application/pdf' }), res.filename);
      }
      return {
        filename: res.filename,
        pageWidth: res.pageWidth,
        pageHeight: res.pageHeight,
        imageWidth: res.imageWidth,
        imageHeight: res.imageHeight,
        area: res.area,
        base64: opts.returnBase64 === true ? res.base64 : undefined,
        warnings: res.warnings,
      };
    },

    async toSVG(opts = {}) {
      const st = useEditor.getState();
      const area = opts.area === 'content' || opts.area === 'selection' ? opts.area : 'page';
      const res = await toSvgString(st.doc, {
        area,
        selectionIds: st.selection,
        background: opts.background === 'transparent' ? 'transparent' : 'page',
      });
      if (opts.download === true) {
        downloadBlob(
          new Blob([res.svg], { type: 'image/svg+xml;charset=utf-8' }),
          `${sanitizeFilename(st.doc.name)}.svg`,
        );
      }
      return {
        svg: res.svg,
        width: Math.round(res.area.w * 100) / 100,
        height: Math.round(res.area.h * 100) / 100,
        warnings: res.warnings,
      };
    },

    saveJSON() {
      const doc = useEditor.getState().doc;
      downloadDocumentJson(doc);
      return `${sanitizeFilename(doc.name)}.stageplot.json`;
    },

    loadJSON(doc, opts = {}) {
      useEditor.getState().loadDocument(doc, { fit: opts.fit !== false });
      return api.getDocument();
    },

    on(event, cb) {
      const set = listeners.get(event) ?? new Set<Listener>();
      listeners.set(event, set);
      set.add(cb);
      return () => set.delete(cb);
    },

    off(event, cb) {
      listeners.get(event)?.delete(cb);
    },

    describe() {
      return buildAgentDescription();
    },

    schema() {
      return buildSchema();
    },

    toolDefinitions() {
      return clone(TOOL_DEFINITIONS);
    },

    prompt() {
      return buildAgentPrompt();
    },
  };
  return api;
}

/* ------------------------------------------------------------------ */
/* Install                                                             */
/* ------------------------------------------------------------------ */

let installedApi: StagePlotApi | null = null;

export function installAgentApi(): StagePlotApi {
  if (installedApi) return installedApi;
  const api = createApi();
  installedApi = api;
  window.StagePlot = api;
  installBridge(api);

  let lastRev = useEditor.getState().committedRev;
  let lastSelection = useEditor.getState().selection;
  useEditor.subscribe((state) => {
    if (state.committedRev !== lastRev) {
      lastRev = state.committedRev;
      emit('stageplot:change', { rev: lastRev, selection: [...state.selection] });
    }
    if (state.selection !== lastSelection) {
      lastSelection = state.selection;
      emit('stageplot:selection', { selection: [...state.selection] });
    }
  });

  const ready = () => {
    try {
      window.dispatchEvent(new Event('stageplot:api-ready'));
    } catch {
      /* ignore */
    }
  };
  ready();
  window.setTimeout(ready, 0);
  return api;
}

export function getStagePlotApi(): StagePlotApi | null {
  if (installedApi) return installedApi;
  return typeof window !== 'undefined' ? window.StagePlot ?? null : null;
}

/* ------------------------------------------------------------------ */
/* Docs                                                                */
/* ------------------------------------------------------------------ */

function buildAgentDescription(): string {
  const opLines = Object.entries(OP_SCHEMA_DOC)
    .map(([name, sig]) => `  ${name}: ${sig}`)
    .join('\n');
  return [
    'StagePlotPirate Agent API v1 (window.StagePlot)',
    '',
    '读取：',
    '  getDocument()  -> 完整文档（version/app/name/page/grid/items）',
    '  getState()     -> {doc, selection, view, tool, canUndo, canRedo, committedRev}',
    '  getSelection() -> 当前选中对象数组',
    '  listCategories() / listAssets(query?, category?, limit?) / getAsset(key) / listPresets()',
    '  注：用户上传的自定义素材键以 custom/ 开头，本机自定义预设带 custom:true，均可直接用于 addAsset / addPreset。',
    '',
    '写入（每次调用默认形成一步撤销）：',
    '  apply(ops, {atomic:true})  原子执行操作数组，失败自动回滚',
    '  addAsset(asset, {x,y,w,h,scale,rotation,label,labelPos,select})',
    '  addPreset(preset, {x,y,scale,centered,grouped})',
    '  addText(text, {x,y,w,fontSize,color,align,bold,italic,lineHeight})',
    '  addShape(rect|ellipse, {x,y,w,h,fill,stroke,strokeWidth,dash,radius,label})',
    '  addLine({x1,y1,x2,y2,stroke,strokeWidth,dash,arrowStart,arrowEnd,label})',
    '  addItems(items), updateItems([{id,...patch}]), removeItems(ids?)',
    '  duplicate(ids?, {dx,dy}), move(ids?, dx, dy), select(ids), selectAll(), clearSelection()',
    '  align(mode, relativeTo?), distribute(axis), group(ids?), ungroup(ids?), order(mode, ids?)',
    '  lock(ids?, locked?), setVisible(ids?, visible?), setPage(patch), setGrid(patch), setName(name)',
    '  fit(), zoom(z), undo(), redo()',
    '',
    '导出（浏览器内执行；download:true 触发下载）：',
    '  exportPNG({area, scale, background, download, returnDataUrl}) -> {width,height,filename,dataUrl?}',
    '  exportPDF({area, pageSize, orientation, dpi, margin, download, returnBase64}) -> {filename,pageWidth,...}',
    '  toSVG({area, background, download}) -> {svg,width,height}',
    '  saveJSON(), loadJSON(doc), setDocument(doc), newDocument({width,height,name}), loadSample()',
    '',
    '事件：on("stageplot:change", cb) / on("stageplot:selection", cb)，返回取消函数。',
    'postMessage 桥：发送 {type:"stageplot:exec", id, ops:[...]} 或 {type:"stageplot:get", id, what:"document"}；',
    '页面回复 {type:"stageplot:result"|"stageplot:error", id, ok, result|error}。',
    '',
    'apply 支持的 op：',
    opLines,
  ].join('\n');
}

function buildAgentPrompt(): string {
  return [
    '你是「StagePlotPirate」舞台站位图编辑助手。',
    '',
    '你可以通过浏览器页面中的 window.StagePlot（Agent API v1）读取和修改舞台文档，也可以通过 postMessage 发送',
    '{ type: "stageplot:exec", id, ops: [...] } 给页面；页面会回复 { type: "stageplot:result"|"stageplot:error", id, result|error }。',
    '',
    '标准工作流程：',
    '1. const doc = StagePlot.getDocument() 了解页面尺寸和已有对象（坐标原点在页面左上角，单位为像素）。',
    '2. 用 StagePlot.listAssets("drum") / listAssets("singer") 搜索素材键；用 StagePlot.listPresets() 查看整套预设。',
    '   用户上传的自定义素材（custom/ 开头）与自定义预设（custom:true）也在列表中，可直接使用。',
    '3. 用 StagePlot.apply([...ops]) 一次性完成修改（整组合并为一步撤销，失败自动回滚）。',
    '4. 用 StagePlot.exportPNG({download:true}) 或 StagePlot.exportPDF({download:true}) 导出文件。',
    '',
    '常用 op 示例：',
    '[{ "op": "addAsset", "asset": "singer/singer.png", "x": 420, "y": 480, "label": "主唱", "labelSize": 14 },',
    ' { "op": "addAsset", "asset": "mic_stand/Center_Vocal.png", "x": 430, "y": 560, "label": "VOCAL" },',
    ' { "op": "addPreset", "preset": "drum-kit-setup", "x": 520, "y": 160, "scale": 1 },',
    ' { "op": "addText", "text": "STAGE PLOT", "x": 64, "y": 32, "w": 420, "fontSize": 28, "bold": true },',
    ' { "op": "addShape", "shape": "rect", "x": 80, "y": 100, "w": 900, "h": 560, "fill": "#f8fafc", "dash": true },',
    ' { "op": "update", "items": [{ "id": "img_xxx", "label": { "text": "LEAD VOX", "pos": "bottom" } }] }]',
    '',
    '注意：',
    '- 给乐手/设备加中文标签时使用 label 字段；标签位置 bottom/top/center/none。',
    '- 素材的 x/y 是对象左上角；预设的 x/y 默认是组合中心（centered:false 可改为左上角）。',
    '- 需要精确摆放时可先 addAsset，再用 apply 的 update 修改 x/y/w/h/rotation。',
    '- 使用 StagePlot.toolDefinitions() 获取工具定义，StagePlot.schema() 获取文档 JSON Schema。',
  ].join('\n');
}

function buildSchema(): Record<string, unknown> {
  const itemSchema: Record<string, unknown> = {
    type: 'object',
    required: ['type', 'x', 'y', 'w', 'h'],
    properties: {
      id: { type: 'string', description: '唯一标识，缺省自动生成' },
      type: { type: 'string', enum: ['image', 'rect', 'ellipse', 'text', 'line'] },
      x: { type: 'number' },
      y: { type: 'number' },
      w: { type: 'number' },
      h: { type: 'number' },
      rotation: { type: 'number', description: '0-360 度' },
      opacity: { type: 'number', minimum: 0, maximum: 1 },
      locked: { type: 'boolean' },
      visible: { type: 'boolean' },
      groupId: { type: ['string', 'null'] },
      label: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          pos: { type: 'string', enum: ['bottom', 'top', 'center', 'none'] },
          size: { type: 'number' },
          color: { type: 'string' },
          bold: { type: 'boolean' },
        },
      },
      asset: { type: 'string', description: 'image 专用：素材键，如 singer/singer.png' },
      title: { type: 'string' },
      flipH: { type: 'boolean' },
      flipV: { type: 'boolean' },
      fill: { type: 'string', description: 'rect/ellipse 专用' },
      stroke: { type: 'string' },
      strokeWidth: { type: 'number' },
      dash: { type: 'boolean' },
      radius: { type: 'number' },
      text: { type: 'string', description: 'text 专用' },
      fontSize: { type: 'number' },
      color: { type: 'string' },
      align: { type: 'string', enum: ['left', 'center', 'right'] },
      bold: { type: 'boolean' },
      italic: { type: 'boolean' },
      lineHeight: { type: 'number' },
      x1: { type: 'number', description: 'line 专用' },
      y1: { type: 'number' },
      x2: { type: 'number' },
      y2: { type: 'number' },
      arrowStart: { type: 'boolean' },
      arrowEnd: { type: 'boolean' },
    },
  };

  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'StagePlotPirate Document',
    type: 'object',
    required: ['version', 'page', 'items'],
    properties: {
      version: { const: 1 },
      app: { const: 'stageplotpirate' },
      name: { type: 'string' },
      page: {
        type: 'object',
        required: ['width', 'height', 'background'],
        properties: {
          width: { type: 'number', minimum: 100, maximum: 8000 },
          height: { type: 'number', minimum: 100, maximum: 8000 },
          background: { type: 'string', description: 'CSS 颜色，如 #ffffff' },
        },
      },
      grid: {
        type: 'object',
        properties: {
          visible: { type: 'boolean' },
          size: { type: 'number' },
          snap: { type: 'boolean' },
        },
      },
      items: { type: 'array', items: itemSchema },
      createdAt: { type: 'string', format: 'date-time' },
      updatedAt: { type: 'string', format: 'date-time' },
    },
    'x-ops': OP_SCHEMA_DOC,
  };
}
