import { useMemo, useState } from 'react';
import { useEditor } from '../store';
import { getStagePlotApi, type StagePlotApi } from '../lib/agent';
import { Button, Modal, Spinner, Tabs } from './ui';
import { Icon } from './Icons';

type AgentTab = 'console' | 'api' | 'prompt';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

const DEMOS: { name: string; description: string; code: string }[] = [
  {
    name: '主唱 + 麦克风',
    description: '放置歌手与话筒架，附带标签',
    code: JSON.stringify(
      [
        { op: 'addAsset', asset: 'singer/singer.png', x: 430, y: 430, label: '主唱', labelSize: 14 },
        { op: 'addAsset', asset: 'mic_stand/Center_Vocal.png', x: 444, y: 520, label: 'LEAD VOX' },
        { op: 'addAsset', asset: 'monitor/Wedge.png', x: 520, y: 470, scale: 0.9 },
      ],
      null,
      2,
    ),
  },
  {
    name: '鼓组预设',
    description: '把整套鼓组放到舞台中心',
    code: JSON.stringify([{ op: 'addPreset', preset: 'drum-kit-setup', x: 528, y: 240 }], null, 2),
  },
  {
    name: '标题与舞台边框',
    description: '先画边框再放文字，保证层级正确',
    code: JSON.stringify(
      [
        {
          op: 'addShape',
          shape: 'rect',
          x: 56,
          y: 104,
          w: 944,
          h: 608,
          fill: '#f8fafc',
          stroke: '#94a3b8',
          dash: true,
          radius: 12,
        },
        {
          op: 'addText',
          text: 'STAGE PLOT',
          x: 64,
          y: 32,
          w: 420,
          fontSize: 28,
          bold: true,
          color: '#0f172a',
        },
        {
          op: 'addText',
          text: '乐队站位图 · StagePlotPirate',
          x: 66,
          y: 70,
          w: 460,
          fontSize: 12,
          color: '#64748b',
        },
      ],
      null,
      2,
    ),
  },
  {
    name: '放置键盘并导出',
    description: '运行后点下方「运行并导出 PNG」，一步导出成图',
    code: JSON.stringify(
      [
        { op: 'addAsset', asset: 'keyborad/NordStage88.png', x: 820, y: 180, scale: 1.1 },
        { op: 'addAsset', asset: 'mic_stand/Center_Vocal.png', x: 834, y: 290 },
      ],
      null,
      2,
    ),
  },
];

const API_GROUPS: { title: string; methods: string[] }[] = [
  {
    title: '读取',
    methods: [
      'StagePlot.getDocument() → StageDocument',
      'StagePlot.getState() → { doc, selection, view, tool, canUndo, canRedo }',
      'StagePlot.getSelection() → Item[]',
      'StagePlot.listCategories() → [{ id, name, nameZh, count }]',
      'StagePlot.listAssets(query?, category?, limit?) → [{ key, title, w, h, src }]',
      'StagePlot.getAsset(key) → CatalogAsset',
      'StagePlot.listPresets() → [{ id, nameZh, w, h, itemCount }]',
    ],
  },
  {
    title: '编辑',
    methods: [
      'StagePlot.apply(ops, { atomic: true })',
      'StagePlot.addAsset(asset, { x, y, scale, label, labelPos })',
      'StagePlot.addPreset(preset, { x, y, scale, centered })',
      'StagePlot.addText(text, { x, y, w, fontSize, color, bold })',
      'StagePlot.addShape("rect" | "ellipse", { x, y, w, h, fill, stroke, dash })',
      'StagePlot.addLine({ x1, y1, x2, y2, arrow })',
      'StagePlot.updateItems([{ id, ...patch }])',
      'StagePlot.removeItems(ids?) / duplicate(ids?) / move(ids?, dx, dy)',
      'StagePlot.select(ids) / selectAll() / clearSelection()',
      'StagePlot.align(mode, relativeTo?) / distribute("h" | "v")',
      'StagePlot.group(ids?) / ungroup(ids?) / order(mode, ids?)',
      'StagePlot.lock(ids?, true) / setVisible(ids?, false)',
      'StagePlot.setPage({ width, height, background }) / setGrid({ visible, snap, size })',
      'StagePlot.undo() / redo() / fit() / zoom(1.5)',
    ],
  },
  {
    title: '导出与文档',
    methods: [
      'StagePlot.exportPNG({ area, scale, background, download, returnDataUrl })',
      'StagePlot.exportPDF({ area, pageSize, orientation, dpi, margin, download, returnBase64 })',
      'StagePlot.toSVG({ area, background, download })',
      'StagePlot.saveJSON() / loadJSON(doc) / setDocument(doc)',
      'StagePlot.newDocument({ width, height, name }) / loadSample()',
      'StagePlot.schema() / toolDefinitions() / describe() / prompt()',
      'StagePlot.on("stageplot:change", cb) → unsubscribe',
    ],
  },
];

