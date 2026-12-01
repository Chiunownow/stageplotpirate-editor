import { useEffect, useRef, useState } from 'react';
import type {
  Item,
  LineItem,
  Point,
  Rect,
  ResizeHandle,
  SelectionFrame,
  Tool,
  View,
} from '../types';
import { useEditor } from '../store';
import {
  clamp,
  getItemBounds,
  getItemsBounds,
  getSelectionFrame,
  hitTestItems,
  intersectsRect,
  labelBBox,
  moveItemBy,
  normalizeAngle,
  rectFromPoints,
  resizeItemFromHandle,
  rotateItemsAround,
  rotatePoint,
  scaleItemsInBounds,
  snapMove,
  snapPoint,
} from '../lib/geometry';
import { normalizeTextItem } from '../lib/doc';
import { useIsMobile } from '../lib/hooks';
import { SceneView } from './SceneView';
import { IconButton } from './ui';
import { Icon } from './Icons';

const HANDLE_CURSORS: Record<string, string> = {
  nw: 'nwse-resize',
  n: 'ns-resize',
  ne: 'nesw-resize',
  e: 'ew-resize',
  se: 'nwse-resize',
  s: 'ns-resize',
  sw: 'nesw-resize',
  w: 'ew-resize',
  rot: 'grab',
  p1: 'crosshair',
  p2: 'crosshair',
};

interface HandleInfo {
  key: string;
  world: Point;
  cursor: string;
}

interface FrameInfo {
  frame: SelectionFrame;
  handles: HandleInfo[];
  rotate: Point | null;
}

function frameHandles(items: Item[], zoom: number): FrameInfo | null {
  if (!items.length) return null;
  const frame = getSelectionFrame(items);
  if (!frame) return null;
  const single = items.length === 1 ? items[0] : null;
  if (single && single.type === 'line') {
    return {
      frame,
      handles: [
        { key: 'p1', world: { x: single.x1, y: single.y1 }, cursor: 'crosshair' },
        { key: 'p2', world: { x: single.x2, y: single.y2 }, cursor: 'crosshair' },
      ],
      rotate: null,
    };
  }
  const keys: ResizeHandle[] =
    single && single.type === 'text' ? ['w', 'e'] : ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  const handles: HandleInfo[] = keys.map((k) => {
    const lx = k.includes('e') ? frame.w : k.includes('w') ? 0 : frame.w / 2;
    const ly = k.includes('s') ? frame.h : k.includes('n') ? 0 : frame.h / 2;
    const world = rotatePoint({ x: frame.x + lx, y: frame.y + ly }, frame.center, frame.rotation);
    return { key: k, world, cursor: HANDLE_CURSORS[k] };
  });
  const rotate = rotatePoint(
    { x: frame.x + frame.w / 2, y: frame.y - 30 / Math.max(0.05, zoom) },
    frame.center,
    frame.rotation,
  );
  return { frame, handles, rotate };
}

function resizeFrameRect(frame: Rect, handle: ResizeHandle, pointer: Point, keep: boolean): Rect {
  const min = 8;
  let l = frame.x;
  let t = frame.y;
  let r = frame.x + frame.w;
  let b = frame.y + frame.h;
  if (handle.includes('w')) l = Math.min(pointer.x, r - min);
  if (handle.includes('e')) r = Math.max(pointer.x, l + min);
  if (handle.includes('n')) t = Math.min(pointer.y, b - min);
  if (handle.includes('s')) b = Math.max(pointer.y, t + min);
  if (keep && handle.length === 2 && frame.w > 0 && frame.h > 0) {
    const ratio = frame.w / frame.h;
    let w = r - l;
    let h = b - t;
    if (w / h > ratio) h = w / ratio;
    else w = h * ratio;
    if (handle.includes('w')) l = r - w;
    else r = l + w;
    if (handle.includes('n')) t = b - h;
    else b = t + h;
  }
  return { x: l, y: t, w: Math.max(1, r - l), h: Math.max(1, b - t) };
}

/**
 * Multi-item resize must scale the whole composition uniformly, otherwise
 * every child gets its own aspect ratio and the group layout falls apart.
 * Corner handles keep the frame ratio anchored at the opposite corner;
 * edge handles scale both dimensions, anchored at the opposite edge.
 */
function resizeFrameUniform(frame: SelectionFrame, handle: ResizeHandle, pointer: Point): Rect {
  if (handle.length === 2) return resizeFrameRect(frame, handle, pointer, true);
  const min = 8;
  let s: number;
  if (handle === 'e') s = frame.w > 0 ? (pointer.x - frame.x) / frame.w : 1;
  else if (handle === 'w') s = frame.w > 0 ? (frame.x + frame.w - pointer.x) / frame.w : 1;
  else if (handle === 's') s = frame.h > 0 ? (pointer.y - frame.y) / frame.h : 1;
  else s = frame.h > 0 ? (frame.y + frame.h - pointer.y) / frame.h : 1;
  s = Math.max(s, min / Math.max(min, frame.w), min / Math.max(min, frame.h), 0.01);
  const w = Math.max(1, frame.w * s);
  const h = Math.max(1, frame.h * s);
  let x = frame.center.x - w / 2;
  let y = frame.center.y - h / 2;
  if (handle === 'e') x = frame.x;
  else if (handle === 'w') x = frame.x + frame.w - w;
  if (handle === 's') y = frame.y;
  else if (handle === 'n') y = frame.y + frame.h - h;
  return { x, y, w, h };
}

