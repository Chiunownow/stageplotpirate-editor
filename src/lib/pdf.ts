function u16(n: number): number[] {
  return [(n >> 8) & 0xff, n & 0xff];
}

function asciiToBytes(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export interface PdfImagePage {
  jpeg: Uint8Array;
  imageWidth: number;
  imageHeight: number;
  pageWidth: number;
  pageHeight: number;
  imageX: number;
  imageY: number;
  imageDrawWidth: number;
  imageDrawHeight: number;
}

/**
 * Minimal PDF writer: one page, one baseline JPEG (DCTDecode).
 * All dimensions are PDF points; image coordinates are measured from the top-left.
 */
export function buildPdf(page: PdfImagePage): Uint8Array {
  const {
    jpeg,
    imageWidth,
    imageHeight,
    pageWidth,
    pageHeight,
    imageX,
    imageY,
    imageDrawWidth,
    imageDrawHeight,
  } = page;
  const content = `q\n${imageDrawWidth.toFixed(3)} 0 0 ${imageDrawHeight.toFixed(3)} ${imageX.toFixed(3)} ${(pageHeight - imageY - imageDrawHeight).toFixed(3)} cm\n/Im0 Do\nQ\n`;
  const contentBytes = asciiToBytes(content);
  const creationDate = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + 'Z';

  const objects: Uint8Array[] = [];
  // Each entry is one complete PDF object body (a stream object's body includes
  // its own header, raw data and "endstream").
  const add = (...parts: (string | Uint8Array)[]) => {
    objects.push(concat(parts.map((part) => (typeof part === 'string' ? asciiToBytes(part) : part))));
  };

  // 1 catalog, 2 pages, 3 page, 4 image, 5 content, 6 info
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  add(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(3)} ${pageHeight.toFixed(3)}] /Resources << /XObject << /Im0 4 0 R >> /ProcSet [/PDF /ImageC] >> /Contents 5 0 R >>`,
  );
  const imageHeader =
    `<< /Type /XObject /Subtype /Image /Width ${imageWidth} /Height ${imageHeight} ` +
    `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`;
  add(imageHeader, jpeg, '\nendstream');
  add(`<< /Length ${contentBytes.length} >>\nstream\n`, contentBytes, '\nendstream');
  add(`<< /Title (StagePlotPirate - Stage Plot) /Producer (StagePlotPirate) /Creator (StagePlotPirate) /CreationDate (D:${creationDate}) >>`);

  const header = asciiToBytes('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const offsets: number[] = [];
  let cursor = header.length;
  const chunks: Uint8Array[] = [header];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(cursor);
    const prefix = asciiToBytes(`${i + 1} 0 obj\n`);
    const suffix = asciiToBytes('\nendobj\n');
    chunks.push(prefix, objects[i], suffix);
    cursor += prefix.length + objects[i].length + suffix.length;
  }
  const xrefStart = cursor;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    xref += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  chunks.push(asciiToBytes(xref));
  return concat(chunks);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  return base64ToBytes(dataUrl.split(',')[1] || '');
}

export const PDF_PAGE_SIZES = {
  a4: { width: 595.28, height: 841.89, name: 'A4' },
  a3: { width: 841.89, height: 1190.55, name: 'A3' },
  letter: { width: 612, height: 792, name: 'Letter' },
} as const;

export function sizeToUint8(value: number): [number, number] {
  return [u16(value)[0], u16(value)[1]];
}
