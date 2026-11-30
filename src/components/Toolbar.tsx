import { useEditor } from '../store';
import type { Tool } from '../types';
import { useIsTablet } from '../lib/hooks';
import { IconButton } from './ui';
import type { IconName } from './Icons';

const TOOL_ITEMS: { tool: Tool; icon: IconName; label: string; key: string }[] = [
  { tool: 'select', icon: 'select', label: '选择', key: 'V' },
  { tool: 'hand', icon: 'hand', label: '平移画布', key: 'H' },
  { tool: 'text', icon: 'text', label: '文字', key: 'T' },
  { tool: 'rect', icon: 'rect', label: '矩形', key: 'R' },
  { tool: 'ellipse', icon: 'ellipse', label: '椭圆', key: 'O' },
  { tool: 'line', icon: 'line', label: '直线', key: 'L' },
  { tool: 'arrow', icon: 'arrow', label: '箭头', key: 'A' },
];

export function Toolbar() {
  const tool = useEditor((s) => s.tool);
  const grid = useEditor((s) => s.doc.grid);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const rightOpen = useEditor((s) => s.rightOpen);
  const isTablet = useIsTablet();
  const st = () => useEditor.getState();

  return (
    <div className="toolbar" role="toolbar" aria-label="工具栏">
      <IconButton icon="undo" label="撤销 (Ctrl+Z)" disabled={!canUndo} onClick={() => st().undo()} />
      <IconButton icon="redo" label="重做 (Ctrl+Shift+Z)" disabled={!canRedo} onClick={() => st().redo()} />
      <span className="divider" />
      {TOOL_ITEMS.map((item) => (
        <IconButton
          key={item.tool}
          icon={item.icon}
          label={`${item.label} (${item.key})`}
          active={tool === item.tool}
          onClick={() => st().setTool(item.tool)}
        />
      ))}
      <span className="divider" />
      <IconButton
        icon="grid"
        label="显示网格"
        active={grid.visible}
        onClick={() => st().setGrid({ visible: !grid.visible })}
      />
      <IconButton
        icon="magnet"
        label="吸附到网格"
        active={grid.snap}
        onClick={() => st().setGrid({ snap: !grid.snap })}
      />
      {isTablet ? (
        <>
          <span className="divider" />
          <IconButton
            icon="panelRight"
            label="属性面板"
            active={rightOpen}
            onClick={() => st().setRightOpen(!rightOpen)}
          />
        </>
      ) : null}
    </div>
  );
}
