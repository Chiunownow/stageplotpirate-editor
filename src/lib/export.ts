import type { ExportArea, Item, SceneNode, StageDocument } from '../types';
import { buildScene, transformForNode } from './scene';
import { getContentBounds } from './geometry';
import { FONT_STACK } from './text';
import { buildPdf, dataUrlToBytes, PDF_PAGE_SIZES } from './pdf';

const MAX_CANVAS_DIM = 12000;
const MAX_CANVAS_AREA = 90_000_000;

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function dashArray(dash: boolean, strokeWidth: number): string {
  if (!dash) return '';
  const a = Math.max(4, strokeWidth * 3);
  const b = Math.max(3, strokeWidth * 2);
  return ` stroke-dasharray="${a} ${b}"`;
}

function openGroup(node: SceneNode, extraOpacity = ''): string {
  const t = transformForNode(node);
  const op = node.opacity !== undefined ? ` opacity="${node.opacity.toFixed(3)}"` : '';
  const transform = t ? ` transform="${t}"` : '';
  return `<g${op}${transform}${extraOpacity}>`;
}

function textAnchor(align: 'left' | 'center' | 'right'): string {
  return align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
}

function renderTextNodeSvg(node: Extract<SceneNode, { kind: 'text' }>): string {
  const pad = 2;
  const anchor = textAnchor(node.align);
  const x = node.align === 'center' ? node.x + node.w / 2 : node.align === 'right' ? node.x + node.w - pad : node.x + pad;
  const first = node.y + pad + node.fontSize * 0.94;
  const step = node.fontSize * node.lineHeight;
  const tspans = node.lines
    .map((line, i) => `<tspan x="${x.toFixed(2)}" y="${(first + i * step).toFixed(2)}">${line ? esc(line) : ' '}</tspan>`)
    .join('');
  return (
    openGroup(node) +
    `<text font-family="${esc(FONT_STACK)}" font-size="${node.fontSize}" font-weight="${node.bold ? 700 : 400}"` +
    `${node.italic ? ' font-style="italic"' : ''} fill="${esc(node.color)}" text-anchor="${anchor}" xml:space="preserve">${tspans}</text></g>`
  );
}

function renderLabelSvg(node: Extract<SceneNode, { kind: 'label' }>): string {
  const first = node.y + node.fontSize * 0.94;
  const step = node.fontSize * 1.25;
  const tspans = node.lines
    .map((line, i) => `<tspan x="${node.x.toFixed(2)}" y="${(first + i * step).toFixed(2)}">${line ? esc(line) : ' '}</tspan>`)
    .join('');
  const halo = node.halo
    ? ` stroke="#ffffff" stroke-width="${Math.max(2.2, node.fontSize * 0.2).toFixed(2)}" stroke-linejoin="round" paint-order="stroke"`
    : '';
  return (
    openGroup(node) +
    `<text font-family="${esc(FONT_STACK)}" font-size="${node.fontSize}" font-weight="${node.bold ? 700 : 400}"` +
    ` fill="${esc(node.color)}" text-anchor="${node.anchor}" xml:space="preserve"${halo}>${tspans}</text></g>`
  );
}

function renderShapeSvg(node: Extract<SceneNode, { kind: 'shape' }>): string {
  const stroke = node.strokeWidth > 0 ? ` stroke="${esc(node.stroke)}" stroke-width="${node.strokeWidth}"` : ' stroke="none"';
  const dash = dashArray(node.dash, node.strokeWidth);
  if (node.shape === 'ellipse') {
    return (
      openGroup(node) +
      `<ellipse cx="${(node.x + node.w / 2).toFixed(2)}" cy="${(node.y + node.h / 2).toFixed(2)}" rx="${(node.w / 2).toFixed(2)}" ry="${(node.h / 2).toFixed(2)}" fill="${esc(node.fill)}"${stroke}${dash}/></g>`
    );
  }
  const r = Math.min(node.radius || 0, node.w / 2, node.h / 2);
  return (
    openGroup(node) +
    `<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" rx="${r}" fill="${esc(node.fill)}"${stroke}${dash}/></g>`
  );
}

export function arrowPoints(
  tipX: number,
  tipY: number,
  fromX: number,
  fromY: number,
  strokeWidth: number,
): { points: string; backX: number; backY: number } {
  const dx = tipX - fromX;
  const dy = tipY - fromY;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const size = 9 + strokeWidth * 2.2;
  const half = (6 + strokeWidth * 1.4) / 2;
  const bx = tipX - ux * size;
  const by = tipY - uy * size;
  const px = -uy * half;
  const py = ux * half;
  return {
    points: `${tipX.toFixed(2)},${tipY.toFixed(2)} ${(bx + px).toFixed(2)},${(by + py).toFixed(2)} ${(bx - px).toFixed(2)},${(by - py).toFixed(2)}`,
    backX: tipX - ux * size * 0.75,
    backY: tipY - uy * size * 0.75,
  };
}