type DragState =
  | { kind: 'pan'; sx: number; sy: number; vx: number; vy: number; pointerId: number; touch: boolean }
  | { kind: 'move'; start: Point; snapshot: Item[]; ids: Set<string>; bounds: Rect; pointerId: number }
  | {
      kind: 'resize';
      handle: ResizeHandle;
      snapshot: Item[];
      ids: Set<string>;
      frame: SelectionFrame;
      singleId: string | null;
      pointerId: number;
    }
  | {
      kind: 'rotate';
      snapshot: Item[];
      ids: Set<string>;
      center: Point;
      startAngle: number;
      pointerId: number;
    }
  | { kind: 'line-end'; snapshot: Item[]; id: string; end: 'start' | 'end'; pointerId: number }
  | { kind: 'marquee'; start: Point; additive: boolean; base: string[]; pointerId: number }
  | { kind: 'create'; tool: Tool; start: Point; pointerId: number };

interface PinchState {
  dist: number;
  zoom: number;
  world: Point;
}

interface LongPressState {
  timer: number;
  x: number;
  y: number;
  itemId: string | null;
}

export function Canvas() {
  const doc = useEditor((s) => s.doc);
  const libraryRev = useEditor((s) => s.libraryRev);
  const view = useEditor((s) => s.view);
  const viewport = useEditor((s) => s.viewport);
  const tool = useEditor((s) => s.tool);
  const spaceDown = useEditor((s) => s.spaceDown);
  const selection = useEditor((s) => s.selection);
  const fitRequest = useEditor((s) => s.fitRequest);
  const isMobile = useIsMobile();

  const wrapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const pointersRef = useRef<Map<number, Point>>(new Map());
  const pinchRef = useRef<PinchState | null>(null);
  const longPressRef = useRef<LongPressState | null>(null);
  const lastFitRef = useRef(0);
  const cursorRef = useRef('default');

  const [marquee, setMarquee] = useState<Rect | null>(null);
  const [createPreview, setCreatePreview] = useState<{ tool: Tool; start: Point; current: Point } | null>(null);
  const [guides, setGuides] = useState<{ v: number[]; h: number[] } | null>(null);
  const [dragInfo, setDragInfo] = useState<Rect | null>(null);
  const [cursor, setCursorState] = useState('default');

  const setCursor = (c: string) => {
    if (cursorRef.current !== c) {
      cursorRef.current = c;
      setCursorState(c);
    }
  };

  /* ---------------------------------------------------------------- */
  /* viewport & fit                                                    */
  /* ---------------------------------------------------------------- */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const rect = el.getBoundingClientRect();
      useEditor.getState().setViewport(rect.width, rect.height);
    });
    ro.observe(el);
    const rect = el.getBoundingClientRect();
    useEditor.getState().setViewport(rect.width, rect.height);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!viewport.w || !viewport.h) return;
    if (lastFitRef.current === fitRequest) return;
    lastFitRef.current = fitRequest;
    useEditor.getState().fitView();
  }, [fitRequest, viewport.w, viewport.h]);

  /* ---------------------------------------------------------------- */
  /* wheel zoom / pan                                                  */
  /* ---------------------------------------------------------------- */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const st = useEditor.getState();
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.0018);
        st.zoomBy(factor, { x: mx, y: my });
      } else {
        const k = e.deltaMode === 1 ? 16 : 1;
        let dx = e.deltaX * k;
        let dy = e.deltaY * k;
        if (e.shiftKey && !dx) {
          dx = dy;
          dy = 0;
        }
        st.panBy(-dx, -dy);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  /* ---------------------------------------------------------------- */
  /* helpers                                                           */
  /* ---------------------------------------------------------------- */
  const rectOf = () => wrapRef.current?.getBoundingClientRect() ?? new DOMRect(0, 0, 0, 0);

  const worldAt = (clientX: number, clientY: number): Point => {
    const r = rectOf();
    const v = useEditor.getState().view;
    return { x: (clientX - r.left - v.x) / v.zoom, y: (clientY - r.top - v.y) / v.zoom };
  };

  const selectedItemsOf = (items: Item[], ids: string[]): Item[] => {
    const set = new Set(ids);
    return items.filter((i) => set.has(i.id));
  };

  const clearTransient = () => {
    setMarquee(null);
    setCreatePreview(null);
    setGuides(null);
    setDragInfo(null);
  };

  const clearLongPress = () => {
    if (longPressRef.current) {
      window.clearTimeout(longPressRef.current.timer);
      longPressRef.current = null;
    }
  };

  const scheduleLongPress = (e: React.PointerEvent, hitId: string | null) => {
    clearLongPress();
    const x = e.clientX;
    const y = e.clientY;
    longPressRef.current = {
      x,
      y,
      itemId: hitId,
      timer: window.setTimeout(() => {
        longPressRef.current = null;
        const st = useEditor.getState();
        const d = dragRef.current;
        if (d && (d.kind === 'move' || d.kind === 'marquee' || d.kind === 'pan')) {
          if (st.batchSnapshot) st.cancelBatch();
          dragRef.current = null;
          clearTransient();
          setCursor('default');
          if (hitId) st.selectWithMode(hitId, 'replace');
          st.setContextMenu({ x, y, itemId: hitId, sheet: true });
          if (navigator.vibrate) navigator.vibrate(8);
        }
      }, 520),
    };
  };

  const beginPinch = () => {
    const el = wrapRef.current;
    if (!el) return;
    const pts = [...pointersRef.current.values()];
    if (pts.length < 2) return;
    const st = useEditor.getState();
    if (st.batchSnapshot) st.cancelBatch();
    dragRef.current = null;
    clearLongPress();
    clearTransient();
    setCursor('default');
    const a = pts[0];
    const b = pts[1];
    const r = el.getBoundingClientRect();
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const v = st.view;
    pinchRef.current = {
      dist,
      zoom: v.zoom,
      world: { x: (mid.x - r.left - v.x) / v.zoom, y: (mid.y - r.top - v.y) / v.zoom },
    };
  };

  const updatePinch = () => {
    const el = wrapRef.current;
    const p = pinchRef.current;
    if (!el || !p) return;
    const pts = [...pointersRef.current.values()];
    if (pts.length < 2) return;
    const a = pts[0];
    const b = pts[1];
    const r = el.getBoundingClientRect();
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const zoom = clamp((p.zoom * dist) / p.dist, 0.05, 8);
    useEditor.getState().setView({
      zoom,
      x: mid.x - r.left - p.world.x * zoom,
      y: mid.y - r.top - p.world.y * zoom,
    });
  };

  /* ---------------------------------------------------------------- */
  /* pointer interactions                                              */
  /* ---------------------------------------------------------------- */
  const hitAt = (p: Point): Item | null => {
    const st = useEditor.getState();
    return hitTestItems(st.doc.items, p);
  };

  const startMove = (e: React.PointerEvent, hit: Item | null, p: Point) => {
    const st = useEditor.getState();
    const mode = e.shiftKey || e.metaKey || e.ctrlKey ? 'toggle' : 'replace';
    if (hit) {
      if (mode === 'replace') {
        if (!st.selection.includes(hit.id)) st.selectWithMode(hit.id, 'replace');
      } else {
        st.selectWithMode(hit.id, mode);
      }
    }
    const selection = useEditor.getState().selection;
    if (!selection.length) return;
    const items = useEditor.getState().doc.items;
    const selected = selectedItemsOf(items, selection).filter((i) => i.visible && !i.locked);
    if (!selected.length) {
      if (hit) {
        // Locked item selected only.
        dragRef.current = null;
      }
      return;
    }
    const bounds = getItemsBounds(selected);
    useEditor.getState().beginBatch();
    dragRef.current = {
      kind: 'move',
      start: p,
      snapshot: items,
      ids: new Set(selection),
      bounds: bounds || { x: p.x, y: p.y, w: 1, h: 1 },
      pointerId: e.pointerId,
    };
  };

  const beginResize = (e: React.PointerEvent, handle: ResizeHandle, p: Point) => {
    const st = useEditor.getState();
    const items = st.doc.items;
    const selected = selectedItemsOf(items, st.selection);
    if (!selected.length) return;
    const frame = getSelectionFrame(selected);
    if (!frame) return;
    st.beginBatch();
    dragRef.current = {
      kind: 'resize',
      handle,
      snapshot: items,
      ids: new Set(st.selection),
      frame,
      singleId: selected.length === 1 && selected[0].type !== 'line' ? selected[0].id : null,
      pointerId: e.pointerId,
    };
  };

  const beginRotate = (e: React.PointerEvent, center: Point) => {
    const st = useEditor.getState();
    const items = st.doc.items;
    const selected = selectedItemsOf(items, st.selection);
    if (!selected.length) return;
    const p = worldAt(e.clientX, e.clientY);
    st.beginBatch();
    dragRef.current = {
      kind: 'rotate',
      snapshot: items,
      ids: new Set(st.selection),
      center,
      startAngle: (Math.atan2(p.y - center.y, p.x - center.x) * 180) / Math.PI,
      pointerId: e.pointerId,
    };
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button === 2) return;
    const editingNow = useEditor.getState().editing;
    if (editingNow) {
      const el = document.activeElement;
      if (el instanceof HTMLElement) el.blur();
    }
    const st = useEditor.getState();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size >= 2) {
      beginPinch();
      return;
    }

    const p = worldAt(e.clientX, e.clientY);
    const isTouch = e.pointerType !== 'mouse';
    const panTool = st.tool === 'hand' || st.spaceDown || e.button === 1;

    if (panTool) {
      dragRef.current = {
        kind: 'pan',
        sx: e.clientX,
        sy: e.clientY,
        vx: st.view.x,
        vy: st.view.y,
        pointerId: e.pointerId,
        touch: isTouch,
      };
      setCursor('grabbing');
      if (isTouch) scheduleLongPress(e, null);
      return;
    }

    if (st.tool === 'text') {
      st.addTextAt(p, '文字', { edit: true });
      st.setTool('select');
      return;
    }
    if (st.tool === 'rect' || st.tool === 'ellipse' || st.tool === 'line' || st.tool === 'arrow') {
      dragRef.current = { kind: 'create', tool: st.tool, start: p, pointerId: e.pointerId };
      setCreatePreview({ tool: st.tool, start: p, current: p });
      return;
    }

    // select tool
    const selected = selectedItemsOf(st.doc.items, st.selection);
    const info = frameHandles(selected, st.view.zoom);
    const r = rectOf();
    const sp = { x: e.clientX - r.left, y: e.clientY - r.top };
    const hitRadius = isTouch ? 16 : 9;

    if (info) {
      if (info.rotate) {
        const rs = { x: info.rotate.x * st.view.zoom + st.view.x, y: info.rotate.y * st.view.zoom + st.view.y };
        if (Math.hypot(sp.x - rs.x, sp.y - rs.y) <= hitRadius + 2) {
          beginRotate(e, info.frame.center);
          return;
        }
      }
      for (const h of info.handles) {
        const hs = { x: h.world.x * st.view.zoom + st.view.x, y: h.world.y * st.view.zoom + st.view.y };
        if (Math.hypot(sp.x - hs.x, sp.y - hs.y) <= hitRadius) {
          if (h.key === 'p1' || h.key === 'p2') {
            const line = selected[0];
            if (line && line.type === 'line') {
              st.beginBatch();
              dragRef.current = {
                kind: 'line-end',
                snapshot: st.doc.items,
                id: line.id,
                end: h.key === 'p1' ? 'start' : 'end',
                pointerId: e.pointerId,
              };
            }
          } else {
            beginResize(e, h.key as ResizeHandle, p);
          }
          return;
        }
      }
    }

    const hit = hitAt(p);
    if (hit) {
      startMove(e, hit, p);
      if (isTouch) scheduleLongPress(e, hit.id);
      setCursor('move');
      return;
    }

    if (isTouch) {
      dragRef.current = {
        kind: 'pan',
        sx: e.clientX,
        sy: e.clientY,
        vx: st.view.x,
        vy: st.view.y,
        pointerId: e.pointerId,
        touch: true,
      };
      setCursor('grabbing');
      scheduleLongPress(e, null);
      return;
    }

    dragRef.current = {
      kind: 'marquee',
      start: p,
      additive: e.shiftKey,
      base: e.shiftKey ? st.selection : [],
      pointerId: e.pointerId,
    };
    if (!e.shiftKey && st.selection.length) st.clearSelection();
    setMarquee({ x: p.x, y: p.y, w: 0, h: 0 });
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pinchRef.current) {
      updatePinch();
      return;
    }
    if (longPressRef.current) {
      const dx = e.clientX - longPressRef.current.x;
      const dy = e.clientY - longPressRef.current.y;
      if (Math.hypot(dx, dy) > 8) clearLongPress();
    }

    const d = dragRef.current;
    const st = useEditor.getState();
    if (!d) {
      if (e.pointerType === 'mouse') updateHoverCursor(e.clientX, e.clientY);
      return;
    }
    if (d.pointerId !== e.pointerId) return;
    const p = worldAt(e.clientX, e.clientY);

    switch (d.kind) {
      case 'pan': {
        st.setView({ x: d.vx + (e.clientX - d.sx), y: d.vy + (e.clientY - d.sy), zoom: st.view.zoom });
        break;
      }
      case 'move': {
        let dx = p.x - d.start.x;
        let dy = p.y - d.start.y;
        const moving = d.snapshot.filter((i) => d.ids.has(i.id) && i.visible && !i.locked);
        let snapInfo: { v: number[]; h: number[] } | null = null;
        if (!e.altKey) {
          const targets = d.snapshot
            .filter((i) => !d.ids.has(i.id) && i.visible)
            .map((i) => getItemBounds(i));
          const base = getItemsBounds(moving) || d.bounds;
          const snap = snapMove(
            { x: base.x + dx, y: base.y + dy, w: base.w, h: base.h },
            targets,
            st.doc.page,
            st.doc.grid.size,
            6 / st.view.zoom,
            true,
            st.doc.grid.snap,
          );
          dx += snap.dx;
          dy += snap.dy;
          if (snap.guides.v.length || snap.guides.h.length) snapInfo = snap.guides;
        }
        if (e.shiftKey) {
          if (Math.abs(dx) > Math.abs(dy)) dy = 0;
          else dx = 0;
        }
        st.mutate(
          (doc) => ({
            ...doc,
            items: d.snapshot.map((item) =>
              d.ids.has(item.id) && !item.locked ? moveItemBy(item, dx, dy) : item,
            ),
          }),
          { history: false },
        );
        const b = getItemsBounds(moving);
        if (b) setDragInfo({ x: b.x + dx, y: b.y + dy, w: b.w, h: b.h });
        setGuides(snapInfo);
        break;
      }
      case 'resize': {
        const pointer = st.doc.grid.snap && !e.altKey ? snapPoint(p, st.doc.grid.size, true) : p;
        if (d.singleId) {
          const orig = d.snapshot.find((i) => i.id === d.singleId);
          if (!orig || orig.type === 'line') break;
          let next = resizeItemFromHandle(orig, d.handle, pointer, e.shiftKey);
          if (next.type === 'text') next = normalizeTextItem(next);
          st.mutate(
            (doc) => ({
              ...doc,
              items: d.snapshot.map((i) => (i.id === d.singleId ? next : i)),
            }),
            { history: false },
          );
          setDragInfo(getItemBounds(next));
        } else {
          const rect = resizeFrameUniform(d.frame, d.handle, pointer);
          const ids = [...d.ids];
          st.mutate(
            (doc) => ({ ...doc, items: scaleItemsInBounds(d.snapshot, ids, d.frame, rect) }),
            { history: false },
          );
          setDragInfo(rect);
        }
        break;
      }
      case 'rotate': {
        const ang = (Math.atan2(p.y - d.center.y, p.x - d.center.x) * 180) / Math.PI;
        let delta = ang - d.startAngle;
        while (delta > 180) delta -= 360;
        while (delta < -180) delta += 360;
        if (e.shiftKey) delta = Math.round(delta / 15) * 15;
        const ids = [...d.ids];
        const items = rotateItemsAround(d.snapshot, ids, d.center, delta, false);
        st.mutate((doc) => ({ ...doc, items }), { history: false });
        break;
      }
      case 'line-end': {
        const orig = d.snapshot.find((i) => i.id === d.id) as LineItem | undefined;
        if (!orig) break;
        const pp = st.doc.grid.snap && !e.altKey ? snapPoint(p, st.doc.grid.size, true) : p;
        let nx = pp.x;
        let ny = pp.y;
        const ox = d.end === 'start' ? orig.x2 : orig.x1;
        const oy = d.end === 'start' ? orig.y2 : orig.y1;
        if (e.shiftKey) {
          if (Math.abs(nx - ox) > Math.abs(ny - oy)) ny = oy;
          else nx = ox;
        }
        const next: LineItem =
          d.end === 'start' ? { ...orig, x1: nx, y1: ny } : { ...orig, x2: nx, y2: ny };
        st.mutate(
          (doc) => ({ ...doc, items: d.snapshot.map((i) => (i.id === d.id ? next : i)) }),
          { history: false },
        );
        break;
      }
      case 'marquee': {
        setMarquee(rectFromPoints(d.start, p));
        break;
      }
      case 'create': {
        let cur = p;
        if (d.tool === 'line' || d.tool === 'arrow') {
          if (e.shiftKey) {
            if (Math.abs(cur.x - d.start.x) > Math.abs(cur.y - d.start.y)) cur = { x: cur.x, y: d.start.y };
            else cur = { x: d.start.x, y: cur.y };
          }
        } else if (e.shiftKey) {
          const w = cur.x - d.start.x;
          const h = cur.y - d.start.y;
          const size = Math.max(Math.abs(w), Math.abs(h));
          cur = { x: d.start.x + Math.sign(w || 1) * size, y: d.start.y + Math.sign(h || 1) * size };
        }
        setCreatePreview({ tool: d.tool, start: d.start, current: cur });
        break;
      }
    }
  };

  const finishCreate = (d: Extract<DragState, { kind: 'create' }>, end: Point) => {
    const st = useEditor.getState();
    const r = rectFromPoints(d.start, end);
    if (d.tool === 'rect' || d.tool === 'ellipse') {
      if (r.w < 4 && r.h < 4) {
        st.addShape(d.tool, d.start.x - 80, d.start.y - 60, 160, 120);
      } else {
        st.addShape(d.tool, r.x, r.y, r.w, r.h);
      }
    } else {
      const len = Math.hypot(end.x - d.start.x, end.y - d.start.y);
      if (len < 4) {
        st.addLine(d.start.x - 80, d.start.y, d.start.x + 80, d.start.y, d.tool === 'arrow');
      } else {
        st.addLine(d.start.x, d.start.y, end.x, end.y, d.tool === 'arrow');
      }
    }
    st.setTool('select');
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(e.pointerId);
    clearLongPress();
    if (pinchRef.current) {
      if (pointersRef.current.size < 2) pinchRef.current = null;
      dragRef.current = null;
      return;
    }
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) {
      if (e.pointerType === 'mouse') updateHoverCursor(e.clientX, e.clientY);
      return;
    }
    if (d.pointerId !== e.pointerId) return;
    const st = useEditor.getState();
    const p = worldAt(e.clientX, e.clientY);

    switch (d.kind) {
      case 'pan': {
        const moved = Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 4;
        if (!moved && d.touch) st.clearSelection();
        setCursor(st.spaceDown || st.tool === 'hand' ? 'grab' : 'default');
        break;
      }
      case 'move':
      case 'resize':
      case 'rotate':
      case 'line-end':
        st.endBatch();
        setCursor('default');
        break;
      case 'marquee': {
        const rect = rectFromPoints(d.start, p);
        if (rect.w > 2 || rect.h > 2) {
          const ids = st.doc.items
            .filter((i) => i.visible && intersectsRect(rect, getItemBounds(i)))
            .map((i) => i.id);
          st.setSelection([...new Set([...d.base, ...ids])], { expandGroups: true });
        }
        setMarquee(null);
        break;
      }
      case 'create': {
        finishCreate(d, p);
        setCreatePreview(null);
        break;
      }
    }
    clearTransient();
  };

  const onPointerCancel = (e: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(e.pointerId);
    clearLongPress();
    if (pinchRef.current) {
      if (pointersRef.current.size < 2) pinchRef.current = null;
      dragRef.current = null;
      clearTransient();
      return;
    }
    const d = dragRef.current;
    dragRef.current = null;
    if (d && (d.kind === 'move' || d.kind === 'resize' || d.kind === 'rotate' || d.kind === 'line-end')) {
      const st = useEditor.getState();
      if (st.batchSnapshot) st.cancelBatch();
    }
    clearTransient();
    setCursor('default');
  };

  const updateHoverCursor = (clientX: number, clientY: number) => {
    const st = useEditor.getState();
    if (st.spaceDown || st.tool === 'hand') {
      setCursor('grab');
      return;
    }
    if (st.tool !== 'select') {
      setCursor('crosshair');
      return;
    }
    const p = worldAt(clientX, clientY);
    const selected = selectedItemsOf(st.doc.items, st.selection);
    const info = frameHandles(selected, st.view.zoom);
    if (info) {
      const r = rectOf();
      const sp = { x: clientX - r.left, y: clientY - r.top };
      const pts: { key: string; cursor: string; world: Point }[] = [...info.handles];
      if (info.rotate) pts.push({ key: 'rot', cursor: 'grab', world: info.rotate });
      for (const h of pts) {
        const hs = { x: h.world.x * st.view.zoom + st.view.x, y: h.world.y * st.view.zoom + st.view.y };
        if (Math.hypot(sp.x - hs.x, sp.y - hs.y) <= 10) {
          setCursor(h.cursor);
          return;
        }
      }
    }
    const hit = hitAt(p);
    setCursor(hit ? 'move' : 'default');
  };

  /* ---------------------------------------------------------------- */
  /* double click & context menu                                       */
  /* ---------------------------------------------------------------- */
  const onDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const st = useEditor.getState();
    if (st.tool !== 'select') return;
    const p = worldAt(e.clientX, e.clientY);
    const hit = hitAt(p);
    if (hit) {
      st.startEditing(hit.id, hit.type === 'text' ? 'text' : 'label');
    } else {
      st.addTextAt(p, '文字', { edit: true });
    }
  };

  const onContextMenu = (e: React.MouseEvent<SVGSVGElement>) => {
    e.preventDefault();
    const st = useEditor.getState();
    if (st.editing) {
      const el = document.activeElement;
      if (el instanceof HTMLElement) el.blur();
    }
    const p = worldAt(e.clientX, e.clientY);
    const hit = hitAt(p);
    if (hit && !st.selection.includes(hit.id)) st.selectWithMode(hit.id, 'replace');
    st.setContextMenu({ x: e.clientX, y: e.clientY, itemId: hit?.id ?? null });
  };

  /* ---------------------------------------------------------------- */
  /* drag & drop from asset panel                                      */
  /* ---------------------------------------------------------------- */
  const onDragOver = (e: React.DragEvent) => {
    const hasFiles = Array.from(e.dataTransfer.types).includes('Files');
    if (
      hasFiles ||
      e.dataTransfer.types.includes('application/x-stageplot-asset') ||
      e.dataTransfer.types.includes('application/x-stageplot-preset')
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };
  const onDrop = (e: React.DragEvent) => {
    const files = Array.from(e.dataTransfer.files || []);
    const p = worldAt(e.clientX, e.clientY);
    const st = useEditor.getState();
    if (files.length) {
      e.preventDefault();
      void st.importAssets(files, { point: p });
      return;
    }
    const asset = e.dataTransfer.getData('application/x-stageplot-asset');
    const preset = e.dataTransfer.getData('application/x-stageplot-preset');
    if (!asset && !preset) return;
    e.preventDefault();
    if (asset) {
      st.addAssetAt(asset, p);
      st.showToast('已添加素材', { tone: 'success' });
    } else if (preset) {
      st.addPresetAt(preset, p);
      st.showToast('已添加预设组合', { tone: 'success' });
    }
  };

  /* ---------------------------------------------------------------- */
  /* render                                                           */
  /* ---------------------------------------------------------------- */
  const selSet = new Set(selection);
  const selected = doc.items.filter((i) => selSet.has(i.id));
  const info = frameHandles(selected, view.zoom);
  const toScreen = (p: Point): Point => ({ x: p.x * view.zoom + view.x, y: p.y * view.zoom + view.y });

  let outline: Point[] | null = null;
  let singleLine: LineItem | null = null;
  if (selected.length > 0) {
    if (selected.length === 1 && selected[0].type === 'line') {
      singleLine = selected[0];
    } else if (info) {
      const f = info.frame;
      outline = [
        { x: f.x, y: f.y },
        { x: f.x + f.w, y: f.y },
        { x: f.x + f.w, y: f.y + f.h },
        { x: f.x, y: f.y + f.h },
      ].map((p2) => rotatePoint(p2, f.center, f.rotation));
    }
  }

  const gridStroke = Math.min(2, 1 / Math.max(0.05, view.zoom));

  const marqueeScreen = marquee ? {
    x: marquee.x * view.zoom + view.x,
    y: marquee.y * view.zoom + view.y,
    w: marquee.w * view.zoom,
    h: marquee.h * view.zoom,
  } : null;

  const createScreen = createPreview ? {
    a: toScreen(createPreview.start),
    b: toScreen(createPreview.current),
  } : null;
  const createRect = createPreview
    ? rectFromPoints(toScreen(createPreview.start), toScreen(createPreview.current))
    : null;

  const dragBadge = dragInfo
    ? (() => {
        const br = toScreen({ x: dragInfo.x + dragInfo.w, y: dragInfo.y + dragInfo.h });
        return { left: clamp(br.x + 12, 8, Math.max(8, viewport.w - 100)), top: clamp(br.y + 12, 8, Math.max(8, viewport.h - 40)) };
      })()
    : null;

  return (
    <div
      className="canvas-wrap"
      ref={wrapRef}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <svg
        className="scene-svg"
        style={{ cursor: spaceDown && !dragRef.current ? 'grab' : cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onDoubleClick={onDoubleClick}
        onContextMenu={onContextMenu}
      >
        <defs>
          <pattern
            id="sp-grid"
            width={doc.grid.size}
            height={doc.grid.size}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M ${doc.grid.size} 0 L 0 0 0 ${doc.grid.size}`}
              fill="none"
              stroke="#dbe3ee"
              strokeWidth={gridStroke}
            />
          </pattern>
          <clipPath id="sp-page-clip">
            <rect x={0} y={0} width={doc.page.width} height={doc.page.height} />
          </clipPath>
        </defs>
        <g className="page-layer" transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
          <rect
            className="page-bg"
            x={0}
            y={0}
            width={doc.page.width}
            height={doc.page.height}
            fill={doc.page.background}
          />
          {doc.grid.visible ? (
            <rect
              className="page-grid"
              x={0}
              y={0}
              width={doc.page.width}
              height={doc.page.height}
              fill="url(#sp-grid)"
            />
          ) : null}
          <g clipPath="url(#sp-page-clip)">
            <SceneView key={`library-${libraryRev}`} items={doc.items} />
          </g>
          <rect
            className="page-border"
            x={0}
            y={0}
            width={doc.page.width}
            height={doc.page.height}
            fill="none"
            stroke="#c3cdda"
            strokeWidth={gridStroke}
          />
        </g>

        {/* screen-space overlay */}
        <g className="canvas-overlay">
          {outline ? (
            <polygon
              className="sel-outline"
              points={outline.map((p) => `${toScreen(p).x},${toScreen(p).y}`).join(' ')}
            />
          ) : null}
          {singleLine ? (
            <line
              className="sel-line"
              x1={toScreen({ x: singleLine.x1, y: singleLine.y1 }).x}
              y1={toScreen({ x: singleLine.x1, y: singleLine.y1 }).y}
              x2={toScreen({ x: singleLine.x2, y: singleLine.y2 }).x}
              y2={toScreen({ x: singleLine.x2, y: singleLine.y2 }).y}
            />
          ) : null}

          {info
            ? info.handles.map((h) => {
                const s = toScreen(h.world);
                if (h.key === 'p1' || h.key === 'p2') {
                  return (
                    <circle
                      key={h.key}
                      className="sel-handle endpoint"
                      cx={s.x}
                      cy={s.y}
                      r={6}
                    />
                  );
                }
                return (
                  <rect
                    key={h.key}
                    className="sel-handle"
                    x={s.x - 4.5}
                    y={s.y - 4.5}
                    width={9}
                    height={9}
                    rx={1.5}
                  />
                );
              })
            : null}

          {info && info.rotate ? (
            (() => {
              const rot = toScreen(info.rotate);
              const top = toScreen(
                rotatePoint(
                  { x: info.frame.x + info.frame.w / 2, y: info.frame.y },
                  info.frame.center,
                  info.frame.rotation,
                ),
              );
              return (
                <>
                  <line className="sel-rotate-line" x1={top.x} y1={top.y} x2={rot.x} y2={rot.y} />
                  <circle className="sel-handle rotate" cx={rot.x} cy={rot.y} r={5.5} />
                </>
              );
            })()
          ) : null}

          {guides
            ? guides.v.map((x, i) => {
                const sx = x * view.zoom + view.x;
                return <line key={`gv${i}`} className="guide-line" x1={sx} y1={0} x2={sx} y2={viewport.h} />;
              })
            : null}
          {guides
            ? guides.h.map((y, i) => {
                const sy = y * view.zoom + view.y;
                return <line key={`gh${i}`} className="guide-line" x1={0} y1={sy} x2={viewport.w} y2={sy} />;
              })
            : null}

          {marqueeScreen ? (
            <rect
              className="marquee"
              x={marqueeScreen.x}
              y={marqueeScreen.y}
              width={marqueeScreen.w}
              height={marqueeScreen.h}
            />
          ) : null}

          {createPreview && createRect ? (
            createPreview.tool === 'rect' ? (
              <rect
                className="create-preview"
                x={createRect.x}
                y={createRect.y}
                width={createRect.w}
                height={createRect.h}
              />
            ) : createPreview.tool === 'ellipse' ? (
              <ellipse
                className="create-preview"
                cx={createRect.x + createRect.w / 2}
                cy={createRect.y + createRect.h / 2}
                rx={createRect.w / 2}
                ry={createRect.h / 2}
              />
            ) : createScreen ? (
              <line
                className="create-preview-line"
                x1={createScreen.a.x}
                y1={createScreen.a.y}
                x2={createScreen.b.x}
                y2={createScreen.b.y}
              />
            ) : null
          ) : null}
        </g>
      </svg>

      <InlineEditor />

      {dragInfo && dragBadge ? (
        <div className="size-badge" style={{ left: dragBadge.left, top: dragBadge.top }}>
          {Math.round(dragInfo.w)} × {Math.round(dragInfo.h)}
        </div>
      ) : null}

      <div className={`zoom-pill${isMobile ? ' mobile' : ''}`}>
        <IconButton icon="zoomOut" label="缩小" size={16} onClick={() => useEditor.getState().zoomBy(1 / 1.2)} />
        <button
          type="button"
          className="zoom-value"
          title="点击恢复 100%"
          onClick={() => useEditor.getState().actualSize()}
        >
          {Math.round(view.zoom * 100)}%
        </button>
        <IconButton icon="zoomIn" label="放大" size={16} onClick={() => useEditor.getState().zoomBy(1.2)} />
        <span className="zoom-sep" />
        <IconButton icon="fit" label="适应画布" size={16} onClick={() => useEditor.getState().fitView()} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Inline text / label editor                                          */
/* ------------------------------------------------------------------ */

function autosize(ta: HTMLTextAreaElement) {
  ta.style.height = 'auto';
  ta.style.height = `${ta.scrollHeight}px`;
}

function InlineEditor() {
  const editing = useEditor((s) => s.editing);
  const seed = useEditor((s) => s.labelEditSeed);
  const item = useEditor((s) =>
    editing ? s.doc.items.find((i) => i.id === editing.id) ?? null : null,
  );
  if (!editing || !item) return null;
  return <InlineEditorInner key={`${editing.id}:${seed}`} item={item} kind={editing.kind} />;
}

function InlineEditorInner({ item, kind }: { item: Item; kind: 'label' | 'text' }) {
  const view = useEditor((s) => s.view);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const started = useRef(false);
  const finished = useRef(false);
  const boxRef = useRef<Rect | null>(null);

  const initial = kind === 'text' ? (item.type === 'text' ? item.text : '') : item.label.text;
  const [value, setValue] = useState(initial);

  if (!boxRef.current) {
    if (kind === 'text' && item.type === 'text') {
      boxRef.current = { x: item.x, y: item.y, w: item.w, h: item.h };
    } else {
      const bb = labelBBox(item);
      boxRef.current = bb
        ? { ...bb }
        : { x: item.type === 'line' ? item.x1 : item.x + item.w / 2 - 80, y: item.type === 'line' ? item.y1 + 12 : item.y + item.h + 4, w: 160, h: 20 };
    }
  }

  const ensureStart = () => {
    if (!started.current) {
      started.current = true;
      useEditor.getState().beginBatch();
    }
  };

  const finish = (cancel: boolean) => {
    if (finished.current) return;
    finished.current = true;
    const st = useEditor.getState();
    if (started.current) {
      if (cancel) st.cancelBatch();
      else st.endBatch();
    }
    st.stopEditing();
  };

  useEffect(() => {
    const ta = taRef.current;
    if (ta) {
      ta.focus();
      ta.select();
      autosize(ta);
    }
    return () => {
      if (!finished.current) {
        finished.current = true;
        const st = useEditor.getState();
        if (started.current) st.endBatch();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const apply = (v: string) => {
    ensureStart();
    setValue(v);
    const st = useEditor.getState();
    const cur = st.doc.items.find((i) => i.id === item.id);
    if (!cur) return;
    if (kind === 'text' && cur.type === 'text') {
      st.updateItems([{ id: cur.id, text: v }], { history: false });
    } else if (cur.type !== 'text') {
      st.updateItems([{ id: cur.id, label: { ...cur.label, text: v } }], { history: false });
    }
    const ta = taRef.current;
    if (ta) autosize(ta);
  };

  const box = boxRef.current;
  const style: React.CSSProperties = {
    left: view.x + box.x * view.zoom,
    top: view.y + box.y * view.zoom,
  };

  if (kind === 'text' && item.type === 'text') {
    style.width = Math.max(70, item.w * view.zoom);
    style.fontSize = Math.max(11, item.fontSize * view.zoom);
    style.lineHeight = item.lineHeight;
    style.textAlign = item.align;
    style.fontWeight = item.bold ? 700 : 400;
    style.fontStyle = item.italic ? 'italic' : undefined;
    style.color = item.color;
  } else {
    const width = Math.max(150, box.w * view.zoom + 28);
    style.left = view.x + (box.x + box.w / 2) * view.zoom - width / 2;
    style.top = view.y + box.y * view.zoom - 3;
    style.width = width;
    style.fontSize = Math.max(11, item.label.size * view.zoom);
    style.fontWeight = item.label.bold ? 700 : 400;
    style.color = item.label.color;
    style.textAlign = 'center';
  }

  return (
    <textarea
      ref={taRef}
      className="inline-editor"
      style={style}
      value={value}
      rows={1}
      spellCheck={false}
      onChange={(e) => {
        apply(e.target.value);
        autosize(e.currentTarget);
      }}
      onBlur={() => {
        if (!finished.current) finish(false);
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          finish(true);
        } else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          finish(false);
        }
      }}
    />
  );
}
