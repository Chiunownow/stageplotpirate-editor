import type { Item, UploadedAsset } from '../types';
import { buildSvg, rasterizeSvg } from './export';
import { createDocument } from './doc';
import { uid } from './geometry';

export const MAX_UPLOAD_BYTES = 16 * 1024 * 1024;
export const MAX_UPLOAD_FILES = 24;

const EXT_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  bmp: 'image/bmp',
};

const ALLOWED_MIME = new Set(Object.values(EXT_MIME));

function fileMime(file: File): string {
  const type = (file.type || '').toLowerCase();
  if (ALLOWED_MIME.has(type)) return type;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return EXT_MIME[ext] || '';
}

function fitDisplay(w: number, h: number): { w: number; h: number } {
  const safeW = Math.max(1, w);
  const safeH = Math.max(1, h);
  const maxSide = 380;
  let scale = Math.min(1, maxSide / safeW, maxSide / safeH);
  let dw = safeW * scale;
  let dh = safeH * scale;
  const minSide = 16;
  if (Math.min(dw, dh) < minSide) {
    const grow = minSide / Math.max(0.001, Math.min(dw, dh));
    dw *= grow;
    dh *= grow;
    if (Math.max(dw, dh) > maxSide) {
      const shrink = maxSide / Math.max(dw, dh);
      dw *= shrink;
      dh *= shrink;
    }
  }
  return { w: Math.max(1, Math.round(dw)), h: Math.max(1, Math.round(dh)) };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('无法读取文件'));
    reader.readAsDataURL(blob);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片解码失败'));
    img.src = src;
  });
}

async function makeThumb(src: string): Promise<string> {
  try {
    const img = await loadImage(src);
    const max = 160;
    const nw = img.naturalWidth || img.width || 1;
    const nh = img.naturalHeight || img.height || 1;
    const scale = Math.min(1, max / Math.max(nw, nh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(nw * scale));
    canvas.height = Math.max(1, Math.round(nh * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return src;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } catch {
    return src;
  }
}

function parseSvgLength(raw: string | null): number {
  if (!raw) return 0;
  const match = /^\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*(px|pt|pc|in|cm|mm)?\s*$/i.exec(raw);
  if (!match) return 0;
  const value = parseFloat(match[1]);
  if (!Number.isFinite(value) || value <= 0) return 0;
  const unit = (match[2] || 'px').toLowerCase();
  const factor = unit === 'pt' ? 4 / 3 : unit === 'pc' ? 16 : unit === 'in' ? 96 : unit === 'cm' ? 96 / 2.54 : unit === 'mm' ? 96 / 25.4 : 1;
  return value * factor;
}

interface SanitizedSvg {
  text: string;
  w: number;
  h: number;
}

/**
 * SVG is rendered through <img>, which never runs scripts. We still strip
 * scripts, foreignObject and event handlers so an exported SVG stays inert.
 */
function sanitizeSvg(source: string): SanitizedSvg {
  const parsed = new DOMParser().parseFromString(source, 'image/svg+xml');
  if (parsed.getElementsByTagName('parsererror').length) throw new Error('SVG 文件解析失败');
  const root = parsed.documentElement;
  if (!root || root.localName.toLowerCase() !== 'svg') throw new Error('不是有效的 SVG 文件');

  const elements = [root, ...Array.from(root.querySelectorAll('*'))];
  for (const el of elements) {
    const tag = el.localName.toLowerCase();
    if (tag === 'script' || tag === 'foreignobject') {
      el.remove();
      continue;
    }
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim().toLowerCase();
      if (name.startsWith('on')) el.removeAttribute(attr.name);
      else if ((name === 'href' || name === 'xlink:href') && value.startsWith('javascript:')) {
        el.removeAttribute(attr.name);
      }
    }
  }

  if (!root.getAttribute('xmlns')) root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const wAttr = parseSvgLength(root.getAttribute('width'));
  const hAttr = parseSvgLength(root.getAttribute('height'));
  const vbRaw = (root.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
  const vb = vbRaw.length === 4 && vbRaw.every(Number.isFinite) && vbRaw[2] > 0 && vbRaw[3] > 0
    ? { x: vbRaw[0], y: vbRaw[1], w: vbRaw[2], h: vbRaw[3] }
    : null;
  if (!root.getAttribute('viewBox')) {
    if (wAttr > 0 && hAttr > 0) root.setAttribute('viewBox', `0 0 ${wAttr} ${hAttr}`);
  }
  if (!root.getAttribute('width') && vb) root.setAttribute('width', String(vb.w));
  if (!root.getAttribute('height') && vb) root.setAttribute('height', String(vb.h));

  const w = wAttr || vb?.w || 240;
  const h = hAttr || vb?.h || 240;
  const text = new XMLSerializer().serializeToString(root);
  return { text, w, h };
}

export async function readUploadFile(file: File): Promise<UploadedAsset> {
  if (!file || !file.size) throw new Error(`${file?.name || '文件'} 是空文件`);
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`${file.name} 超过 ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)}MB 上限`);
  }
  const mime = fileMime(file);
  if (!mime) throw new Error(`${file.name} 不是支持的图片格式`);

  let src: string;
  let naturalW = 0;
  let naturalH = 0;
  if (mime === 'image/svg+xml') {
    const clean = sanitizeSvg(await file.text());
    src = await blobToDataUrl(new Blob([clean.text], { type: 'image/svg+xml;charset=utf-8' }));
    naturalW = clean.w;
    naturalH = clean.h;
  } else {
    src = await blobToDataUrl(file);
    const img = await loadImage(src);
    naturalW = img.naturalWidth || img.width;
    naturalH = img.naturalHeight || img.height;
  }
  if (!naturalW || !naturalH) throw new Error(`${file.name} 无法识别尺寸`);
  const size = fitDisplay(naturalW, naturalH);
  const thumb = await makeThumb(src);
  const title = (file.name.replace(/\.[^.]+$/, '').trim() || '自定义素材').slice(0, 60);
  return {
    key: `custom/${uid('img')}`,
    title,
    mime,
    w: size.w,
    h: size.h,
    src,
    thumb,
    bytes: file.size,
    createdAt: new Date().toISOString(),
  };
}

export async function renderPresetPreview(items: Item[], w: number, h: number): Promise<string> {
  const pad = 12;
  const area = { x: -pad, y: -pad, w: Math.max(1, w + pad * 2), h: Math.max(1, h + pad * 2), source: 'content' as const };
  const doc = createDocument({ name: 'preset' });
  const { svg } = await buildSvg(doc, { area, background: '#ffffff', items, embedImages: true });
  const maxW = 320;
  const maxH = 220;
  const scale = Math.min(2, maxW / area.w, maxH / area.h);
  const canvas = await rasterizeSvg(svg, Math.max(1, area.w * scale), Math.max(1, area.h * scale), '#ffffff');
  return canvas.toDataURL('image/png');
}