function renderLineSvg(node: Extract<SceneNode, { kind: 'line' }>): string {
  const sw = node.strokeWidth;
  const dash = dashArray(node.dash, sw);
  let x1 = node.x1;
  let y1 = node.y1;
  let x2 = node.x2;
  let y2 = node.y2;
  let arrowSvg = '';
  if (node.arrowEnd) {
    const a = arrowPoints(x2, y2, x1, y1, sw);
    arrowSvg += `<polygon points="${a.points}" fill="${esc(node.stroke)}" stroke="none"/>`;
    x2 = a.backX;
    y2 = a.backY;
  }
  if (node.arrowStart) {
    const a = arrowPoints(x1, y1, node.x2, node.y2, sw);
    arrowSvg += `<polygon points="${a.points}" fill="${esc(node.stroke)}" stroke="none"/>`;
    x1 = a.backX;
    y1 = a.backY;
  }
  return (
    openGroup(node) +
    `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${esc(node.stroke)}" stroke-width="${sw}" stroke-linecap="round"${dash}/>` +
    arrowSvg +
    '</g>'
  );
}

function renderImageSvg(node: Extract<SceneNode, { kind: 'image' }>, embedded: Map<string, string>): string {
  const src = embedded.get(node.href) || node.href;
  const flip = node.flipH || node.flipV
    ? ` transform="translate(${node.x + node.w / 2} ${node.y + node.h / 2}) scale(${node.flipH ? -1 : 1} ${node.flipV ? -1 : 1}) translate(${-(node.x + node.w / 2)} ${-(node.y + node.h / 2)})"`
    : '';
  return (
    openGroup(node) +
    `<image href="${esc(src)}" x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" preserveAspectRatio="none"${flip}/></g>`
  );
}

function renderMissingSvg(node: Extract<SceneNode, { kind: 'missing' }>): string {
  const lines = node.text.split('\n');
  const fs = Math.max(10, Math.min(16, node.w / 8));
  const tspans = lines
    .map((line, i) => `<tspan x="${(node.x + node.w / 2).toFixed(2)}" y="${(node.y + node.h / 2 - (lines.length - 1) * fs * 0.6 + i * fs * 1.2).toFixed(2)}">${esc(line)}</tspan>`)
    .join('');
  return (
    openGroup(node) +
    `<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" fill="#f8fafc" stroke="#94a3b8" stroke-dasharray="4 4"/>` +
    `<text font-family="${esc(FONT_STACK)}" font-size="${fs}" fill="#94a3b8" text-anchor="middle">${tspans}</text></g>`
  );
}

function renderNodeSvg(node: SceneNode, embedded: Map<string, string>): string {
  switch (node.kind) {
    case 'image':
      return renderImageSvg(node, embedded);
    case 'shape':
      return renderShapeSvg(node);
    case 'line':
      return renderLineSvg(node);
    case 'text':
      return renderTextNodeSvg(node);
    case 'label':
      return renderLabelSvg(node);
    case 'missing':
      return renderMissingSvg(node);
  }
}

export function collectSceneHrefs(items: Item[]): string[] {
  const scene = buildScene(items);
  const set = new Set<string>();
  for (const node of scene.nodes) if (node.kind === 'image') set.add(node.href);
  return [...set];
}

const dataUrlCache = new Map<string, Promise<string>>();

export function imageToDataUrl(href: string): Promise<string> {
  if (href.startsWith('data:')) return Promise.resolve(href);
  const cached = dataUrlCache.get(href);
  if (cached) return cached;
  const promise = fetch(href)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.blob();
    })
    .then(
      (blob) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        }),
    );
  dataUrlCache.set(href, promise);
  promise.catch(() => dataUrlCache.delete(href));
  return promise;
}

export interface ExportAreaOptions {
  area?: 'page' | 'content' | 'selection';
  selectionIds?: string[];
  padding?: number;
  items?: Item[];
}

export function resolveExportArea(doc: StageDocument, opts: ExportAreaOptions = {}): ExportArea {
  const source = opts.area || 'page';
  const all = opts.items || doc.items;
  const padding = opts.padding ?? 24;
  if (source === 'page') {
    return { x: 0, y: 0, w: doc.page.width, h: doc.page.height, source };
  }
  let bounds = null;
  if (source === 'selection') {
    const ids = new Set(opts.selectionIds || []);
    bounds = getContentBounds(all.filter((i) => ids.has(i.id)));
    if (!bounds) bounds = getContentBounds(all);
  } else {
    bounds = getContentBounds(all);
  }
  if (!bounds) {
    return { x: 0, y: 0, w: doc.page.width, h: doc.page.height, source: 'page' };
  }
  return {
    x: bounds.x - padding,
    y: bounds.y - padding,
    w: Math.max(1, bounds.w + padding * 2),
    h: Math.max(1, bounds.h + padding * 2),
    source,
  };
}