export function AgentDialog() {
  const open = useEditor((s) => s.agentOpen);
  const close = useEditor((s) => s.closeAgent);
  const docName = useEditor((s) => s.doc.name);
  const itemCount = useEditor((s) => s.doc.items.length);
  const [tab, setTab] = useState<AgentTab>('console');
  const [code, setCode] = useState(DEMOS[0].code);
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const [exporting, setExporting] = useState(false);

  const api = useMemo<StagePlotApi | null>(() => getStagePlotApi(), [open]);
  const docsUrl = useMemo(() => {
    try {
      return new URL('AGENT_API.md', document.baseURI).href;
    } catch {
      return 'AGENT_API.md';
    }
  }, []);

  const flash = (label: string) => {
    setCopied(label);
    window.setTimeout(() => setCopied(''), 1600);
  };

  const copy = async (label: string, text: string) => {
    const ok = await copyText(text);
    useEditor.getState().showToast(ok ? `${label}已复制` : '复制失败', {
      tone: ok ? 'success' : 'error',
    });
    if (ok) flash(label);
  };

  const runApply = () => {
    setError('');
    setOutput('');
    try {
      const parsed = JSON.parse(code.replace(/^\s*\/\/.*$/gm, '')) as unknown;
      if (!Array.isArray(parsed)) throw new Error('请输入操作数组（[…ops]）');
      const agent = getStagePlotApi();
      if (!agent) throw new Error('Agent API 尚未加载');
      const result = agent.apply(parsed as Record<string, unknown>[]);
      setOutput(JSON.stringify(result, null, 2));
      useEditor.getState().showToast('操作已执行（可撤销）', { tone: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const runExportPng = async () => {
    setError('');
    setOutput('');
    setExporting(true);
    try {
      const agent = getStagePlotApi();
      if (!agent) throw new Error('Agent API 尚未加载');
      const result = await agent.exportPNG({ download: true, scale: 2, area: 'page' });
      setOutput(JSON.stringify(result, null, 2));
      useEditor.getState().showToast('已导出 PNG', { tone: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setExporting(false);
    }
  };

  const runExportPdf = async () => {
    setError('');
    setOutput('');
    setExporting(true);
    try {
      const agent = getStagePlotApi();
      if (!agent) throw new Error('Agent API 尚未加载');
      const result = await agent.exportPDF({ download: true, pageSize: 'fit', dpi: 200 });
      setOutput(JSON.stringify(result, null, 2));
      useEditor.getState().showToast('已导出 PDF', { tone: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setExporting(false);
    }
  };

  const describe = () => api?.describe() ?? '';
  const schemaText = () => (api ? JSON.stringify(api.schema(), null, 2) : '');
  const toolsText = () => (api ? JSON.stringify(api.toolDefinitions(), null, 2) : '');
  const promptText = () => api?.prompt() ?? '';

  const footer =
    tab === 'console' ? (
      <>
        <Button variant="ghost" icon="download" disabled={exporting} onClick={runExportPng}>
          {exporting ? <Spinner size={14} /> : null}
          运行并导出 PNG
        </Button>
        <Button variant="ghost" icon="file" disabled={exporting} onClick={runExportPdf}>
          导出 PDF
        </Button>
        <span className="spacer" />
        <Button icon="close" onClick={close}>
          关闭
        </Button>
        <Button variant="primary" icon="sparkles" onClick={runApply}>
          运行 ops
        </Button>
      </>
    ) : (
      <>
        <span className="spacer" />
        <Button icon="close" onClick={close}>
          关闭
        </Button>
      </>
    );

  return (
    <Modal open={open} onClose={close} title="AI Agent 控制台" wide className="agent-modal" footer={footer}>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'console', label: '操作控制台' },
          { value: 'api', label: 'API 参考' },
          { value: 'prompt', label: 'Agent 提示词' },
        ]}
      />

      {tab === 'console' ? (
        <div className="agent-pane">
          <div className="agent-status">
            <span className={`api-dot${api ? ' on' : ''}`} />
            <span>
              {api ? 'window.StagePlot 已就绪' : 'Agent API 加载中…'} · 文档「{docName}」· {itemCount} 个对象
            </span>
            <span className="spacer" />
            <span className="muted">ops 会以一步撤销写入历史</span>
          </div>

          <div className="demo-list">
            {DEMOS.map((demo) => (
              <button
                key={demo.name}
                type="button"
                className="mini-chip"
                title={demo.description}
                onClick={() => {
                  setCode(demo.code);
                  setOutput('');
                  setError('');
                }}
              >
                {demo.name}
              </button>
            ))}
          </div>
          <p className="hint">点击示例填入下方编辑框，再点「运行 ops」执行；整批操作会作为一步写入撤销历史。</p>

          <textarea
            className="code-area"
            spellCheck={false}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            aria-label="ops JSON"
          />
          <div className="agent-toolbar">
            <Button size="sm" icon="sparkles" onClick={runApply}>
              运行 ops
            </Button>
            <Button size="sm" icon="search" onClick={() => setCode('[{ "op": "select", "all": true }]')}>
              示例：全选
            </Button>
            <Button size="sm" icon="fit" onClick={() => setCode('[{ "op": "fit" }]')}>
              示例：适应画布
            </Button>
            <span className="spacer" />
            <Button size="sm" variant="ghost" onClick={() => copy('ops 示例', code)}>
              {copied === 'ops 示例' ? '已复制' : '复制 ops'}
            </Button>
          </div>

          {error ? <div className="export-error">{error}</div> : null}
          {output ? <pre className="agent-output">{output}</pre> : null}

          <div className="agent-help">
            <h4>手机 / 外部页面调用</h4>
            <p>
              在控制台或同源 iframe 中执行 <code>StagePlot.apply([...])</code>；跨窗口时用 postMessage 发送
              <code>{`{ type: "stageplot:exec", id, ops: [...] }`}</code>，页面会回复
              <code>{`{ type: "stageplot:result", id, ok, result }`}</code>。
            </p>
            <p>
              素材键示例：<code>singer/singer.png</code>、<code>mic_stand/Center_Vocal.png</code>、
              <code>monitor/Wedge.png</code>、<code>drum-kit-setup</code>（预设）。
            </p>
          </div>
        </div>
      ) : null}

      {tab === 'api' ? (
        <div className="agent-pane">
          <div className="agent-status">
            <Icon name="code" size={15} />
            <code>window.StagePlot</code>
            <span className="muted">v{api?.version ?? '1.0.0'} · stageplot-agent/1</span>
            <span className="spacer" />
            <a className="link" href={docsUrl} target="_blank" rel="noreferrer">
              打开 AGENT_API.md
            </a>
          </div>

          {API_GROUPS.map((group) => (
            <div key={group.title}>
              <div className="api-group">{group.title}</div>
              <div className="api-list">
                {group.methods.map((method) => (
                  <div key={method} className="api-method">
                    <b>{method.split('(')[0]}</b>
                    <span>{method.slice(method.indexOf('('))}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}

          <div className="agent-toolbar">
            <Button size="sm" onClick={() => copy('API 说明', describe())}>
              复制 describe()
            </Button>
            <Button size="sm" onClick={() => copy('JSON Schema', schemaText())}>
              复制 JSON Schema
            </Button>
            <Button size="sm" onClick={() => copy('工具定义', toolsText())}>
              复制 toolDefinitions()
            </Button>
            <Button size="sm" variant="ghost" onClick={() => copy('Agent 提示词', promptText())}>
              复制提示词
            </Button>
          </div>

          <div className="agent-help">
            <h4>事件</h4>
            <p>
              <code>StagePlot.on('stageplot:change', cb)</code> 在每次提交（撤销点）时触发；
              <code>stageplot:selection</code> 在选区变化时触发。回调返回取消函数。
            </p>
            <h4>桥接协议</h4>
            <p>
              请求：<code>{`{ type: 'stageplot:exec', id, ops: [...], atomic?: true }`}</code> 或
              <code>{`{ type: 'stageplot:get', id, what: 'document' | 'state' | 'selection' | 'assets' | 'presets' | 'schema' | 'tools' }`}</code>。
              应答：<code>{`{ type: 'stageplot:result', id, ok: true, result }`}</code> /
              <code>{`{ type: 'stageplot:error', id, ok: false, error }`}</code>。
            </p>
          </div>
        </div>
      ) : null}

      {tab === 'prompt' ? (
        <div className="agent-pane">
          <p className="hint">
            把下面这段提示词粘贴给支持浏览器操作 / 函数调用的 AI Agent，它就能通过 <code>window.StagePlot</code>
            或 postMessage 完成舞台排版。
          </p>
          <textarea className="code-area prompt-area" readOnly value={promptText()} aria-label="Agent 提示词" />
          <div className="agent-toolbar">
            <Button variant="primary" icon="copy" onClick={() => copy('Agent 提示词', promptText())}>
              {copied === 'Agent 提示词' ? '已复制' : '复制提示词'}
            </Button>
            <Button icon="download" onClick={() => {
              const blob = new Blob([promptText()], { type: 'text/markdown;charset=utf-8' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'stageplot-agent-prompt.md';
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 3000);
            }}>
              下载提示词
            </Button>
          </div>
          <div className="agent-help">
            <h4>推荐调用顺序</h4>
            <ol>
              <li>getDocument() 读取页面与现有对象。</li>
              <li>listAssets('singer') / listAssets('drum') 搜索素材键。</li>
              <li>apply([...ops]) 一次性放置与排版，失败自动回滚。</li>
              <li>exportPNG({`{ download: true }`}) / exportPDF 导出。</li>
            </ol>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
