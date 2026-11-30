import type { ReactNode } from 'react';
import type { Item, SceneLine, SceneNode } from '../types';
import { buildScene, transformForNode } from '../lib/scene';
import { FONT_STACK } from '../lib/text';
import { arrowPoints } from '../lib/export';

function wrap(node: SceneNode, children: ReactNode) {
  return (
    <g opacity={node.opacity === undefined ? undefined : node.opacity} transform={transformForNode(node)}>
      {children}
    </g>
  );
}

function SceneImageNode({ node }: { node: Extract<SceneNode, { kind: 'image' }> }) {
  const cx = node.x + node.w / 2;
  const cy = node.y + node.h / 2;
  const flip =
    node.flipH || node.flipV
      ? `translate(${cx} ${cy}) scale(${node.flipH ? -1 : 1} ${node.flipV ? -1 : 1}) translate(${-cx} ${-cy})`
      : undefined;
  return wrap(
    node,
    <>
      <image
        href={node.href}
        x={node.x}
        y={node.y}
        width={node.w}
        height={node.h}
        preserveAspectRatio="none"
        transform={flip}
      />
      {node.title ? <title>{node.title}</title> : null}
    </>,
  );
}

function SceneShapeNode({ node }: { node: Extract<SceneNode, { kind: 'shape' }> }) {
  const stroke = node.strokeWidth > 0 ? node.stroke : 'none';
  const dash = node.dash ? `${Math.max(4, node.strokeWidth * 3)} ${Math.max(3, node.strokeWidth * 2)}` : undefined;
  if (node.shape === 'ellipse') {
    return wrap(
      node,
      <ellipse
        cx={node.x + node.w / 2}
        cy={node.y + node.h / 2}
        rx={node.w / 2}
        ry={node.h / 2}
        fill={node.fill}
        stroke={stroke}
        strokeWidth={node.strokeWidth}
        strokeDasharray={dash}
      />,
    );
  }
  const r = Math.min(node.radius || 0, node.w / 2, node.h / 2);
  return wrap(
    node,
    <rect
      x={node.x}
      y={node.y}
      width={node.w}
      height={node.h}
      rx={r}
      fill={node.fill}
      stroke={stroke}
      strokeWidth={node.strokeWidth}
      strokeDasharray={dash}
    />,
  );
}

function SceneLineNode({ node }: { node: SceneLine }) {
  const sw = node.strokeWidth;
  const dash = node.dash ? `${Math.max(4, sw * 3)} ${Math.max(3, sw * 2)}` : undefined;
  let x1 = node.x1;
  let y1 = node.y1;
  let x2 = node.x2;
  let y2 = node.y2;
  const arrows: ReactNode[] = [];
  if (node.arrowEnd) {
    const a = arrowPoints(x2, y2, x1, y1, sw);
    arrows.push(<polygon key="ae" points={a.points} fill={node.stroke} stroke="none" />);
    x2 = a.backX;
    y2 = a.backY;
  }
  if (node.arrowStart) {
    const a = arrowPoints(x1, y1, node.x2, node.y2, sw);
    arrows.push(<polygon key="as" points={a.points} fill={node.stroke} stroke="none" />);
    x1 = a.backX;
    y1 = a.backY;
  }
  return wrap(
    node,
    <>
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={node.stroke}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeDasharray={dash}
      />
      {arrows}
    </>,
  );
}

function SceneTextNode({ node }: { node: Extract<SceneNode, { kind: 'text' }> }) {
  const pad = 2;
  const anchor = node.align === 'center' ? 'middle' : node.align === 'right' ? 'end' : 'start';
  const x = node.align === 'center' ? node.x + node.w / 2 : node.align === 'right' ? node.x + node.w - pad : node.x + pad;
  const first = node.y + pad + node.fontSize * 0.94;
  const step = node.fontSize * node.lineHeight;
  return wrap(
    node,
    <text
      fontFamily={FONT_STACK}
      fontSize={node.fontSize}
      fontWeight={node.bold ? 700 : 400}
      fontStyle={node.italic ? 'italic' : undefined}
      fill={node.color}
      textAnchor={anchor}
      xmlSpace="preserve"
    >
      {node.lines.map((line, i) => (
        <tspan key={i} x={x} y={first + i * step}>
          {line || ' '}
        </tspan>
      ))}
    </text>,
  );
}

function SceneLabelNode({ node }: { node: Extract<SceneNode, { kind: 'label' }> }) {
  const first = node.y + node.fontSize * 0.94;
  const step = node.fontSize * 1.25;
  return wrap(
    node,
    <text
      fontFamily={FONT_STACK}
      fontSize={node.fontSize}
      fontWeight={node.bold ? 700 : 400}
      fill={node.color}
      textAnchor={node.anchor}
      xmlSpace="preserve"
      stroke={node.halo ? '#ffffff' : undefined}
      strokeWidth={node.halo ? Math.max(2.2, node.fontSize * 0.2) : undefined}
      strokeLinejoin="round"
      paintOrder="stroke"
    >
      {node.lines.map((line, i) => (
        <tspan key={i} x={node.x} y={first + i * step}>
          {line || ' '}
        </tspan>
      ))}
    </text>,
  );
}

function SceneMissingNode({ node }: { node: Extract<SceneNode, { kind: 'missing' }> }) {
  const lines = node.text.split('\n');
  const fs = Math.max(10, Math.min(16, node.w / 8));
  return wrap(
    node,
    <>
      <rect x={node.x} y={node.y} width={node.w} height={node.h} fill="#f8fafc" stroke="#94a3b8" strokeDasharray="4 4" />
      <text fontFamily={FONT_STACK} fontSize={fs} fill="#94a3b8" textAnchor="middle">
        {lines.map((line, i) => (
          <tspan
            key={i}
            x={node.x + node.w / 2}
            y={node.y + node.h / 2 - (lines.length - 1) * fs * 0.6 + i * fs * 1.2}
          >
            {line}
          </tspan>
        ))}
      </text>
    </>,
  );
}

function SceneNodeView({ node }: { node: SceneNode }) {
  switch (node.kind) {
    case 'image':
      return <SceneImageNode node={node} />;
    case 'shape':
      return <SceneShapeNode node={node} />;
    case 'line':
      return <SceneLineNode node={node} />;
    case 'text':
      return <SceneTextNode node={node} />;
    case 'label':
      return <SceneLabelNode node={node} />;
    case 'missing':
      return <SceneMissingNode node={node} />;
  }
}

export function SceneView({ items }: { items: Item[] }) {
  const scene = buildScene(items);
  return (
    <g className="scene-layer">
      {scene.nodes.map((node, i) => (
        <SceneNodeView key={i} node={node} />
      ))}
    </g>
  );
}
