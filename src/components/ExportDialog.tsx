import { useEffect, useMemo, useState } from 'react';
import { useEditor } from '../store';
import type { ExportTab } from '../store';
import {
  downloadBlob,
  downloadDataUrl,
  renderPdf,
  renderPng,
  resolveExportArea,
  sanitizeFilename,
  toSvgString,
} from '../lib/export';
import { Button, Field, Modal, NumberField, Segmented, Spinner, Tabs, TextField } from './ui';

type Area = 'page' | 'content' | 'selection';
type Busy = null | 'png' | 'copy' | 'pdf' | 'svg';

const AREA_OPTIONS: { value: Area; label: string }[] = [
  { value: 'page', label: '整页' },
  { value: 'content', label: '内容' },
  { value: 'selection', label: '选区' },
];

function effectiveScale(scale: number, w: number, h: number): number {
  let s = Math.min(scale, 12000 / Math.max(1, w, h));
  s = Math.min(s, Math.sqrt(90_000_000 / Math.max(1, w * h)));
  return Math.max(0.05, s);
}

function formatSize(w: number, h: number): string {
  return `${Math.round(w)} × ${Math.round(h)}`;
}

export function ExportDialog() {
  const doc = useEditor((s) => s.doc);
  const selection = useEditor((s) => s.selection);
  const open = useEditor((s) => s.exportOpen);
  const tab = useEditor((s) => s.exportTab);
  const close = useEditor((s) => s.closeExport);
  const setTab = (next: ExportTab) => useEditor.setState({ exportTab: next });
  const st = () => useEditor.getState();

  const [area, setArea] = useState<Area>('page');
  const [scale, setScale] = useState(2);
  const [background, setBackground] = useState<'page' | 'transparent'>('page');
  const [pngName, setPngName] = useState('');
  const [pdfArea, setPdfArea] = useState<Area>('page');
  const [pageSize, setPageSize] = useState<'fit' | 'a4' | 'a3' | 'letter'>('fit');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [dpi, setDpi] = useState(200);
  const [margin, setMargin] = useState(28);
  const [pdfName, setPdfName] = useState('');
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setNotice('');
    setPngName(doc.name);
    setPdfName(doc.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (area === 'selection' && !selection.length) setArea('page');
    if (pdfArea === 'selection' && !selection.length) setPdfArea('page');
  }, [area, pdfArea, selection.length]);

  const pngArea = useMemo(
    () => resolveExportArea(doc, { area, selectionIds: selection }),
    [doc, area, selection],
  );
  const pdfAreaRect = useMemo(
    () => resolveExportArea(doc, { area: pdfArea, selectionIds: selection }),
    [doc, pdfArea, selection],
  );
  const scaleInfo = effectiveScale(scale, pngArea.w, pngArea.h);
  const noSelection = selection.length === 0;

  const run = async (kind: Busy, task: () => Promise<void>) => {
    setBusy(kind);
    setError('');
    setNotice('');
    try {
      await task();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      st().showToast(`导出失败：${message}`, { tone: 'error', duration: 4000 });
    } finally {
      setBusy(null);
    }
  };

  const exportPng = () =>
    run('png', async () => {
      const result = await renderPng(doc, {
        area,
        selectionIds: selection,
        scale,
        background: background === 'transparent' ? 'transparent' : 'page',
        filename: pngName.trim() || doc.name,
      });
      downloadDataUrl(result.dataUrl, result.filename);
      setNotice(`已导出 ${result.filename} · ${formatSize(result.width, result.height)} px · ${result.scale.toFixed(2)}×`);
      st().showToast('PNG 已导出', { tone: 'success' });
    });

  const copyPng = () =>
    run('copy', async () => {
      const result = await renderPng(doc, {
        area,
        selectionIds: selection,
        scale,
        background: background === 'transparent' ? 'transparent' : 'page',
        filename: pngName.trim() || doc.name,
      });
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        throw new Error('当前浏览器不支持写入剪贴板');
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': result.blob })]);
      setNotice(`已复制 PNG（${formatSize(result.width, result.height)} px）到剪贴板`);
      st().showToast('PNG 已复制到剪贴板', { tone: 'success' });
    });

  const exportSvg = () =>
    run('svg', async () => {
      const result = await toSvgString(doc, {
        area,
        selectionIds: selection,
        background: background === 'transparent' ? 'transparent' : 'page',
      });
      const filename = `${sanitizeFilename(pngName.trim() || doc.name)}${area === 'selection' ? '-selection' : ''}.svg`;
      downloadBlob(new Blob([result.svg], { type: 'image/svg+xml;charset=utf-8' }), filename);
      setNotice(`已导出 ${filename} · ${formatSize(result.area.w, result.area.h)}`);
      st().showToast('SVG 已导出', { tone: 'success' });
    });

  const exportPdf = () =>
    run('pdf', async () => {
      const result = await renderPdf(doc, {
        area: pdfArea,
        selectionIds: selection,
        pageSize,
        orientation,
        dpi,
        margin: pageSize === 'fit' ? 0 : margin,
        filename: pdfName.trim() || doc.name,
      });
      downloadBlob(new Blob([result.bytes.buffer.slice(result.bytes.byteOffset, result.bytes.byteOffset + result.bytes.byteLength) as ArrayBuffer], { type: 'application/pdf' }), result.filename);
      setNotice(
        `已导出 ${result.filename} · 页面 ${result.pageWidth.toFixed(1)} × ${result.pageHeight.toFixed(1)} pt · ${dpi} DPI`,
      );
      st().showToast('PDF 已导出', { tone: 'success' });
    });

  const footer =
    tab === 'png' ? (
      <>
        <Button variant="ghost" icon="code" disabled={busy !== null} onClick={exportSvg}>
          {busy === 'svg' ? <Spinner size={14} /> : null}
          下载 SVG
        </Button>
        <span className="spacer" />
        <Button icon="copy" disabled={busy !== null} onClick={copyPng}>
          {busy === 'copy' ? <Spinner size={14} /> : null}
          复制 PNG
        </Button>
        <Button variant="primary" icon="download" disabled={busy !== null} onClick={exportPng}>
          {busy === 'png' ? <Spinner size={14} /> : null}
          导出 PNG
        </Button>
      </>
    ) : (
      <>
        <span className="spacer" />
        <Button icon="close" onClick={close}>
          关闭
        </Button>
        <Button variant="primary" icon="download" disabled={busy !== null} onClick={exportPdf}>
          {busy === 'pdf' ? <Spinner size={14} /> : null}
          导出 PDF
        </Button>
      </>
    );

  return (
    <Modal
      open={open}
      onClose={close}
      title="导出"
      wide
      className="export-modal"
      footer={footer}
      bodyClassName="export-body"
    >
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'png', label: 'PNG 图片' },
          { value: 'pdf', label: 'PDF 文档' },
        ]}
      />

      {tab === 'png' ? (
        <div className="export-pane">
          <div className="export-preview">
            <div className="export-stat">
              <b>{formatSize(pngArea.w * scaleInfo, pngArea.h * scaleInfo)}</b>
              输出像素
            </div>
            <div className="export-stat">
              <b>{formatSize(pngArea.w, pngArea.h)}</b>
              画布范围 (px)
            </div>
            <div className="export-stat">
              <b>{scaleInfo.toFixed(2)}×</b>
              实际倍率{scaleInfo < scale - 0.001 ? '（已限制）' : ''}
            </div>
          </div>

          <div className="export-grid">
            <Field label="导出范围">
              <Segmented
                value={area}
                options={AREA_OPTIONS.map((o) => ({
                  ...o,
                  disabled: o.value === 'selection' && noSelection,
                  title: o.value === 'selection' && noSelection ? '请先选择对象' : o.label,
                }))}
                onChange={setArea}
              />
            </Field>
            <Field label="像素倍率" hint="倍率越高越清晰，文件也越大；超大画布会自动限制">
              <div className="inline-row">
                <NumberField value={scale} min={0.25} max={8} step={0.5} precision={2} suffix="×" onChange={setScale} />
                {[1, 2, 3, 4].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`mini-chip${Math.abs(scale - value) < 0.001 ? ' active' : ''}`}
                    onClick={() => setScale(value)}
                  >
                    {value}×
                  </button>
                ))}
              </div>
            </Field>
          </div>

          <div className="export-grid">
            <Field label="背景">
              <Segmented
                value={background}
                options={[
                  { value: 'page', label: `页面底色` },
                  { value: 'transparent', label: '透明' },
                ]}
                onChange={setBackground}
              />
            </Field>
            <Field label="文件名">
              <TextField value={pngName} onChange={setPngName} placeholder={doc.name} />
            </Field>
          </div>

          <p className="export-note">
            PNG 会嵌入全部图片素材，可直接分享到群聊或插入文档。透明背景适合叠加到海报模板。
          </p>
          {notice ? <div className="export-success">{notice}</div> : null}
          {error ? <div className="export-error">{error}</div> : null}
        </div>
      ) : (
        <div className="export-pane">
          <div className="export-preview">
            <div className="export-stat">
              <b>{formatSize(pdfAreaRect.w, pdfAreaRect.h)}</b>
              画布范围 (px)
            </div>
            <div className="export-stat">
              <b>{pageSize === 'fit' ? '贴合画布' : pageSize.toUpperCase()}</b>
              页面尺寸
            </div>
            <div className="export-stat">
              <b>{dpi} DPI</b>
              打印清晰度
            </div>
          </div>

          <div className="export-grid">
            <Field label="导出范围">
              <Segmented
                value={pdfArea}
                options={AREA_OPTIONS.map((o) => ({
                  ...o,
                  disabled: o.value === 'selection' && noSelection,
                  title: o.value === 'selection' && noSelection ? '请先选择对象' : o.label,
                }))}
                onChange={setPdfArea}
              />
            </Field>
            <Field label="页面尺寸">
              <Segmented
                value={pageSize}
                options={[
                  { value: 'fit', label: '贴合' },
                  { value: 'a4', label: 'A4' },
                  { value: 'a3', label: 'A3' },
                  { value: 'letter', label: 'Letter' },
                ]}
                onChange={setPageSize}
              />
            </Field>
          </div>

          <div className="export-grid">
            <Field label="纸张方向">
              <Segmented
                value={orientation}
                options={[
                  { value: 'auto', label: '自动' },
                  { value: 'landscape', label: '横向' },
                  { value: 'portrait', label: '纵向' },
                ]}
                onChange={setOrientation}
              />
            </Field>
            <Field label="页边距" hint={pageSize === 'fit' ? '贴合模式下页边距为 0' : '单位：pt'}>
              <NumberField
                value={margin}
                min={0}
                max={120}
                suffix="pt"
                disabled={pageSize === 'fit'}
                onChange={setMargin}
              />
            </Field>
          </div>

          <div className="export-grid">
            <Field label="图像清晰度">
              <Segmented
                value={String(dpi)}
                options={[
                  { value: '150', label: '150' },
                  { value: '200', label: '200' },
                  { value: '300', label: '300' },
                  { value: '450', label: '450' },
                ]}
                onChange={(v) => setDpi(Number(v))}
              />
            </Field>
            <Field label="文件名">
              <TextField value={pdfName} onChange={setPdfName} placeholder={doc.name} />
            </Field>
          </div>

          <p className="export-note">
            PDF 以高分辨率图像嵌入页面，适合打印和彩排分发。A4/A3 会自动按画布比例缩放并居中。
          </p>
          {notice ? <div className="export-success">{notice}</div> : null}
          {error ? <div className="export-error">{error}</div> : null}
        </div>
      )}
    </Modal>
  );
}
