import type {
  Item,
  LineItem,
  Point,
  Rect,
  ResizeHandle,
  SelectionFrame,
  Vec,
} from '../types';
import { measureText, wrapText } from './text';

export const DEG = Math.PI / 180;

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function round(v: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

export function uid(prefix = 'itm'): string {
  const rnd =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now().toString(36)}${rnd}`;
}

export function normalizeAngle(deg: number): number {
  let a = deg % 360;
  if (a < 0) a += 360;
  return round(a);
}

export function rotatePoint(p: Point, origin: Point, deg: number): Point {
  if (!deg) return { x: p.x, y: p.y };
  const rad = deg * DEG;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  return {
    x: origin.x + dx * cos - dy * sin,
    y: origin.y + dx * sin + dy * cos,
  };
}

export function itemCenter(item: Item): Point {
  if (item.type === 'line') {
    return { x: (item.x1 + item.x2) / 2, y: (item.y1 + item.y2) / 2 };
  }
  return { x: item.x + item.w / 2, y: item.y + item.h / 2 };
}

export function lineBounds(item: LineItem): Rect {
  return {
    x: Math.min(item.x1, item.x2),
    y: Math.min(item.y1, item.y2),
    w: Math.abs(item.x2 - item.x1),
    h: Math.abs(item.y2 - item.y1),
  };
}

export function getItemBounds(item: Item): Rect {
  if (item.type === 'line') return lineBounds(item);
  if (!item.rotation) {
    return { x: item.x, y: item.y, w: item.w, h: item.h };
  }
  const c = itemCenter(item);
  const pts = [
    { x: item.x, y: item.y },
    { x: item.x + item.w, y: item.y },
    { x: item.x + item.w, y: item.y + item.h },
    { x: item.x, y: item.y + item.h },
  ].map((p) => rotatePoint(p, c, item.rotation));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY };
}

export function unionRects(rects: Rect[]): Rect | null {
  if (!rects.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function getItemsBounds(items: Item[]): Rect | null {
  return unionRects(items.map(getItemBounds));
}

export function getSelectionFrame(items: Item[]): SelectionFrame | null {
  if (!items.length) return null;
  if (items.length === 1) {
    const item = items[0];
    if (item.type === 'line') {
      const b = lineBounds(item);
      return {
        x: b.x,
        y: b.y,
        w: b.w,
        h: b.h,
        rotation: 0,
        center: { x: b.x + b.w / 2, y: b.y + b.h / 2 },
      };
    }
    return {
      x: item.x,
      y: item.y,
      w: item.w,
      h: item.h,
      rotation: item.rotation,
      center: itemCenter(item),
    };
  }
  const b = getItemsBounds(items);
  if (!b) return null;
  return {
    ...b,
    rotation: 0,
    center: { x: b.x + b.w / 2, y: b.y + b.h / 2 },
  };
}

export function getItemCorners(item: Item): Point[] {
  if (item.type === 'line') {
    const b = lineBounds(item);
    return [
      { x: b.x, y: b.y },
      { x: b.x + b.w, y: b.y },
      { x: b.x + b.w, y: b.y + b.h },
      { x: b.x, y: b.y + b.h },
    ];
  }
  const c = itemCenter(item);
  return [
    { x: item.x, y: item.y },
    { x: item.x + item.w, y: item.y },
    { x: item.x + item.w, y: item.y + item.h },
    { x: item.x, y: item.y + item.h },
  ].map((p) => rotatePoint(p, c, item.rotation));
}

export function pointInRect(p: Point, r: Rect): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (!len2) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = clamp(t, 0, 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function hitTestItem(item: Item, p: Point, toleranceWorld = 0): boolean {
  if (!item.visible) return false;
  if (item.type === 'line') {
    const tol = toleranceWorld + Math.max(6, item.strokeWidth / 2 + 3);
    return distanceToSegment(p, { x: item.x1, y: item.y1 }, { x: item.x2, y: item.y2 }) <= tol;
  }
  const c = itemCenter(item);
  const local = rotatePoint(p, c, -item.rotation);
  const tol = toleranceWorld;
  return (
    local.x >= item.x - tol &&
    local.x <= item.x + item.w + tol &&
    local.y >= item.y - tol &&
    local.y <= item.y + item.h + tol
  );
}

export function hitTestItems(items: Item[], p: Point, toleranceWorld = 0): Item | null {
  for (let i = items.length - 1; i >= 0; i--) {
    if (hitTestItem(items[i], p, toleranceWorld)) return items[i];
  }
  return null;
}

export function intersectsRect(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function rectFromPoints(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(b.x - a.x),
    h: Math.abs(b.y - a.y),
  };
}

export function moveItemBy(item: Item, dx: number, dy: number): Item {
  if (item.type === 'line') {
    return { ...item, x1: round(item.x1 + dx), y1: round(item.y1 + dy), x2: round(item.x2 + dx), y2: round(item.y2 + dy) };
  }
  return { ...item, x: round(item.x + dx), y: round(item.y + dy) };
}

const MIN_SIZE = 4;

export function resizeItemFromHandle(
  item: Item,
  handle: ResizeHandle,
  pointer: Point,
  keepAspect: boolean,
): Item {
  if (item.type === 'line') {
    return item;
  }
  const ow = item.w;
  const oh = item.h;
  const minW = item.type === 'text' ? 24 : MIN_SIZE;
  const minH = item.type === 'text' ? 8 : MIN_SIZE;
  const center = itemCenter(item);
  const localPointer = rotatePoint(pointer, center, -item.rotation);
  const lx = localPointer.x - item.x;
  const ly = localPointer.y - item.y;

  let l = 0;
  let t = 0;
  let r = ow;
  let b = oh;
  if (handle.includes('w')) l = Math.min(lx, r - minW);
  if (handle.includes('e')) r = Math.max(lx, l + minW);
  if (handle.includes('n')) t = Math.min(ly, b - minH);
  if (handle.includes('s')) b = Math.max(ly, t + minH);

  if (keepAspect && handle.length === 2 && ow > 0 && oh > 0) {
    let nw = r - l;
    let nh = b - t;
    const scale = Math.max(nw / ow, nh / oh);
    nw = Math.max(minW, ow * scale);
    nh = Math.max(minH, oh * scale);
    if (handle.includes('w')) {
      l = ow - nw;
      r = ow;
    } else {
      l = 0;
      r = nw;
    }
    if (handle.includes('n')) {
      t = oh - nh;
      b = oh;
    } else {
      t = 0;
      b = nh;
    }
  }

  const nw = r - l;
  const nh = b - t;
  const localCenter = { x: item.x + (l + r) / 2, y: item.y + (t + b) / 2 };
  const worldCenter = rotatePoint(localCenter, center, item.rotation);
  return {
    ...item,
    x: round(worldCenter.x - nw / 2),
    y: round(worldCenter.y - nh / 2),
    w: round(nw),
    h: round(nh),
  };
}

export interface SelectionUnit {
  ids: string[];
  groupId: string | null;
  bounds: Rect;
}

export function getSelectionUnits(items: Item[], ids: string[]): SelectionUnit[] {
  const set = new Set(ids);
  const selected = items.filter((i) => set.has(i.id));
  const units: SelectionUnit[] = [];
  const groups = new Map<string, Item[]>();
  for (const item of selected) {
    if (item.groupId) {
      if (!groups.has(item.groupId)) groups.set(item.groupId, []);
      (groups.get(item.groupId) as Item[]).push(item);
    }
  }
  const usedGroups = new Set<string>();
  for (const item of selected) {
    if (item.groupId) {
      if (usedGroups.has(item.groupId)) continue;
      usedGroups.add(item.groupId);
      const members = groups.get(item.groupId) || [item];
      const b = unionRects(members.map(getItemBounds));
      if (b) units.push({ ids: members.map((m) => m.id), groupId: item.groupId, bounds: b });
    } else {
      const b = getItemBounds(item);
      units.push({ ids: [item.id], groupId: null, bounds: b });
    }
  }
  return units;
}

export function applyAlign(
  items: Item[],
  ids: string[],
  mode: 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom',
  relativeTo: 'selection' | 'page',
  page: { width: number; height: number },
): Item[] {
  const set = new Set(ids);
  const selected = items.filter((i) => set.has(i.id) && i.visible);
  if (!selected.length) return items;
  const units = getSelectionUnits(items, selected.map((i) => i.id));
  if (!units.length) return items;
  const reference =
    relativeTo === 'page'
      ? { x: 0, y: 0, w: page.width, h: page.height }
      : unionRects(units.map((u) => u.bounds));
  if (!reference) return items;
  const offsets = new Map<string, Vec>();
  for (const unit of units) {
    let dx = 0;
    let dy = 0;
    const b = unit.bounds;
    switch (mode) {
      case 'left':
        dx = reference.x - b.x;
        break;
      case 'hcenter':
        dx = reference.x + reference.w / 2 - (b.x + b.w / 2);
        break;
      case 'right':
        dx = reference.x + reference.w - (b.x + b.w);
        break;
      case 'top':
        dy = reference.y - b.y;
        break;
      case 'vcenter':
        dy = reference.y + reference.h / 2 - (b.y + b.h / 2);
        break;
      case 'bottom':
        dy = reference.y + reference.h - (b.y + b.h);
        break;
    }
    for (const id of unit.ids) offsets.set(id, { x: dx, y: dy });
  }
  return items.map((item) => {
    const off = offsets.get(item.id);
    if (!off || item.locked) return item;
    return moveItemBy(item, off.x, off.y);
  });
}

export function applyDistribute(
  items: Item[],
  ids: string[],
  axis: 'h' | 'v',
): Item[] {
  const set = new Set(ids);
  const selected = items.filter((i) => set.has(i.id) && i.visible);
  if (selected.length < 3) return items;
  const units = getSelectionUnits(items, selected.map((i) => i.id));
  if (units.length < 3) return items;
  const sorted = [...units].sort((a, b) =>
    axis === 'h'
      ? a.bounds.x + a.bounds.w / 2 - (b.bounds.x + b.bounds.w / 2)
      : a.bounds.y + a.bounds.h / 2 - (b.bounds.y + b.bounds.h / 2),
  );
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const totalSize = sorted.reduce((sum, u) => sum + (axis === 'h' ? u.bounds.w : u.bounds.h), 0);
  const span = axis === 'h'
    ? last.bounds.x + last.bounds.w - first.bounds.x
    : last.bounds.y + last.bounds.h - first.bounds.y;
  const gap = (span - totalSize) / (sorted.length - 1);
  const offsets = new Map<string, Vec>();
  let cursor = axis === 'h' ? first.bounds.x : first.bounds.y;
  for (const unit of sorted) {
    const current = axis === 'h' ? unit.bounds.x : unit.bounds.y;
    const delta = cursor - current;
    for (const id of unit.ids) offsets.set(id, axis === 'h' ? { x: delta, y: 0 } : { x: 0, y: delta });
    cursor += (axis === 'h' ? unit.bounds.w : unit.bounds.h) + gap;
  }
  return items.map((item) => {
    const off = offsets.get(item.id);
    if (!off || item.locked) return item;
    return moveItemBy(item, off.x, off.y);
  });
}

export function scaleItemsInBounds(
  items: Item[],
  ids: string[],
  from: Rect,
  to: Rect,
): Item[] {
  const set = new Set(ids);
  const sx = from.w === 0 ? 1 : to.w / from.w;
  const sy = from.h === 0 ? 1 : to.h / from.h;
  // Scalar properties (stroke, corner radius, font size, label size) follow a
  // single factor so multi-item scaling never distorts each item on its own.
  const scalar = Math.sqrt(Math.max(0.0001, sx * sy));
  return items.map((item) => {
    if (!set.has(item.id) || item.locked) return item;
    const label = { ...item.label, size: Math.max(4, round(item.label.size * scalar)) };
    if (item.type === 'line') {
      return {
        ...item,
        x1: round(to.x + (item.x1 - from.x) * sx),
        y1: round(to.y + (item.y1 - from.y) * sy),
        x2: round(to.x + (item.x2 - from.x) * sx),
        y2: round(to.y + (item.y2 - from.y) * sy),
        strokeWidth: Math.max(0, round(item.strokeWidth * scalar)),
        label,
      };
    }
    const next = {
      ...item,
      x: round(to.x + (item.x - from.x) * sx),
      y: round(to.y + (item.y - from.y) * sy),
      w: round(Math.max(1, item.w * sx)),
      h: round(Math.max(1, item.h * sy)),
      label,
    };
    if (next.type === 'text') {
      return { ...next, fontSize: Math.max(4, round(next.fontSize * scalar, 1)) };
    }
    if (next.type === 'rect' || next.type === 'ellipse') {
      return {
        ...next,
        strokeWidth: Math.max(0, round(next.strokeWidth * scalar)),
        radius: Math.max(0, round(next.radius * scalar)),
      };
    }
    return next;
  });
}

export function rotateItemsAround(
  items: Item[],
  ids: string[],
  center: Point,
  delta: number,
  snapAngle = false,
): Item[] {
  const set = new Set(ids);
  const effectiveDelta = snapAngle ? Math.round(delta / 15) * 15 : delta;
  return items.map((item) => {
    if (!set.has(item.id) || item.locked) return item;
    if (item.type === 'line') {
      const a = rotatePoint({ x: item.x1, y: item.y1 }, center, effectiveDelta);
      const b = rotatePoint({ x: item.x2, y: item.y2 }, center, effectiveDelta);
      return { ...item, x1: round(a.x), y1: round(a.y), x2: round(b.x), y2: round(b.y) };
    }
    const c = itemCenter(item);
    const nc = rotatePoint(c, center, effectiveDelta);
    const angle = snapAngle
      ? Math.round((item.rotation + effectiveDelta) / 15) * 15
      : item.rotation + effectiveDelta;
    return {
      ...item,
      x: round(nc.x - item.w / 2),
      y: round(nc.y - item.h / 2),
      rotation: normalizeAngle(angle),
    };
  });
}

export function itemLocalHandlePoint(item: Item, handle: ResizeHandle): Point {
  if (item.type === 'line') return { x: item.x1, y: item.y1 };
  const lx = handle.includes('w') ? 0 : handle.includes('e') ? item.w : item.w / 2;
  const ly = handle.includes('n') ? 0 : handle.includes('s') ? item.h : item.h / 2;
  const p = { x: item.x + lx, y: item.y + ly };
  return rotatePoint(p, itemCenter(item), item.rotation);
}

export const HANDLES: ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

export function labelBBox(item: Item, gap = 4): Rect | null {
  if (item.type === 'text') return null;
  const label = item.label;
  if (!label.text.trim() || label.pos === 'none') return null;
  const maxW = Math.max(item.type === 'line' ? 120 : item.w, 90);
  const lines = wrapText(label.text, maxW, label.size, label.bold);
  if (!lines.length) return null;
  const lineHeight = label.size * 1.25;
  const textW = Math.max(...lines.map((l) => measureText(l, label.size, label.bold)), 10);
  const textH = lines.length * lineHeight;
  let x: number;
  let y: number;
  if (item.type === 'line') {
    const b = lineBounds(item);
    x = b.x + b.w / 2 - textW / 2;
    y = b.y + b.h + gap;
  } else {
    x = item.x + item.w / 2 - textW / 2;
    if (label.pos === 'bottom') y = item.y + item.h + gap;
    else if (label.pos === 'top') y = item.y - gap - textH;
    else y = item.y + item.h / 2 - textH / 2;
  }
  const rect = { x, y, w: textW, h: textH };
  if (item.type !== 'line' && item.rotation) {
    const c = itemCenter(item);
    const pts = [
      { x: rect.x, y: rect.y },
      { x: rect.x + rect.w, y: rect.y },
      { x: rect.x + rect.w, y: rect.y + rect.h },
      { x: rect.x, y: rect.y + rect.h },
    ].map((p) => rotatePoint(p, c, item.rotation));
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return {
      x: Math.min(...xs),
      y: Math.min(...ys),
      w: Math.max(...xs) - Math.min(...xs),
      h: Math.max(...ys) - Math.min(...ys),
    };
  }
  return rect;
}

export function getContentBounds(items: Item[], includeLabels = true): Rect | null {
  const rects: Rect[] = [];
  for (const item of items) {
    if (!item.visible) continue;
    rects.push(getItemBounds(item));
    if (includeLabels) {
      const lb = labelBBox(item);
      if (lb) rects.push(lb);
    }
  }
  return unionRects(rects);
}

export interface SnapResult {
  dx: number;
  dy: number;
  guides: { v: number[]; h: number[] };
}

export function snapMove(
  bounds: Rect,
  targets: Rect[],
  page: { width: number; height: number },
  gridSize: number,
  threshold: number,
  useSnap: boolean,
  useGrid: boolean,
): SnapResult {
  const result: SnapResult = { dx: 0, dy: 0, guides: { v: [], h: [] } };
  if (!useSnap) return result;
  const xEdges = [bounds.x, bounds.x + bounds.w / 2, bounds.x + bounds.w];
  const yEdges = [bounds.y, bounds.y + bounds.h / 2, bounds.y + bounds.h];
  const xCandidates: number[] = [0, page.width / 2, page.width];
  const yCandidates: number[] = [0, page.height / 2, page.height];
  for (const t of targets) {
    xCandidates.push(t.x, t.x + t.w / 2, t.x + t.w);
    yCandidates.push(t.y, t.y + t.h / 2, t.y + t.h);
  }
  let bestX: { delta: number; target: number } | null = null;
  for (const candidate of xCandidates) {
    for (const edge of xEdges) {
      const delta = candidate - edge;
      if (Math.abs(delta) <= threshold && (!bestX || Math.abs(delta) < Math.abs(bestX.delta))) {
        bestX = { delta, target: candidate };
      }
    }
  }
  let bestY: { delta: number; target: number } | null = null;
  for (const candidate of yCandidates) {
    for (const edge of yEdges) {
      const delta = candidate - edge;
      if (Math.abs(delta) <= threshold && (!bestY || Math.abs(delta) < Math.abs(bestY.delta))) {
        bestY = { delta, target: candidate };
      }
    }
  }
  if (useGrid && gridSize > 0) {
    if (!bestX) {
      let best = Infinity;
      for (const edge of xEdges) {
        const delta = Math.round(edge / gridSize) * gridSize - edge;
        if (Math.abs(delta) < Math.abs(best)) best = delta;
      }
      if (Math.abs(best) <= threshold) result.dx = best;
    }
    if (!bestY) {
      let best = Infinity;
      for (const edge of yEdges) {
        const delta = Math.round(edge / gridSize) * gridSize - edge;
        if (Math.abs(delta) < Math.abs(best)) best = delta;
      }
      if (Math.abs(best) <= threshold) result.dy = best;
    }
  }
  if (bestX) {
    result.dx = bestX.delta;
    result.guides.v.push(bestX.target);
  }
  if (bestY) {
    result.dy = bestY.delta;
    result.guides.h.push(bestY.target);
  }
  return result;
}

export function snapPoint(p: Point, gridSize: number, useGrid: boolean): Point {
  if (!useGrid || gridSize <= 0) return p;
  return { x: round(Math.round(p.x / gridSize) * gridSize), y: round(Math.round(p.y / gridSize) * gridSize) };
}
