import { useMemo } from 'react';
import { useEditor } from '../store';
import type { HelpTab } from '../store';
import { getStagePlotApi } from '../lib/agent';
import { REPO_LABEL, REPO_URL, UPSTREAM_URL } from '../lib/links';
import { Button, Tabs } from './ui';
import { Logo, Icon } from './Icons';
import { Modal } from './ui';

const SHORTCUTS: { title: string; rows: [string, string][] }[] = [
  {
    title: '文件与导出',
    rows: [
      ['Ctrl / ⌘ + S', '保存文档 JSON'],
      ['Ctrl / ⌘ + E', '打开导出面板'],
      ['?', '打开帮助'],
    ],
  },
  {
    title: '编辑',
    rows: [
      ['Ctrl / ⌘ + Z', '撤销'],
      ['Ctrl / ⌘ + Shift + Z', '重做（也支持 Ctrl + Y）'],
      ['Ctrl / ⌘ + C / X / V', '复制 / 剪切 / 粘贴（可跨标签页）'],
      ['Ctrl / ⌘ + D', '创建副本'],
      ['Delete / Backspace', '删除所选对象'],
      ['方向键 / Shift + 方向键', '微调 1px / 10px'],
      ['Enter / F2', '编辑所选文字 / 标签'],
      ['双击对象或空白', '就地编辑 / 新建文字'],
    ],
  },
  {
    title: '选择与变换',
    rows: [
      ['拖动空白处', '框选'],
      ['Shift + 点击', '加选 / 减选'],
      ['Ctrl / ⌘ + A', '全选'],
      ['拖动对象', '移动（自动吸附）'],
      ['Alt + 拖动', '临时关闭吸附'],
      ['Shift + 拖动', '保持水平 / 垂直'],
      ['拖动手柄', '缩放（Shift 等比；多选/组合整体等比）'],
      ['拖动旋转柄', '旋转（Shift 15° 吸附）'],
      ['双击空白 / 拖拽素材', '添加素材或文字'],
    ],
  },
  {
    title: '排列与图层',
    rows: [
      ['Ctrl / ⌘ + G', '组合'],
      ['Ctrl / ⌘ + Shift + G', '取消组合'],
      ['Ctrl / ⌘ + ]', '置于顶层'],
      ['Ctrl / ⌘ + [', '置于底层'],
      ['Ctrl / ⌘ + L', '锁定 / 解锁'],
      ['右键 / 长按', '上下文菜单'],
    ],
  },
  {
    title: '视图与工具',
    rows: [
      ['空格 + 拖动 / 中键拖动', '平移画布'],
      ['鼠标滚轮 / 双指滑动', '平移画布'],
      ['Ctrl / ⌘ + 滚轮', '缩放'],
      ['双指捏合', '缩放并平移'],
      ['Ctrl / ⌘ + 0', '适应画布'],
      ['Ctrl / ⌘ + 1', '实际大小 100%'],
      ['Ctrl / ⌘ + = / -', '放大 / 缩小'],
      ['V / H / T / R / O / L / A', '选择 / 平移 / 文字 / 矩形 / 椭圆 / 直线 / 箭头'],
      ['Esc', '取消选择 / 关闭菜单'],
    ],
  },
];

