import { create } from 'zustand';
import type {
  AlignMode,
  Item,
  OrderMode,
  SavedPreset,
  SelectMode,
  StageDocument,
  Tool,
  UploadedAsset,
  View,
} from './types';
import {
  createDocument,
  createImageItem,
  createLineItem,
  createShapeItem,
  createTextItem,
  buildPresetItems,
  normalizeDocument,
  normalizeItem,
  normalizeTextItem,
  DEFAULT_PAGE,
  PAGE_PRESETS,
  createSampleDocument,
} from './lib/doc';
import {
  applyAlign,
  applyDistribute,
  clamp,
  getItemsBounds,
  moveItemBy,
  normalizeAngle,
  round,
  scaleItemsInBounds,
  uid,
} from './lib/geometry';
import { getAsset, getPreset, registerCustomAsset, registerCustomAssets, unregisterCustomAsset } from './lib/catalog';
import {
  loadLibrary,
  putCustomAsset,
  putCustomPreset,
  removeCustomAsset,
  removeCustomPreset,
} from './lib/library';
import { MAX_UPLOAD_FILES, readUploadFile, renderPresetPreview } from './lib/uploads';

export type LeftTab = 'assets' | 'layers';
export type MobileSheet = 'assets' | 'layers' | 'props' | 'menu' | 'actions' | null;
export type HelpTab = 'shortcuts' | 'about' | 'agent';
export type ExportTab = 'png' | 'pdf';

export interface ConfirmState {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export interface ToastState {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'error';
}

export interface ContextMenuState {
  x: number;
  y: number;
  itemId: string | null;
  sheet?: boolean;
}

export interface EditingState {
  id: string;
  kind: 'label' | 'text';
}

export interface AssetPick {
  asset: string;
}

interface ToastOptions {
  tone?: ToastState['tone'];
  duration?: number;
}

export interface EditorState {
  doc: StageDocument;
  past: StageDocument[];
  future: StageDocument[];
  batchSnapshot: StageDocument | null;
  committedRev: number;
  selection: string[];
  view: View;
  viewport: { w: number; h: number };
  fitRequest: number;
  tool: Tool;
  leftTab: LeftTab;
  mobileSheet: MobileSheet;
  rightOpen: boolean;
  assetQuery: string;
  assetCategory: string | null;
  categoryOpen: Record<string, boolean>;
  recentAssets: string[];
  customAssets: Record<string, UploadedAsset>;
  customPresets: SavedPreset[];
  libraryReady: boolean;
  libraryRev: number;
  presetDialogOpen: boolean;
  editing: EditingState | null;
  contextMenu: ContextMenuState | null;
  exportOpen: boolean;
  exportTab: ExportTab;
  agentOpen: boolean;
  helpOpen: boolean;
  helpTab: HelpTab;
  confirmState: ConfirmState | null;
  toast: ToastState | null;
  spaceDown: boolean;
  clipboard: Item[];
  pasteCount: number;
  clipboardReady: boolean;
  labelEditSeed: number;

  setDoc: (doc: StageDocument, opts?: { fit?: boolean; keepHistory?: boolean }) => void;
  loadDocument: (raw: unknown, opts?: { fit?: boolean }) => void;
  newDocument: (page?: { width: number; height: number; background?: string }, name?: string) => void;
  loadSample: () => void;
  undo: () => void;
  redo: () => void;
  beginBatch: () => void;
  endBatch: () => void;
  cancelBatch: () => void;
  mutate: (updater: (doc: StageDocument) => StageDocument, opts?: { history?: boolean }) => boolean;

  addItems: (items: Item[], opts?: { select?: boolean; atBottom?: boolean; history?: boolean; groupId?: string }) => string[];
  addAssetAt: (assetKey: string, point: { x: number; y: number }, opts?: { scale?: number; centered?: boolean; select?: boolean }) => string | null;
  addPresetAt: (presetId: string, point: { x: number; y: number }, opts?: { scale?: number; centered?: boolean; grouped?: boolean }) => string[] | null;
  addTextAt: (point: { x: number; y: number }, text?: string, opts?: { edit?: boolean; width?: number; fontSize?: number; centered?: boolean }) => string;
  addShape: (kind: 'rect' | 'ellipse', x: number, y: number, w: number, h: number) => string;
  addLine: (x1: number, y1: number, x2: number, y2: number, arrow?: boolean) => string;
  updateItems: (changes: Array<{ id: string } & Record<string, unknown>>, opts?: { history?: boolean }) => void;
  removeItems: (ids: string[], opts?: { force?: boolean }) => void;
  deleteSelection: () => void;
  duplicateItems: (ids: string[], opts?: { dx?: number; dy?: number; select?: boolean }) => string[];
  duplicateSelection: () => void;
  copySelection: () => Promise<void>;
  cutSelection: () => Promise<void>;
  pasteInternal: (point?: { x: number; y: number } | null) => string[];
  pasteFromSystem: (point?: { x: number; y: number } | null) => Promise<boolean>;
  groupItems: (ids: string[]) => string | null;
  ungroupItems: (ids: string[]) => void;
  groupSelection: () => void;
  ungroupSelection: () => void;
  alignSelection: (mode: AlignMode, relativeTo?: 'selection' | 'page') => void;
  distributeSelection: (axis: 'h' | 'v') => void;
  orderSelection: (mode: OrderMode) => void;
  lockItems: (ids: string[], locked: boolean) => void;
  setVisibleItems: (ids: string[], visible: boolean) => void;
  setPage: (patch: Partial<StageDocument['page']>) => void;
  setGrid: (patch: Partial<StageDocument['grid']>) => void;
  applyPagePreset: (id: string) => void;
  setDocName: (name: string) => void;

