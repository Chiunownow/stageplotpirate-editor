import { useEffect, useState } from 'react';
import { useEditor } from '../store';
import { REPO_URL } from '../lib/links';
import { Icon } from './Icons';

export function StatusBar() {
  const doc = useEditor((s) => s.doc);
  const selection = useEditor((s) => s.selection);
  const view = useEditor((s) => s.view);
  const tool = useEditor((s) => s.tool);
  const [apiReady, setApiReady] = useState(false);

  useEffect(() => {
    const onReady = () => setApiReady(true);
    onReady();
    window.addEventListener('stageplot:api-ready', onReady);
    return () => window.removeEventListener('stageplot:api-ready', onReady);
  }, []);

  const toolHints: Record<string, string> = {
    select: '拖动框选 · Shift 加选 · 双击编辑文字/标签 · 右键更多',
    hand: '拖动平移画布',
    text: '点击画布添加文字',
    rect: '拖动绘制矩形 · Shift 正方形',
    ellipse: '拖动绘制椭圆 · Shift 正圆',
    line: '拖动绘制直线 · Shift 水平/垂直',
    arrow: '拖动绘制箭头',
  };

  return (
    <footer className="statusbar">
      <span className="status-item">
        <Icon name="layers" size={12} />
        {doc.items.length} 个对象
        {selection.length ? ` · 已选 ${selection.length}` : ''}
      </span>
      <span className="status-item">
        {doc.page.width} × {doc.page.height}
      </span>
      <span className="status-hint">{toolHints[tool]}</span>
      <span className="spacer" />
      <span className="status-item" title="网格与吸附">
        <Icon name="grid" size={12} /> {doc.grid.size}px
        <span className="status-sub">
          <Icon name="magnet" size={12} />
          {doc.grid.snap ? '开' : '关'}
        </span>
      </span>
      <button
        type="button"
        className="status-item status-btn"
        onClick={() => useEditor.getState().openAgent()}
        title="AI Agent API 状态"
      >
        <span className={`api-dot${apiReady ? ' on' : ''}`} />
        Agent API {apiReady ? '就绪' : '加载中'}
      </button>
      <a
        className="status-item status-link"
        href={REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        title="GitHub 开源仓库"
      >
        <Icon name="github" size={12} />
        GitHub
      </a>
      <span className="status-item">{Math.round(view.zoom * 100)}%</span>
    </footer>
  );
}
