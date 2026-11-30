import type { Item, Point, Scene, SceneLabel, SceneNode } from '../types';
import { assetHref, getAsset } from './catalog';
import { getItemBounds, itemCenter, lineBounds } from './geometry';
import { wrapText } from './text';

const LABEL_GAP = 4;

function labelNode(item: Item, lines: string[], x: number, y: number, anchor: 'start' | 'middle' | 'end'): SceneLabel {
  const node: SceneLabel = {
    kind: 'label',
    x,
    y,
    lines,
    anchor,
    fontSize: item.label.size,
    color: item.label.color,
    bold: item.label.bold,
    halo: true,
    opacity: item.opacity,
  };
  if (item.type !== 'line' && item.rotation) {
    node.rotation = item.rotation;
    node.rotateCenter = itemCenter(item);
  }
  return node;
}

function buildLabel(item: Item): SceneLabel | null {
  if (item.type === 'text') return null;
  const label = item.label;
  if (!label.text.trim() || label.pos === 'none') return null;
  const maxW = Math.max(item.type === 'line' ? 140 : item.w, 90);
  const lines = wrapText(label.text, maxW, label.size, label.bold);
  if (!lines.length) return null;
  if (item.type === 'line') {
    const b = lineBounds(item);
    const lineHeight = label.size * 1.25;
    const textH = lines.length * lineHeight;
    let y = b.y + b.h + LABEL_GAP;
    if (label.pos === 'top') y = b.y - LABEL_GAP - textH;
    else if (label.pos === 'center') y = b.y + b.h / 2 - textH / 2;
    return labelNode(item, lines, b.x + b.w / 2, y, 'middle');
  }
  const block = labelBlock(item, lines);
  return labelNode(item, lines, block.x, block.y, 'middle');
}

function labelBlock(item: Exclude<Item, { type: 'text' } | { type: 'line' }> , lines: string[]): { x: number; y: number } {
  const lineHeight = item.label.size * 1.25;
  const h = lines.length * lineHeight;
  const x = item.x + item.w / 2;
  let y: number;
  if (item.label.pos === 'top') y = item.y - LABEL_GAP - h;
  else if (item.label.pos === 'center') y = item.y + item.h / 2 - h / 2;
  else y = item.y + item.h + LABEL_GAP;
  return { x, y };
}

export function buildScene(items: Item[]): Scene {
  const nodes: SceneNode[] = [];
  for (const item of items) {
    if (!item.visible) continue;
    const opacity = Math.min(1, Math.max(0, item.opacity));
    if (item.type === 'image') {
      const asset = getAsset(item.asset);
      const href = assetHref(asset?.src || item.src);
      if (href) {
        nodes.push({
          kind: 'image',
          x: item.x,
          y: item.y,
          w: item.w,
          h: item.h,
          href,
          flipH: item.flipH,
          flipV: item.flipV,
          assetKey: item.asset,
          title: item.title || asset?.title || item.asset,
          opacity,
          rotation: item.rotation,
          rotateCenter: item.rotation ? itemCenter(item) : undefined,
        });
      } else {
        nodes.push({
          kind: 'missing',
          x: item.x,
          y: item.y,
          w: item.w,
          h: item.h,
          text: `缺少素材\n${item.asset}`,
          opacity,
          rotation: item.rotation,
          rotateCenter: item.rotation ? itemCenter(item) : undefined,
        });
      }
      const lb = buildLabel(item);
      if (lb) nodes.push(lb);
    } else if (item.type === 'rect' || item.type === 'ellipse') {
      nodes.push({
        kind: 'shape',
        shape: item.type,
        x: item.x,
        y: item.y,
        w: item.w,
        h: item.h,
        fill: item.fill,
        stroke: item.stroke,
        strokeWidth: item.strokeWidth,
        dash: item.dash,
        radius: item.radius,
        opacity,
        rotation: item.rotation,
        rotateCenter: item.rotation ? itemCenter(item) : undefined,
      });
      const lb = buildLabel(item);
      if (lb) nodes.push(lb);
    } else if (item.type === 'text') {
      const pad = 2;
      const lines = wrapText(item.text, Math.max(12, item.w - pad * 2), item.fontSize, item.bold, item.italic);
      nodes.push({
        kind: 'text',
        x: item.x,
        y: item.y,
        w: item.w,
        h: item.h,
        lines,
        fontSize: item.fontSize,
        lineHeight: item.lineHeight,
        color: item.color,
        align: item.align,
        bold: item.bold,
        italic: item.italic,
        opacity,
        rotation: item.rotation,
        rotateCenter: item.rotation ? itemCenter(item) : undefined,
      });
    } else if (item.type === 'line') {
      nodes.push({
        kind: 'line',
        x1: item.x1,
        y1: item.y1,
        x2: item.x2,
        y2: item.y2,
        stroke: item.stroke,
        strokeWidth: item.strokeWidth,
        dash: item.dash,
        arrowStart: item.arrowStart,
        arrowEnd: item.arrowEnd,
        opacity,
      });
      const lb = buildLabel(item);
      if (lb) nodes.push(lb);
    }
  }
  return { nodes };
}

export function transformForNode(node: SceneNode): string | undefined {
  if (node.rotation && node.rotateCenter) {
    return `rotate(${node.rotation} ${node.rotateCenter.x} ${node.rotateCenter.y})`;
  }
  return undefined;
}

export function sceneImageFlip(item: { x: number; y: number; w: number; h: number; flipH: boolean; flipV: boolean }): string | undefined {
  if (!item.flipH && !item.flipV) return undefined;
  const cx = item.x + item.w / 2;
  const cy = item.y + item.h / 2;
  return `translate(${cx} ${cy}) scale(${item.flipH ? -1 : 1} ${item.flipV ? -1 : 1}) translate(${-cx} ${-cy})`;
}

export function collectHrefs(scene: Scene): string[] {
  const hrefs = new Set<string>();
  for (const node of scene.nodes) {
    if (node.kind === 'image') hrefs.add(node.href);
  }
  return [...hrefs];
}

export function getExportBoundsForItems(items: Item[]): { x: number; y: number; w: number; h: number } | null {
  if (!items.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const item of items) {
    const b = getItemBounds(item);
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.w);
    maxY = Math.max(maxY, b.y + b.h);
  }
  return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
}

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