export function HelpDialog() {
  const open = useEditor((s) => s.helpOpen);
  const tab = useEditor((s) => s.helpTab);
  const close = useEditor((s) => s.closeHelp);
  const openHelp = useEditor((s) => s.openHelp);
  const openAgent = useEditor((s) => s.openAgent);

  const docsUrl = useMemo(() => {
    try {
      return new URL('AGENT_API.md', document.baseURI).href;
    } catch {
      return 'AGENT_API.md';
    }
  }, []);

  return (
    <Modal
      open={open}
      onClose={close}
      title="帮助与关于"
      wide
      className="help-modal"
      footer={
        <>
          <span className="spacer" />
          <Button onClick={close}>关闭</Button>
        </>
      }
    >
      <Tabs
        value={tab as HelpTab}
        onChange={(v) => openHelp(v)}
        options={[
          { value: 'shortcuts', label: '快捷键' },
          { value: 'agent', label: 'AI Agent' },
          { value: 'about', label: '关于与素材' },
        ]}
      />

      {tab === 'shortcuts' ? (
        <div className="shortcut-grid">
          {SHORTCUTS.map((group) => (
            <div className="shortcut-section" key={group.title}>
              <h4>{group.title}</h4>
              {group.rows.map(([keys, action]) => (
                <div className="shortcut-row" key={keys + action}>
                  <span>{action}</span>
                  <span className="shortcut-keys">
                    {keys.split(' / ').map((part) => (
                      <kbd key={part}>{part}</kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          ))}
          <p className="hint">移动端：单指拖动平移，双指捏合缩放；长按对象或空白处呼出菜单。</p>
        </div>
      ) : null}

      {tab === 'agent' ? (
        <div className="about-pane">
          <div className="about-hero">
            <span className="about-icon">
              <Icon name="sparkles" size={22} />
            </span>
            <div>
              <h3>内置 AI Agent API</h3>
              <p>window.StagePlot · postMessage 桥 · 工具定义 · JSON Schema</p>
            </div>
          </div>
          <ul className="about-list">
            <li>
              浏览器控制台或同源脚本可直接调用 <code>StagePlot.apply([...ops])</code>、<code>exportPNG()</code>、
              <code>exportPDF()</code>。
            </li>
            <li>
              跨窗口使用 <code>postMessage</code>：发送 <code>{`{ type: 'stageplot:exec', id, ops }`}</code>，
              页面回复 <code>{`{ type: 'stageplot:result', id, ok, result }`}</code>。
            </li>
            <li>
              通过 <code>StagePlot.toolDefinitions()</code> 获取函数调用定义；<code>StagePlot.schema()</code> 获取文档
              JSON Schema；<code>StagePlot.prompt()</code> 获取可直接粘贴的系统提示词。
            </li>
            <li>所有 apply 操作默认合并为一步撤销，失败自动回滚。</li>
          </ul>
          <div className="agent-toolbar">
            <Button variant="primary" icon="sparkles" onClick={() => { close(); openAgent(); }}>
              打开 Agent 控制台
            </Button>
            <a className="btn" href={docsUrl} target="_blank" rel="noreferrer">
              <Icon name="external" size={15} />
              AGENT_API.md
            </a>
            <Button
              icon="copy"
              onClick={async () => {
                const api = getStagePlotApi();
                const text = api?.prompt() ?? '';
                try {
                  await navigator.clipboard.writeText(text);
                  useEditor.getState().showToast('Agent 提示词已复制', { tone: 'success' });
                } catch {
                  useEditor.getState().showToast('复制失败，请在 Agent 控制台中复制', { tone: 'error' });
                }
              }}
            >
              复制 Agent 提示词
            </Button>
          </div>
        </div>
      ) : null}

      {tab === 'about' ? (
        <div className="about-pane">
          <div className="about-hero">
            <Logo size={72} variant="full" />
            <div>
              <h3>StagePlotPirate</h3>
              <p>舞台站位图编辑器 · v1.0.0</p>
            </div>
          </div>
          <p className="hint">
            为乐队、活动执行与演出技术团队设计的轻量舞台站位图工具。支持拖拽、吸附、旋转、组合、图层、
            移动端手势以及 AI Agent 自动化。
          </p>
          <p className="hint">
            名称是对 <strong>StagePlotPirate</strong> 项目与已停更的 <strong>StagePlotPro</strong> 的致敬：
            沿用经典素材语言，重建为现代编辑器。
          </p>
          <h4 className="about-title">开源仓库</h4>
          <p className="hint">
            本项目已开源，欢迎 Star、提交 Issue 或 PR：
            <a className="link repo-url" href={REPO_URL} target="_blank" rel="noreferrer">
              {REPO_LABEL}
            </a>
          </p>
          <h4 className="about-title">素材来源与许可</h4>
          <ul className="about-list">
            <li>
              内置素材来自{' '}
              <a className="link" href={UPSTREAM_URL} target="_blank" rel="noreferrer">
                StagePlotPirate
              </a>{' '}
              （StagePlotPro 素材的移植整理，MIT License）。共 33 类、1889 个灰度素材与 5 套组合预设。
            </li>
            <li>StagePlotPro 素材版权归原作者所有；使用与再分发请遵守 MIT 许可与来源项目说明。</li>
            <li>本工具为独立项目，与 StagePlotPirate / StagePlotPro 权利方无隶属关系。</li>
            <li>文档与偏好保存在本机浏览器（localStorage），不会上传服务器。</li>
          </ul>
          <h4 className="about-title">技术栈</h4>
          <p className="hint">
            React 18 · TypeScript · Vite · Zustand · 原生 SVG 渲染与导出（PNG / PDF / SVG）。无 UI 框架、无追踪脚本。
          </p>
          <div className="agent-toolbar">
            <a className="btn" href={REPO_URL} target="_blank" rel="noreferrer">
              <Icon name="github" size={15} />
              GitHub 仓库
            </a>
            <a className="btn" href={UPSTREAM_URL} target="_blank" rel="noreferrer">
              <Icon name="external" size={15} />
              StagePlotPirate
            </a>
            <Button
              icon="trash"
              variant="ghost"
              onClick={() => {
                close();
                useEditor.getState().confirm({
                  title: '清除本地数据？',
                  message: '将删除自动保存、最近素材与面板偏好，并重新加载示例舞台。',
                  confirmLabel: '清除',
                  danger: true,
                  onConfirm: () => {
                    try {
                      localStorage.removeItem('stageplot:autosave:v1');
                      localStorage.removeItem('stageplot:recent');
                      localStorage.removeItem('stageplot:categoryOpen');
                    } catch {
                      /* ignore */
                    }
                    useEditor.getState().loadSample();
                    useEditor.getState().showToast('本地数据已清除', { tone: 'success' });
                  },
                });
              }}
            >
              清除本地数据
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
