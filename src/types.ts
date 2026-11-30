export type Tool = 'select' | 'hand' | 'text' | 'rect' | 'ellipse' | 'line' | 'arrow';
export type ShapeKind = 'rect' | 'ellipse';
export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom';
export type OrderMode = 'front' | 'back' | 'forward' | 'backward';
export type LabelPos = 'bottom' | 'top' | 'center' | 'none';
export type SelectMode = 'replace' | 'add' | 'toggle';

export interface Vec {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ItemLabel {
  text: string;
  pos: LabelPos;
  size: number;
  color: string;
  bold: boolean;
}

export interface BaseItem {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  opacity: number;
  locked: boolean;
  visible: boolean;
  groupId: string | null;
  label: ItemLabel;
}

export interface ImageItem extends BaseItem {
  type: 'image';
  asset: string;
  title: string;
  src?: string;
  flipH: boolean;
  flipV: boolean;
}

export interface ShapeItem extends BaseItem {
  type: 'rect' | 'ellipse';
  fill: string;
  stroke: string;
  strokeWidth: number;
  dash: boolean;
  radius: number;
}

export interface TextItem extends BaseItem {
  type: 'text';
  text: string;
  fontSize: number;
  color: string;
  align: 'left' | 'center' | 'right';
  bold: boolean;
  italic: boolean;
  lineHeight: number;
}

export interface LineItem {
  id: string;
  type: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
  strokeWidth: number;
  dash: boolean;
  arrowStart: boolean;
  arrowEnd: boolean;
  opacity: number;
  locked: boolean;
  visible: boolean;
  groupId: string | null;
  label: ItemLabel;
}

export type Item = ImageItem | ShapeItem | TextItem | LineItem;

export interface Page {
  width: number;
  height: number;
  background: string;
}

export interface GridSettings {
  visible: boolean;
  size: number;
  snap: boolean;
}

export interface StageDocument {
  version: 1;
  app: 'stageplotpirate';
  name: string;
  page: Page;
  grid: GridSettings;
  items: Item[];
  createdAt: string;
  updatedAt: string;
}

/** User-uploaded image kept in IndexedDB and referenced by item.asset. */
export interface UploadedAsset {
  key: string;
  title: string;
  mime: string;
  w: number;
  h: number;
  src: string;
  thumb: string;
  bytes: number;
  createdAt: string;
}

/** User-saved preset: item templates relative to the preset origin. */
export interface SavedPreset {
  id: string;
  name: string;
  w: number;
  h: number;
  preview: string;
  items: Item[];
  createdAt: string;
}

export interface View {
  x: number;
  y: number;
  zoom: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface SelectionFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  center: Point;
}

export interface SceneBase {
  opacity?: number;
  rotation?: number;
  rotateCenter?: Point;
}

export interface SceneImage extends SceneBase {
  kind: 'image';
  x: number;
  y: number;
  w: number;
  h: number;
  href: string;
  flipH: boolean;
  flipV: boolean;
  assetKey: string;
  title: string;
}

export interface SceneShape extends SceneBase {
  kind: 'shape';
  shape: ShapeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  stroke: string;
  strokeWidth: number;
  dash: boolean;
  radius: number;
}

export interface SceneLine extends SceneBase {
  kind: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
  strokeWidth: number;
  dash: boolean;
  arrowStart: boolean;
  arrowEnd: boolean;
}

export interface SceneText extends SceneBase {
  kind: 'text';
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
  fontSize: number;
  lineHeight: number;
  color: string;
  align: 'left' | 'center' | 'right';
  bold: boolean;
  italic: boolean;
}

export interface SceneLabel extends SceneBase {
  kind: 'label';
  x: number;
  y: number;
  lines: string[];
  anchor: 'start' | 'middle' | 'end';
  fontSize: number;
  color: string;
  bold: boolean;
  halo: boolean;
}

export interface SceneMissing extends SceneBase {
  kind: 'missing';
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
}

export type SceneNode = SceneImage | SceneShape | SceneLine | SceneText | SceneLabel | SceneMissing;

export interface Scene {
  nodes: SceneNode[];
}

export interface ExportArea {
  x: number;
  y: number;
  w: number;
  h: number;
  source: 'page' | 'content' | 'selection';
}

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'p1' | 'p2';
