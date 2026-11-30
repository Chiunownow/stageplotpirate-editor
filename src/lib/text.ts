export const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif';

let measureCtx: CanvasRenderingContext2D | null = null;
function ctx(): CanvasRenderingContext2D {
  if (!measureCtx) {
    const canvas = document.createElement('canvas');
    measureCtx = canvas.getContext('2d');
  }
  return measureCtx as CanvasRenderingContext2D;
}

const widthCache = new Map<string, number>();

export function fontSpec(size: number, bold = false, italic = false): string {
  return `${italic ? 'italic ' : ''}${bold ? 700 : 400} ${Math.max(1, size)}px ${FONT_STACK}`;
}

export function measureText(text: string, size: number, bold = false, italic = false): number {
  if (!text) return 0;
  const font = fontSpec(size, bold, italic);
  const key = font + '|' + text;
  const hit = widthCache.get(key);
  if (hit !== undefined) return hit;
  const c = ctx();
  c.font = font;
  const w = c.measureText(text).width;
  if (widthCache.size > 6000) widthCache.clear();
  widthCache.set(key, w);
  return w;
}

function isCjk(ch: string): boolean {
  return /[\u2e80-\u9fff\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]/.test(ch);
}

function tokenize(line: string): string[] {
  const tokens: string[] = [];
  let buffer = '';
  const flush = () => {
    if (buffer) {
      tokens.push(buffer);
      buffer = '';
    }
  };
  for (const ch of line) {
    if (ch === ' ' || ch === '\t') {
      flush();
      tokens.push(' ');
    } else if (isCjk(ch)) {
      flush();
      tokens.push(ch);
    } else {
      buffer += ch;
    }
  }
  flush();
  return tokens;
}

function trimEndTokens(tokens: string[]): string {
  return tokens.join('').replace(/\s+$/, '');
}

export function wrapText(
  text: string,
  maxWidth: number,
  fontSize: number,
  bold = false,
  italic = false,
): string[] {
  if (!text) return [];
  const width = Math.max(8, maxWidth);
  const paragraphs = text.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  for (const para of paragraphs) {
    if (para === '') {
      out.push('');
      continue;
    }
    const tokens = tokenize(para);
    let line: string[] = [];
    for (const token of tokens) {
      if (token === ' ') {
        if (line.length) line.push(' ');
        continue;
      }
      const candidate = trimEndTokens(line) + token;
      if (line.length === 0 || measureText(candidate, fontSize, bold, italic) <= width) {
        line.push(token);
      } else {
        const completed = trimEndTokens(line);
        if (completed) out.push(completed);
        line = [token];
      }
    }
    const completed = trimEndTokens(line);
    if (completed || out.length === 0) out.push(completed);
  }
  return out;
}

export function textBlockHeight(lines: string[], fontSize: number, lineHeight: number): number {
  return Math.max(fontSize * lineHeight, lines.length * fontSize * lineHeight) + 2;
}