export interface BuildSvgOptions {
  area: ExportArea;
  background: string | null;
  items: Item[];
  embedImages?: boolean;
}

export async function buildSvg(doc: StageDocument, opts: BuildSvgOptions): Promise<{ svg: string; warnings: string[] }> {
  const scene = buildScene(opts.items);
  const warnings: string[] = [];
  const embedded = new Map<string, string>();
  if (opts.embedImages !== false) {
    const hrefs = collectSceneHrefs(opts.items);
    await Promise.all(
      hrefs.map(async (href) => {
        try {
          const data = await imageToDataUrl(href);
          embedded.set(href, data);
        } catch {
          warnings.push(`无法嵌入图片：${href}`);
        }
      }),
    );
  }
  const { area } = opts;
  const bg = opts.background
    ? `<rect x="${area.x}" y="${area.y}" width="${area.w}" height="${area.h}" fill="${esc(opts.background)}"/>`
    : '';
  const nodes = scene.nodes.map((n) => renderNodeSvg(n, embedded)).join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${Math.round(area.w * 100) / 100}" height="${Math.round(area.h * 100) / 100}" viewBox="${area.x} ${area.y} ${area.w} ${area.h}">` +
    `<title>${esc(doc.name)}</title>` +
    bg +
    nodes +
    '</svg>';
  return { svg, warnings };
}

async function loadSvgImage(svg: string): Promise<HTMLImageElement> {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'sync';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('SVG rasterization failed'));
      img.src = url;
    });
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

export async function rasterizeSvg(
  svg: string,
  width: number,
  height: number,
  background: string | null,
): Promise<HTMLCanvasElement> {
  const img = await loadSvgImage(svg);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建画布');
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function backgroundFor(doc: StageDocument, option: 'page' | 'transparent' | string | undefined, allowTransparent = true): string | null {
  if (option === undefined || option === 'page') return doc.page.background;
  if (option === 'transparent') return allowTransparent ? null : '#ffffff';
  return option;
}

export interface PngResult {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
  scale: number;
  filename: string;
  area: ExportArea;
  warnings: string[];
}

export interface PngOptions {
  area?: 'page' | 'content' | 'selection';
  selectionIds?: string[];
  scale?: number;
  background?: 'page' | 'transparent' | string;
  padding?: number;
  filename?: string;
}

export function sanitizeFilename(name: string): string {
  const cleaned = (name || 'stage-plot').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, 90) || 'stage-plot';
}

export async function renderPng(doc: StageDocument, opts: PngOptions = {}): Promise<PngResult> {
  const area = resolveExportArea(doc, opts);
  const selected = doc.items.filter((i) => (opts.selectionIds || []).includes(i.id));
  const items = opts.area === 'selection' && selected.length ? selected : doc.items;
  const background = backgroundFor(doc, opts.background);
  const { svg, warnings } = await buildSvg(doc, { area, background, items, embedImages: true });
  let scale = opts.scale ?? 2;
  scale = Math.min(scale, MAX_CANVAS_DIM / Math.max(area.w, area.h));
  scale = Math.min(scale, Math.sqrt(MAX_CANVAS_AREA / Math.max(1, area.w * area.h)));
  scale = Math.max(0.05, scale);
  const width = Math.max(1, Math.round(area.w * scale));
  const height = Math.max(1, Math.round(area.h * scale));
  const canvas = await rasterizeSvg(svg, width, height, null);
  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG 编码失败'))), 'image/png'),
  );
  const filename = `${sanitizeFilename(opts.filename || doc.name)}${opts.area === 'selection' ? '-selection' : ''}.png`;
  const warningsOut = [...warnings];
  const requested = opts.scale ?? 2;
  if (requested > scale + 0.001) {
    warningsOut.push(
      `像素倍率已从 ${requested}× 限制为 ${scale.toFixed(2)}×（画布上限 12000px / 9000 万像素）`,
    );
  }
  return { dataUrl, blob, width, height, scale, filename, area, warnings: warningsOut };
}

export interface PdfOptions {
  area?: 'page' | 'content' | 'selection';
  selectionIds?: string[];
  pageSize?: 'fit' | 'a4' | 'a3' | 'letter';
  orientation?: 'auto' | 'portrait' | 'landscape';
  dpi?: number;
  margin?: number;
  background?: 'page' | 'transparent' | string;
  padding?: number;
  filename?: string;
  quality?: number;
}