  setSelection: (ids: string[], opts?: { expandGroups?: boolean }) => void;
  selectWithMode: (id: string, mode: SelectMode, opts?: { expandGroups?: boolean }) => void;
  selectAll: () => void;
  clearSelection: () => void;
  setTool: (tool: Tool) => void;

  setView: (view: View) => void;
  setViewport: (w: number, h: number) => void;
  fitView: (padding?: number) => void;
  requestFit: () => void;
  zoomTo: (zoom: number, anchor?: { x: number; y: number }) => void;
  zoomBy: (factor: number, anchor?: { x: number; y: number }) => void;
  panBy: (dx: number, dy: number) => void;
  actualSize: () => void;

  setLeftTab: (tab: LeftTab) => void;
  setMobileSheet: (sheet: MobileSheet) => void;
  setRightOpen: (open: boolean) => void;
  setAssetQuery: (q: string) => void;
  setAssetCategory: (id: string | null) => void;
  toggleCategory: (id: string) => void;
  addRecentAsset: (key: string) => void;
  hydrateLibrary: () => Promise<void>;
  importAssets: (files: File[], opts?: { point?: { x: number; y: number } }) => Promise<UploadedAsset[]>;
  deleteCustomAsset: (key: string) => Promise<boolean>;
  saveSelectionAsPreset: (name: string) => Promise<SavedPreset | null>;
  deleteCustomPreset: (id: string) => Promise<boolean>;
  openPresetDialog: () => void;
  closePresetDialog: () => void;
  startEditing: (id: string, kind: 'label' | 'text') => void;
  stopEditing: () => void;
  setContextMenu: (menu: ContextMenuState | null) => void;
  openExport: (tab?: ExportTab) => void;
  closeExport: () => void;
  openAgent: () => void;
  closeAgent: () => void;
  openHelp: (tab?: HelpTab) => void;
  closeHelp: () => void;
  confirm: (state: ConfirmState) => void;
  closeConfirm: () => void;
  showToast: (message: string, opts?: ToastOptions) => void;
  clearToast: (id?: number) => void;
  setSpaceDown: (down: boolean) => void;
}

const HISTORY_LIMIT = 120;

function touch(doc: StageDocument): StageDocument {
  return { ...doc, updatedAt: new Date().toISOString() };
}

function pruneSelection(doc: StageDocument, selection: string[]): string[] {
  const ids = new Set(doc.items.map((i) => i.id));
  return selection.filter((id) => ids.has(id));
}

function expandGroupIds(items: Item[], ids: string[]): string[] {
  const wanted = new Set(ids);
  const groups = new Set<string>();
  for (const item of items) {
    if (wanted.has(item.id) && item.groupId) groups.add(item.groupId);
  }
  if (!groups.size) return [...wanted];
  for (const item of items) {
    if (item.groupId && groups.has(item.groupId)) wanted.add(item.id);
  }
  return [...wanted];
}

function cloneItemsForClipboard(items: Item[]): Item[] {
  return JSON.parse(JSON.stringify(items)) as Item[];
}

function remapClones(items: Item[], dx = 0, dy = 0): Item[] {
  const groupMap = new Map<string, string>();
  return items.map((raw) => {
    const clone = JSON.parse(JSON.stringify(raw)) as Item;
    clone.id = uid(clone.type.slice(0, 3));
    if (clone.groupId) {
      if (!groupMap.has(clone.groupId)) groupMap.set(clone.groupId, uid('grp'));
      clone.groupId = groupMap.get(clone.groupId) as string;
    }
    return moveItemBy(clone, dx, dy);
  });
}

function cloneItem(item: Item): Item {
  return JSON.parse(JSON.stringify(item)) as Item;
}

function scalePresetTemplate(template: Item, scale: number, originX: number, originY: number, groupId: string | null): Item {
  const clone = cloneItem(template);
  clone.id = uid(clone.type.slice(0, 3));
  clone.groupId = groupId;
  clone.locked = false;
  clone.visible = true;
  clone.label = { ...clone.label, size: Math.max(4, clone.label.size * scale) };
  if (clone.type === 'line') {
    clone.x1 = originX + clone.x1 * scale;
    clone.y1 = originY + clone.y1 * scale;
    clone.x2 = originX + clone.x2 * scale;
    clone.y2 = originY + clone.y2 * scale;
    clone.strokeWidth = Math.max(0.5, clone.strokeWidth * scale);
    return clone;
  }
  clone.x = originX + clone.x * scale;
  clone.y = originY + clone.y * scale;
  clone.w = Math.max(1, clone.w * scale);
  clone.h = Math.max(1, clone.h * scale);
  if (clone.type === 'text') clone.fontSize = Math.max(4, clone.fontSize * scale);
  if (clone.type === 'rect' || clone.type === 'ellipse') {
    clone.strokeWidth = Math.max(0, clone.strokeWidth * scale);
    clone.radius = Math.max(0, clone.radius * scale);
  }
  return clone;
}

function reorderItems(items: Item[], ids: string[], mode: OrderMode): Item[] {
  const set = new Set(ids);
  if (!set.size) return items;
  if (mode === 'front') {
    return [...items.filter((i) => !set.has(i.id)), ...items.filter((i) => set.has(i.id))];
  }
  if (mode === 'back') {
    return [...items.filter((i) => set.has(i.id)), ...items.filter((i) => !set.has(i.id))];
  }
  const next = [...items];
  if (mode === 'forward') {
    for (let i = next.length - 2; i >= 0; i--) {
      if (set.has(next[i].id) && !set.has(next[i + 1].id)) {
        [next[i], next[i + 1]] = [next[i + 1], next[i]];
      }
    }
  } else {
    for (let i = 1; i < next.length; i++) {
      if (set.has(next[i].id) && !set.has(next[i - 1].id)) {
        [next[i], next[i - 1]] = [next[i - 1], next[i]];
      }
    }
  }
  return next;
}

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem('stageplot:recent');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((k) => typeof k === 'string').slice(0, 16);
  } catch {
    return [];
  }
}

function loadCategoryOpen(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem('stageplot:categoryOpen');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as Record<string, boolean>;
    }
  } catch {
    /* ignore */
  }
  return { microphones: true };
}

function saveCategoryOpen(state: Record<string, boolean>): void {
  try {
    localStorage.setItem('stageplot:categoryOpen', JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

function saveRecent(keys: string[]): void {
  try {
    localStorage.setItem('stageplot:recent', JSON.stringify(keys));
  } catch {
    /* ignore */
  }
}

function detectInitialDoc(): StageDocument {
  try {
    const raw = localStorage.getItem('stageplot:autosave:v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.items)) {
        return normalizeDocument(parsed);
      }
    }
  } catch {
    /* ignore */
  }
  return createSampleDocument();
}

let toastSeq = 0;

export const useEditor = create<EditorState>((set, get) => ({
  doc: detectInitialDoc(),
  past: [],
  future: [],
  batchSnapshot: null,
  committedRev: 0,
  selection: [],
  view: { x: 0, y: 0, zoom: 1 },
  viewport: { w: 0, h: 0 },
  fitRequest: 1,
  tool: 'select',
  leftTab: 'assets',
  mobileSheet: null,
  rightOpen: true,
  assetQuery: '',
  assetCategory: null,
  categoryOpen: loadCategoryOpen(),
  recentAssets: loadRecent(),
  customAssets: {},
  customPresets: [],
  libraryReady: false,
  libraryRev: 0,
  presetDialogOpen: false,
  editing: null,
  contextMenu: null,
  exportOpen: false,
  exportTab: 'png',
  agentOpen: false,
  helpOpen: false,
  helpTab: 'shortcuts',
  confirmState: null,
  toast: null,
  spaceDown: false,
  clipboard: [],
  pasteCount: 0,
  clipboardReady: false,
  labelEditSeed: 0,

  setDoc: (doc, opts = {}) => {
    const normalized = normalizeDocument(doc);
    set({
      doc: normalized,
      selection: pruneSelection(normalized, get().selection),
      fitRequest: opts.fit ? get().fitRequest + 1 : get().fitRequest,
      committedRev: get().committedRev + 1,
    });
  },

  loadDocument: (raw, opts = {}) => {
    const doc = normalizeDocument(raw);
    set({
      doc,
      past: [],
      future: [],
      batchSnapshot: null,
      selection: [],
      editing: null,
      contextMenu: null,
      fitRequest: get().fitRequest + 1,
      committedRev: get().committedRev + 1,
      tool: 'select',
    });
  },

  newDocument: (page, name) => {
    const p = { ...DEFAULT_PAGE, ...(page || {}) };
    const doc = createDocument({
      name: name || '未命名舞台',
      page: p,
    });
    set({
      doc,
      past: [],
      future: [],
      batchSnapshot: null,
      selection: [],
      editing: null,
      contextMenu: null,
      fitRequest: get().fitRequest + 1,
      committedRev: get().committedRev + 1,
      tool: 'select',
    });
  },

  loadSample: () => {
    const doc = createSampleDocument();
    set({
      doc,
      past: [],
      future: [],
      batchSnapshot: null,
      selection: [],
      editing: null,
      contextMenu: null,
      fitRequest: get().fitRequest + 1,
      committedRev: get().committedRev + 1,
      tool: 'select',
    });
  },

  undo: () => {
    if (get().batchSnapshot) {
      get().cancelBatch();
      return;
    }
    const { past, future, doc } = get();
    if (!past.length) return;
    const prev = past[past.length - 1];
    set({
      doc: prev,
      past: past.slice(0, -1),
      future: [doc, ...future].slice(0, HISTORY_LIMIT),
      selection: pruneSelection(prev, get().selection),
      editing: null,
      contextMenu: null,
      committedRev: get().committedRev + 1,
    });
  },

  redo: () => {
    const { past, future, doc } = get();
    if (!future.length) return;
    const next = future[0];
    set({
      doc: next,
      past: [...past, doc].slice(-HISTORY_LIMIT),
      future: future.slice(1),
      selection: pruneSelection(next, get().selection),
      editing: null,
      contextMenu: null,
      committedRev: get().committedRev + 1,
    });
  },

  beginBatch: () => {
    if (get().batchSnapshot) return;
    set({ batchSnapshot: get().doc });
  },

  endBatch: () => {
    const { batchSnapshot, doc, past } = get();
    if (!batchSnapshot) return;
    if (batchSnapshot === doc) {
      set({ batchSnapshot: null });
      return;
    }
    const undoDoc = batchSnapshot;
    set({
      batchSnapshot: null,
      past: [...past, undoDoc].slice(-HISTORY_LIMIT),
      future: [],
      committedRev: get().committedRev + 1,
    });
  },

  cancelBatch: () => {
    const snapshot = get().batchSnapshot;
    if (!snapshot) return;
    set({
      doc: snapshot,
      batchSnapshot: null,
      selection: pruneSelection(snapshot, get().selection),
      editing: null,
    });
  },

  mutate: (updater, opts = {}) => {
    const { doc, batchSnapshot, past } = get();
    const nextRaw = updater(doc);
    if (!nextRaw || nextRaw === doc) return false;
    const next = touch(nextRaw);
    if (batchSnapshot) {
      set({ doc: next });
      return true;
    }
    if (opts.history === false) {
      set({ doc: next, committedRev: get().committedRev + 1 });
    } else {
      set({
        doc: next,
        past: [...past, doc].slice(-HISTORY_LIMIT),
        future: [],
        committedRev: get().committedRev + 1,
      });
    }
    return true;
  },

  addItems: (items, opts = {}) => {
    if (!items.length) return [];
    const ids = items.map((i) => i.id);
    get().mutate((doc) => {
      const next = { ...doc, items: opts.atBottom ? [...items, ...doc.items] : [...doc.items, ...items] };
      return next;
    }, { history: opts.history !== false });
    if (opts.select !== false) set({ selection: ids });
    return ids;
  },

  addAssetAt: (assetKey, point, opts = {}) => {
    const asset = getAsset(assetKey);
    if (!asset) return null;
    const scale = opts.scale ?? 1;
    const w = asset.w * scale;
    const h = asset.h * scale;
    const x = opts.centered === false ? point.x : point.x - w / 2;
    const y = opts.centered === false ? point.y : point.y - h / 2;
    const item = createImageItem(assetKey, { x, y, w, h });
    const ids = get().addItems([item], { select: opts.select !== false, history: true });
    get().addRecentAsset(assetKey);
    return ids[0] || null;
  },

  addPresetAt: (presetId, point, opts = {}) => {
    const custom = get().customPresets.find((p) => p.id === presetId);
    if (custom) {
      if (!custom.items.length) return null;
      const scale = opts.scale ?? 1;
      const groupId = opts.grouped === false ? null : uid('grp');
      const originX = opts.centered === false ? point.x : point.x - (custom.w * scale) / 2;
      const originY = opts.centered === false ? point.y : point.y - (custom.h * scale) / 2;
      const items = custom.items.map((item) => scalePresetTemplate(item, scale, originX, originY, groupId));
      get().addItems(items, { select: true });
      return items.map((i) => i.id);
    }
    const preset = getPreset(presetId);
    if (!preset) return null;
    const scale = opts.scale ?? 1;
    const groupId = opts.grouped === false ? null : uid('grp');
    const items = buildPresetItems(presetId, point.x, point.y, scale, groupId);
    if (!items) return null;
    const centeredItems = items.map((item) => moveItemBy(item, -(preset.w * scale) / 2, -(preset.h * scale) / 2));
    if (opts.centered === false) {
      get().addItems(items, { select: true });
      return items.map((i) => i.id);
    }
    get().addItems(centeredItems, { select: true });
    return centeredItems.map((i) => i.id);
  },

  addTextAt: (point, text = '文字', opts = {}) => {
    const width = opts.width ?? 240;
    const fontSize = opts.fontSize ?? 16;
    const x = opts.centered === false ? point.x : point.x - width / 2;
    const item = createTextItem(text, x, point.y, { width, fontSize, align: opts.centered === false ? 'left' : 'center' });
    get().addItems([item], { select: true });
    if (opts.edit !== false) set({ editing: { id: item.id, kind: 'text' }, labelEditSeed: get().labelEditSeed + 1 });
    return item.id;
  },

  addShape: (kind, x, y, w, h) => {
    const item = createShapeItem(kind, x, y, Math.max(8, w), Math.max(8, h), {
      fill: kind === 'rect' ? '#ffffff' : '#f8fafc',
    });
    get().addItems([item], { select: true });
    return item.id;
  },

  addLine: (x1, y1, x2, y2, arrow = false) => {
    const item = createLineItem(x1, y1, x2, y2, { arrowEnd: arrow, arrowStart: false });
    get().addItems([item], { select: true });
    return item.id;
  },

  updateItems: (changes, opts = {}) => {
    if (!changes.length) return;
    get().mutate((doc) => {
      const byId = new Map(changes.map((c) => [c.id, c]));
      let changed = false;
      const items = doc.items.map((item) => {
        const change = byId.get(item.id);
        if (!change) return item;
        const patch: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(change)) {
          if (key === 'id' || value === undefined) continue;
          patch[key] = value;
        }
        const merged: Record<string, unknown> = { ...item, ...patch };
        if (patch.label && typeof patch.label === 'object') {
          merged.label = { ...item.label, ...(patch.label as object) };
        }
        if (typeof patch.asset === 'string') {
          const asset = getAsset(patch.asset);
          if (asset) {
            merged.title = typeof patch.title === 'string' ? patch.title : asset.title;
            merged.src = undefined;
          }
        }
        const normalized = normalizeItem(merged);
        if (!normalized) return item;
        if (normalized.type === 'text') {
          merged.type = 'text';
        }
        changed = true;
        return normalized;
      });
      if (!changed) return doc;
      return { ...doc, items };
    }, { history: opts.history !== false });
  },

  removeItems: (ids, opts = {}) => {
    const idSet = new Set(ids);
    get().mutate((doc) => {
      const items = doc.items.filter((item) => !idSet.has(item.id) || (item.locked && !opts.force));
      if (items.length === doc.items.length) return doc;
      return { ...doc, items };
    });
    const state = get();
    const remaining = new Set(state.doc.items.map((i) => i.id));
    const selection = state.selection.filter((id) => remaining.has(id));
    if (selection.length !== state.selection.length) set({ selection });
  },

  deleteSelection: () => {
    get().removeItems(get().selection, { force: false });
    set({ selection: [] });
  },

  duplicateItems: (ids, opts = {}) => {
    const doc = get().doc;
    const selected = doc.items.filter((i) => ids.includes(i.id));
    if (!selected.length) return [];
    const clones = remapClones(cloneItemsForClipboard(selected), opts.dx ?? 16, opts.dy ?? 16);
    get().addItems(clones, { select: opts.select !== false });
    return clones.map((c) => c.id);
  },

  duplicateSelection: () => {
    get().duplicateItems(get().selection);
  },

  copySelection: async () => {
    const doc = get().doc;
    const items = doc.items.filter((i) => get().selection.includes(i.id));
    if (!items.length) return;
    const clones = cloneItemsForClipboard(items);
    set({ clipboard: clones, clipboardReady: true, pasteCount: 0 });
    const payload = JSON.stringify({ stageplot: 'items', version: 1, items: clones });
    try {
      await navigator.clipboard.writeText(payload);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = payload;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        /* ignore */
      }
    }
    get().showToast(`已复制 ${items.length} 个对象`, { tone: 'success' });
  },

  cutSelection: async () => {
    await get().copySelection();
    const ids = get().selection.filter((id) => {
      const item = get().doc.items.find((i) => i.id === id);
      return item && !item.locked;
    });
    get().removeItems(ids);
    set({ selection: [] });
  },

  pasteInternal: (point = null) => {
    const { clipboard } = get();
    if (!clipboard.length) return [];
    const offset = 16 + (get().pasteCount % 8) * 12;
    let clones = remapClones(clipboard, offset, offset);
    if (point) {
      const bounds = getItemsBounds(clones);
      if (bounds) clones = clones.map((item) => moveItemBy(item, point.x - bounds.x, point.y - bounds.y));
    }
    set({ pasteCount: get().pasteCount + 1 });
    get().addItems(clones, { select: true });
    return clones.map((c) => c.id);
  },

  pasteFromSystem: async (point = null) => {
    if (get().clipboard.length) {
      get().pasteInternal(point);
      return true;
    }
    try {
      const text = await navigator.clipboard.readText();
      const items = parseClipboardItems(text);
      if (!items || !items.length) return false;
      set({ clipboard: cloneItemsForClipboard(items), clipboardReady: true, pasteCount: 0 });
      get().pasteInternal(point);
      return true;
    } catch {
      return false;
    }
  },

  groupItems: (ids) => {
    const doc = get().doc;
    const selected = doc.items.filter((i) => ids.includes(i.id));
    if (selected.length < 2) return null;
    const groupId = uid('grp');
    get().mutate((d) => ({
      ...d,
      items: d.items.map((item) => (ids.includes(item.id) ? { ...item, groupId } : item)),
    }));
    get().showToast('已组合', { tone: 'success' });
    return groupId;
  },

  ungroupItems: (ids) => {
    const doc = get().doc;
    const groups = new Set<string>();
    for (const item of doc.items) {
      if (ids.includes(item.id) && item.groupId) groups.add(item.groupId);
    }
    if (!groups.size) return;
    get().mutate((d) => ({
      ...d,
      items: d.items.map((item) => (item.groupId && groups.has(item.groupId) ? { ...item, groupId: null } : item)),
    }));
    get().showToast('已取消组合', { tone: 'success' });
  },

  groupSelection: () => {
    get().groupItems(get().selection);
  },

  ungroupSelection: () => {
    get().ungroupItems(get().selection);
  },

  alignSelection: (mode, relativeTo = 'selection') => {
    const { selection } = get();
    if (!selection.length) return;
    get().mutate((doc) => ({
      ...doc,
      items: applyAlign(doc.items, selection, mode, relativeTo, doc.page),
    }));
  },

  distributeSelection: (axis) => {
    const { selection } = get();
    if (selection.length < 3) return;
    get().mutate((doc) => ({
      ...doc,
      items: applyDistribute(doc.items, selection, axis),
    }));
  },

  orderSelection: (mode) => {
    const { selection } = get();
    if (!selection.length) return;
    get().mutate((doc) => ({ ...doc, items: reorderItems(doc.items, selection, mode) }));
  },

  lockItems: (ids, locked) => {
    get().updateItems(ids.map((id) => ({ id, locked })));
  },

  setVisibleItems: (ids, visible) => {
    get().updateItems(ids.map((id) => ({ id, visible })));
  },

  setPage: (patch) => {
    get().mutate((doc) => ({
      ...doc,
      page: {
        width: round(clamp(patch.width ?? doc.page.width, 100, 8000)),
        height: round(clamp(patch.height ?? doc.page.height, 100, 8000)),
        background: patch.background ?? doc.page.background,
      },
    }));
  },

  setGrid: (patch) => {
    get().mutate((doc) => ({
      ...doc,
      grid: {
        visible: patch.visible ?? doc.grid.visible,
        size: clamp(patch.size ?? doc.grid.size, 1, 500),
        snap: patch.snap ?? doc.grid.snap,
      },
    }), { history: false });
  },

  applyPagePreset: (id) => {
    const preset = PAGE_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    get().setPage({ width: preset.width, height: preset.height });
    get().requestFit();
  },

  setDocName: (name) => {
    const clean = name.slice(0, 120);
    get().mutate((doc) => (doc.name === clean ? doc : { ...doc, name: clean }), { history: false });
  },

  setSelection: (ids, opts = {}) => {
    const doc = get().doc;
    let next = [...new Set(ids)].filter((id) => doc.items.some((i) => i.id === id));
    if (opts.expandGroups) next = expandGroupIds(doc.items, next);
    set({ selection: next });
  },

  selectWithMode: (id, mode, opts = {}) => {
    const doc = get().doc;
    const item = doc.items.find((i) => i.id === id);
    if (!item) {
      if (mode === 'replace') set({ selection: [] });
      return;
    }
    const groupMembers = item.groupId
      ? doc.items.filter((i) => i.groupId === item.groupId).map((i) => i.id)
      : [item.id];
    const targetIds = opts.expandGroups === false ? [item.id] : groupMembers;
    let selection = get().selection;
    const allSelected = targetIds.every((tid) => selection.includes(tid));
    if (mode === 'replace') {
      selection = targetIds;
    } else if (mode === 'add') {
      selection = [...new Set([...selection, ...targetIds])];
    } else {
      if (allSelected) {
        selection = selection.filter((sid) => !targetIds.includes(sid));
      } else {
        selection = [...new Set([...selection, ...targetIds])];
      }
    }
    set({ selection: pruneSelection(doc, selection) });
  },

  selectAll: () => {
    const doc = get().doc;
    set({ selection: doc.items.filter((i) => i.visible).map((i) => i.id) });
  },

  clearSelection: () => set({ selection: [] }),

  setTool: (tool) => set({ tool, editing: null, contextMenu: null }),

  setView: (view) => set({ view }),

  setViewport: (w, h) => set({ viewport: { w, h } }),

  fitView: (padding = 48) => {
    const { viewport, doc } = get();
    if (viewport.w < 20 || viewport.h < 20) return;
    const p = Math.min(padding, Math.min(viewport.w, viewport.h) / 4);
    const zoom = clamp(
      Math.min((viewport.w - p * 2) / doc.page.width, (viewport.h - p * 2) / doc.page.height),
      0.05,
      4,
    );
    set({
      view: {
        x: (viewport.w - doc.page.width * zoom) / 2,
        y: (viewport.h - doc.page.height * zoom) / 2,
        zoom,
      },
    });
  },

  requestFit: () => set({ fitRequest: get().fitRequest + 1 }),

  zoomTo: (zoom, anchor) => {
    const { view, viewport } = get();
    const z = clamp(zoom, 0.05, 8);
    const a = anchor || { x: viewport.w / 2, y: viewport.h / 2 };
    const wx = (a.x - view.x) / view.zoom;
    const wy = (a.y - view.y) / view.zoom;
    set({ view: { x: a.x - wx * z, y: a.y - wy * z, zoom: z } });
  },

  zoomBy: (factor, anchor) => {
    get().zoomTo(get().view.zoom * factor, anchor);
  },

  panBy: (dx, dy) => {
    const v = get().view;
    set({ view: { ...v, x: v.x + dx, y: v.y + dy } });
  },

  actualSize: () => {
    get().zoomTo(1);
  },

  setLeftTab: (tab) => set({ leftTab: tab }),

  setMobileSheet: (sheet) => set({ mobileSheet: sheet }),

  setRightOpen: (open) => set({ rightOpen: open }),

  setAssetQuery: (q) => set({ assetQuery: q }),

  setAssetCategory: (id) => set({ assetCategory: id }),

  toggleCategory: (id) => {
    const next = { ...get().categoryOpen, [id]: !get().categoryOpen[id] };
    set({ categoryOpen: next });
    saveCategoryOpen(next);
  },

  hydrateLibrary: async () => {
    try {
      const library = await loadLibrary();
      registerCustomAssets(library.assets);
      const customAssets: Record<string, UploadedAsset> = {};
      for (const asset of library.assets) customAssets[asset.key] = asset;
      set({
        customAssets,
        customPresets: library.presets,
        libraryReady: true,
        libraryRev: get().libraryRev + 1,
      });
    } catch (error) {
      set({ libraryReady: true, libraryRev: get().libraryRev + 1 });
      get().showToast(
        `本地素材库不可用：${error instanceof Error ? error.message : String(error)}`,
        { tone: 'error', duration: 5000 },
      );
    }
  },

  importAssets: async (files, opts = {}) => {
    const list = Array.from(files).filter(Boolean).slice(0, MAX_UPLOAD_FILES);
    if (!list.length) return [];
    const created: UploadedAsset[] = [];
    const errors: string[] = [];
    for (const file of list) {
      try {
        const asset = await readUploadFile(file);
        await putCustomAsset(asset);
        registerCustomAsset(asset);
        created.push(asset);
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error));
      }
    }
    if (created.length) {
      const customAssets = { ...get().customAssets };
      for (const asset of created) customAssets[asset.key] = asset;
      set({ customAssets, libraryRev: get().libraryRev + 1 });
      if (opts.point) {
        const point = opts.point;
        const items = created.map((asset, index) => {
          const cols = Math.min(4, created.length);
          const dx = (index % cols) * 28;
          const dy = Math.floor(index / cols) * 28;
          return createImageItem(asset.key, {
            x: point.x - asset.w / 2 + dx,
            y: point.y - asset.h / 2 + dy,
          });
        });
        get().addItems(items, { select: true });
        for (const asset of created) get().addRecentAsset(asset.key);
      }
      get().showToast(
        created.length === 1 ? `已上传素材「${created[0].title}」` : `已上传 ${created.length} 个素材`,
        { tone: 'success' },
      );
    }
    if (errors.length) {
      get().showToast(
        errors.length === 1 ? errors[0] : `${errors.length} 个文件未上传：${errors[0]}`,
        { tone: 'error', duration: 6000 },
      );
    }
    return created;
  },

  deleteCustomAsset: async (key) => {
    if (!get().customAssets[key]) return false;
    try {
      await removeCustomAsset(key);
    } catch (error) {
      get().showToast(`删除失败：${error instanceof Error ? error.message : String(error)}`, { tone: 'error' });
      return false;
    }
    unregisterCustomAsset(key);
    const customAssets = { ...get().customAssets };
    delete customAssets[key];
    const recentAssets = get().recentAssets.filter((k) => k !== key);
    set({ customAssets, recentAssets, libraryRev: get().libraryRev + 1 });
    saveRecent(recentAssets);
    get().showToast('已删除自定义素材', { tone: 'success' });
    return true;
  },

  saveSelectionAsPreset: async (name) => {
    const { doc, selection } = get();
    const selected = doc.items.filter((item) => item.visible && (selection.length ? selection.includes(item.id) : true));
    if (!selected.length) {
      get().showToast('没有可保存的对象', { tone: 'error' });
      return null;
    }
    const bounds = getItemsBounds(selected);
    if (!bounds) return null;
    const templates = selected.map((item) => {
      const clone = cloneItem(item);
      clone.id = uid(clone.type.slice(0, 3));
      clone.groupId = null;
      clone.locked = false;
      clone.visible = true;
      return moveItemBy(clone, -bounds.x, -bounds.y);
    });
    let preview = '';
    try {
      preview = await renderPresetPreview(templates, bounds.w, bounds.h);
    } catch {
      /* preview is optional */
    }
    const preset: SavedPreset = {
      id: uid('preset'),
      name: (name.trim() || '未命名预设').slice(0, 40),
      w: Math.max(1, round(bounds.w)),
      h: Math.max(1, round(bounds.h)),
      preview,
      items: templates,
      createdAt: new Date().toISOString(),
    };
    try {
      await putCustomPreset(preset);
    } catch (error) {
      get().showToast(
        `保存预设失败：${error instanceof Error ? error.message : String(error)}`,
        { tone: 'error', duration: 5000 },
      );
      return null;
    }
    set({ customPresets: [preset, ...get().customPresets], presetDialogOpen: false });
    get().showToast(`已保存预设「${preset.name}」`, { tone: 'success' });
    return preset;
  },

  deleteCustomPreset: async (id) => {
    try {
      await removeCustomPreset(id);
    } catch (error) {
      get().showToast(`删除失败：${error instanceof Error ? error.message : String(error)}`, { tone: 'error' });
      return false;
    }
    set({ customPresets: get().customPresets.filter((p) => p.id !== id) });
    get().showToast('已删除自定义预设', { tone: 'success' });
    return true;
  },

  openPresetDialog: () => set({ presetDialogOpen: true, mobileSheet: null, contextMenu: null }),

  closePresetDialog: () => set({ presetDialogOpen: false }),

  addRecentAsset: (key) => {
    if (!getAsset(key)) return;
    const next = [key, ...get().recentAssets.filter((k) => k !== key)].slice(0, 16);
    set({ recentAssets: next });
    saveRecent(next);
  },

  startEditing: (id, kind) => {
    set({
      selection: expandGroupIds(get().doc.items, [id]),
      editing: { id, kind },
      labelEditSeed: get().labelEditSeed + 1,
      contextMenu: null,
    });
  },

  stopEditing: () => set({ editing: null }),

  setContextMenu: (menu) => set({ contextMenu: menu }),

  openExport: (tab = 'png') => set({ exportOpen: true, exportTab: tab, mobileSheet: null, contextMenu: null }),

  closeExport: () => set({ exportOpen: false }),

  openAgent: () => set({ agentOpen: true, mobileSheet: null, contextMenu: null }),

  closeAgent: () => set({ agentOpen: false }),

  openHelp: (tab = 'shortcuts') => set({ helpOpen: true, helpTab: tab, mobileSheet: null, contextMenu: null }),

  closeHelp: () => set({ helpOpen: false }),

  confirm: (state) => set({ confirmState: state, contextMenu: null, mobileSheet: null }),

  closeConfirm: () => set({ confirmState: null }),

  showToast: (message, opts = {}) => {
    const id = ++toastSeq;
    set({ toast: { id, message, tone: opts.tone || 'info' } });
    setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null });
    }, opts.duration ?? 2800);
  },

  clearToast: (id) => {
    if (id === undefined || get().toast?.id === id) set({ toast: null });
  },

  setSpaceDown: (down) => set({ spaceDown: down }),
}));


export function parseClipboardItems(text: string): Item[] | null {
  try {
    const parsed = JSON.parse(text);
    const rawItems = Array.isArray(parsed) ? parsed : parsed?.items;
    if (!Array.isArray(rawItems) || !rawItems.length) return null;
    const items = rawItems.map((raw) => normalizeItem(raw)).filter((i): i is Item => !!i);
    return items.length ? items : null;
  } catch {
    return null;
  }
}

export function getSelectedItems(state: EditorState): Item[] {
  const set = new Set(state.selection);
  return state.doc.items.filter((i) => set.has(i.id));
}

export function selectionBounds(state: EditorState): { x: number; y: number; w: number; h: number } | null {
  return getItemsBounds(getSelectedItems(state));
}