export interface PdfResult {
  bytes: Uint8Array;
  base64: string;
  filename: string;
  pageWidth: number;
  pageHeight: number;
  imageWidth: number;
  imageHeight: number;
  area: ExportArea;
  warnings: string[];
}

export async function renderPdf(doc: StageDocument, opts: PdfOptions = {}): Promise<PdfResult> {
  const area = resolveExportArea(doc, opts);
  const selected = doc.items.filter((i) => (opts.selectionIds || []).includes(i.id));
  const items = opts.area === 'selection' && selected.length ? selected : doc.items;
  const background = backgroundFor(doc, opts.background, false) || '#ffffff';
  const { svg, warnings } = await buildSvg(doc, { area, background, items, embedImages: true });

  const requestedPage = opts.pageSize || 'fit';
  let pageWidth: number;
  let pageHeight: number;
  let margin = opts.margin ?? 28;
  if (requestedPage === 'fit') {
    pageWidth = (area.w * 72) / 96;
    pageHeight = (area.h * 72) / 96;
    margin = 0;
  } else {
    const size = PDF_PAGE_SIZES[requestedPage];
    let portrait = size.height >= size.width;
    if (opts.orientation === 'portrait') portrait = true;
    else if (opts.orientation === 'landscape') portrait = false;
    else if (opts.orientation === 'auto') portrait = area.h >= area.w;
    pageWidth = portrait ? Math.min(size.width, size.height) : Math.max(size.width, size.height);
    pageHeight = portrait ? Math.max(size.width, size.height) : Math.min(size.width, size.height);
  }
  const innerW = Math.max(10, pageWidth - margin * 2);
  const innerH = Math.max(10, pageHeight - margin * 2);
  const fit = Math.min(innerW / area.w, innerH / area.h);
  const drawW = area.w * fit;
  const drawH = area.h * fit;
  const drawX = margin + (innerW - drawW) / 2;
  const drawY = margin + (innerH - drawH) / 2;

  const dpi = opts.dpi ?? 200;
  let pixelW = (drawW / 72) * dpi;
  let pixelH = (drawH / 72) * dpi;
  const maxPixels = 60_000_000;
  const dimLimit = 10000;
  let rasterScale = 1;
  if (pixelW > dimLimit) rasterScale = Math.min(rasterScale, dimLimit / pixelW);
  if (pixelH > dimLimit) rasterScale = Math.min(rasterScale, dimLimit / pixelH);
  if (pixelW * pixelH > maxPixels) rasterScale = Math.min(rasterScale, Math.sqrt(maxPixels / (pixelW * pixelH)));
  pixelW = Math.max(1, Math.round(pixelW * rasterScale));
  pixelH = Math.max(1, Math.round(pixelH * rasterScale));

  const canvas = await rasterizeSvg(svg, pixelW, pixelH, null);
  const jpegDataUrl = canvas.toDataURL('image/jpeg', opts.quality ?? 0.92);
  const jpeg = dataUrlToBytes(jpegDataUrl);
  const bytes = buildPdf({
    jpeg,
    imageWidth: canvas.width,
    imageHeight: canvas.height,
    pageWidth,
    pageHeight,
    imageX: drawX,
    imageY: drawY,
    imageDrawWidth: drawW,
    imageDrawHeight: drawH,
  });
  const filename = `${sanitizeFilename(opts.filename || doc.name)}.pdf`;
  return {
    bytes,
    base64: bytesToBase64Safe(bytes),
    filename,
    pageWidth,
    pageHeight,
    imageWidth: canvas.width,
    imageHeight: canvas.height,
    area,
    warnings,
  };
}

function bytesToBase64Safe(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function toSvgString(doc: StageDocument, opts: ExportAreaOptions & { background?: 'page' | 'transparent' | string; embedImages?: boolean } = {}): Promise<{ svg: string; warnings: string[]; area: ExportArea }> {
  const area = resolveExportArea(doc, opts);
  const selected = doc.items.filter((i) => (opts.selectionIds || []).includes(i.id));
  const items = opts.area === 'selection' && selected.length ? selected : doc.items;
  const background = opts.background === 'transparent' ? null : backgroundFor(doc, opts.background);
  const result = await buildSvg(doc, { area, background, items, embedImages: opts.embedImages !== false });
  return { ...result, area };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function downloadDocumentJson(doc: StageDocument): void {
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `${sanitizeFilename(doc.name)}.stageplot.json`);
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [head, data] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(head)?.[1] || 'application/octet-stream';
  const bin = atob(data || '');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

