# StagePlotPirate · Agent API v1

> 版本 **1.0.0** · 协议标识 `stageplot-agent/1` · 全局入口 `window.StagePlot`

StagePlotPirate 内置一套可直接被脚本、浏览器控制台或 AI Agent 调用的编辑 API。
页面加载后，`window.StagePlot` 即已就绪，并会在 `window` 上派发一次 `stageplot:api-ready` 事件。

配套文件（随应用发布，相对页面路径）：

| 文件 | 内容 |
| --- | --- |
| [`agent-tools.json`](./agent-tools.json) | 6 个函数调用工具定义（OpenAI / Anthropic tool schema 风格） |
| [`agent-schema.json`](./agent-schema.json) | 舞台文档 JSON Schema（含 `x-ops` 操作说明） |
| [`stageplot-agent-prompt.md`](./stageplot-agent-prompt.md) | 可直接粘贴给 Agent 的系统提示词 |

---

## 1. 快速开始

### 浏览器控制台 / 同源脚本

```js
// 读取
const doc = StagePlot.getDocument();
console.log(doc.page, doc.items.length);

// 搜索素材
StagePlot.listAssets('wedge');
StagePlot.listAssets('drum', 'drum-kit', 20);

// 原子执行一组操作（整组 = 一步撤销，失败自动回滚）
await StagePlot.apply([
  { op: 'addShape', shape: 'rect', x: 48, y: 112, w: 960, h: 612, fill: '#f8fafc', stroke: '#94a3b8', dash: true, radius: 10 },
  { op: 'addText', text: 'NIGHT SHOW', x: 64, y: 34, w: 620, fontSize: 24, bold: true },
  { op: 'addPreset', preset: 'drum-kit-setup', x: 528, y: 300, scale: 0.9 },
  { op: 'addAsset', asset: 'singer/singer.png', x: 496, y: 448, w: 64, label: '主唱', labelSize: 13 },
  { op: 'addAsset', asset: 'mic_stand/Center_Vocal.png', x: 506, y: 516, w: 34 },
]);

// 导出
await StagePlot.exportPNG({ download: true, scale: 2 });
await StagePlot.exportPDF({ download: true, pageSize: 'fit', dpi: 200 });
```

### iframe / 外部窗口（postMessage）

```js
// 宿主页面 → 舞台编辑器 iframe（必须同源）
iframe.contentWindow.postMessage({ type: 'stageplot:ping', id: 'p1' }, editorOrigin);
iframe.contentWindow.postMessage({ type: 'stageplot:get', id: 'g1', what: 'document' }, editorOrigin);
iframe.contentWindow.postMessage(
  { type: 'stageplot:exec', id: 'e1', ops: [{ op: 'select', all: true }] },
  editorOrigin,
);

// 监听应答
window.addEventListener('message', (e) => {
  if (e.origin !== editorOrigin) return;
  if (e.data?.type === 'stageplot:result' && e.data.id === 'g1') console.log(e.data.result);
  if (e.data?.type === 'stageplot:error') console.error(e.data.error);
});
```

> 安全限制：桥接只接受**同源窗口**的消息（`file://` 页面允许 `null` / `file:` 来源）。
> 其他来源发来的 `stageplot:*` 请求会被静默忽略。跨域集成请把编辑器部署在同一来源下，
> 或在编辑器页面内直接调用 `window.StagePlot`。

---

## 2. 坐标与数据模型

- 单位：舞台像素（px），原点在页面**左上角**，x 向右、y 向下。
- 默认页面：`1056 × 816`（Letter 横向、96 DPI 对应点尺寸）。
- 图片/图形/文字：`x, y` 为左上角，`w, h` 为宽高，支持 `rotation`（0–360）。
- 连线：使用 `x1, y1, x2, y2` 两个端点，没有 `w/h`。
- 预设组合：`x, y` 默认为**组合包围盒中心**；传 `centered:false` 可改为左上角。
- 标签：所有非文字对象都带 `label`（`text/pos/size/color/bold`），`pos` 为 `bottom | top | center | none`。
- 图层顺序：`items` 数组尾部在最上层；`order` 操作可调整。

```ts
interface StageDocument {
  version: 1;
  app: 'stageplotpirate';
  name: string;
  page: { width: number; height: number; background: string };
  grid: { visible: boolean; size: number; snap: boolean };
  items: Item[]; // image | rect | ellipse | text | line
  createdAt: string;
  updatedAt: string;
}
```

完整字段见 [`agent-schema.json`](./agent-schema.json)。

---

## 3. 读取方法

| 方法 | 说明 | 返回 |
| --- | --- | --- |
| `StagePlot.getDocument()` | 当前文档深拷贝 | `StageDocument` |
| `StagePlot.getState()` | 文档 + 选区 + 视图 + 工具 + 撤销状态 | `{ doc, selection, view, tool, canUndo, canRedo, committedRev }` |
| `StagePlot.getSelection()` | 当前选中的对象 | `Item[]` |
| `StagePlot.setSelection(ids, { expandGroups = true })` | 设置选区 | `string[]` |
| `StagePlot.listCategories()` | 33 个素材分类；上传过自定义素材时额外包含 `custom` | `{ id, name, nameZh, count }[]` |
| `StagePlot.listAssets(query?, category?, limit = 80)` | 搜索素材（limit 上限 500），自定义素材排在最前 | `{ key, title, category, categoryZh, w, h, src, thumb }[]` |
| `StagePlot.getAsset(key)` | 单个素材信息（含 `url / thumbUrl`） | `object \| null` |
| `StagePlot.listPresets()` | 5 套内置预设 + 本机自定义预设 | `{ id, name, nameZh, w, h, preview, previewUrl, itemCount | custom }[]` |

素材库共 **33 类 / 1889 个**灰度素材，键形如 `singer/singer.png`、`drum/drummat.png`。
搜索支持英文关键词（`singer`、`drum`、`mic`、`wedge`、`DI`、`keyboard`…），也支持分类 id。

预设 id：`drum-kit-setup`、`keyboard-setup`、`bass-setup`、`electric-guitar-setup`、`choir-setup`。

### 自定义素材与预设（本机）

用户在界面中上传的图片保存在浏览器 IndexedDB，素材键为 `custom/img_*`，文档里只记录键；
同一浏览器再次打开时会自动恢复。`listAssets` / `getAsset` / `addAsset` 均支持这些键。
删除自定义素材后，文档中引用它的图片会显示为“缺少素材”，但不会破坏文档。

自定义预设由 `listPresets()` 返回，带 `custom: true`，id 形如 `preset_*`，可直接用于 `addPreset`。
预设和素材一样保存在本机浏览器，不随 JSON 文档或线上部署同步。

---

## 4. 编辑方法

所有写操作都会写入撤销历史（单次调用 = 一步）。快捷键式方法返回简洁结果。

| 方法 | 说明 |
| --- | --- |
| `apply(ops, { atomic = true })` | 按顺序执行操作数组；`atomic` 时整组一步撤销，失败自动回滚并抛错。返回 `{ ok, results, selection }` |
| `addAsset(asset, opts?)` | 放置素材；`opts: { x, y, w, h, scale, rotation, opacity, label, labelPos, labelSize, flipH, flipV, select }`，返回 id |
| `addPreset(preset, opts?)` | 放置预设；`opts: { x, y, scale, centered, grouped }`，返回 id 数组 |
| `addText(text, opts?)` | 新建文字；`opts: { x, y, w, fontSize, color, align, bold, italic, lineHeight, rotation, opacity, select }` |
| `addShape(shape, opts?)` | `shape: 'rect' \| 'ellipse'`；`opts: { x, y, w, h, fill, stroke, strokeWidth, dash, radius, label, opacity, rotation, select }` |
| `addLine(opts?)` | `opts: { x1, y1, x2, y2, stroke, strokeWidth, dash, arrow, arrowStart, arrowEnd, label, opacity, select }` |
| `addItems(items, opts?)` | 插入完整对象数组；`opts: { group, select, atBottom }` |
| `updateItems(changes)` | `[{ id, ...patch }]`，可改 `x/y/w/h/rotation/opacity/label/text/fill/...` |
| `removeItems(ids?, { force })` | 删除（缺省用当前选区），返回删除数量 |
| `duplicate(ids?, { dx = 16, dy = 16 })` | 创建副本，返回新 id 数组 |
| `move(ids?, dx, dy)` | 移动对象/连线，返回移动数量 |
| `select(ids)` / `selectAll()` / `clearSelection()` | 选区控制 |
| `align(mode, relativeTo?)` | `left / hcenter / right / top / vcenter / bottom`；`selection / page` |
| `distribute(axis)` | `'h' \| 'v'`，至少 3 个对象 |
| `group(ids?)` / `ungroup(ids?)` | 组合 / 取消组合；组合返回 `groupId` |
| `order(mode, ids?)` | `front / back / forward / backward` |
| `lock(ids?, locked = true)` / `setVisible(ids?, visible = true)` | 锁定 / 显示隐藏 |
| `setPage({ width, height, background })` / `setGrid({ visible, snap, size })` / `setName(name)` | 页面设置 |
| `fit()` / `zoom(z)` | 视图（不影响文档）；返回 `{ zoom }` |
| `undo()` / `redo()` | 返回是否成功 |

缺省 `ids` 时使用当前选区；锁定对象不会被 `move` / 对齐等操作移动。

### `apply` 支持的 op

| op | 参数 |
| --- | --- |
| `addAsset` | `asset`(或 `key`), `x`, `y`, `w?`, `h?`, `scale?`, `rotation?`, `opacity?`, `label?`, `labelPos?`, `labelSize?`, `flipH?`, `flipV?`, `select?` |
| `addPreset` | `preset`(或 `id`), `x?`, `y?`, `scale?`, `centered?`, `grouped?` |
| `addText` | `text`, `x`, `y`, `w?`, `fontSize?`, `color?`, `align?`, `bold?`, `italic?`, `lineHeight?`, `rotation?`, `opacity?`, `select?` |
| `addShape` | `shape`(`rect\|ellipse`), `x`, `y`, `w`, `h`, `fill?`, `stroke?`, `strokeWidth?`, `dash?`, `radius?`, `label?`, `select?` |
| `addLine` | `x1`, `y1`, `x2`, `y2`, `stroke?`, `strokeWidth?`, `dash?`, `arrow / arrowStart / arrowEnd?`, `label?`, `select?` |
| `addItems` | `items`(完整对象数组), `group?`, `select?`, `atBottom?` |
| `update` / `updateItems` | `items:[{id, ...patch}]` 或 `id` + `patch` |
| `remove` / `removeItems` | `ids?`, `force?` |
| `duplicate` | `ids?`, `dx?`, `dy?`, `select?` |
| `move` | `ids?`, `dx`, `dy` |
| `select` | `ids` 或 `all:true`，`expandGroups?` |
| `deselect` / `clearSelection` | — |
| `align` | `mode`, `relativeTo?` |
| `distribute` | `axis`(`h\|v`) |
| `group` / `ungroup` | `ids?` |
| `order` | `mode`, `ids?` |
| `lock` | `ids?`, `locked?` |
| `visible` / `setVisible` | `ids?`, `visible?` |
| `page` / `setPage` | `width?`, `height?`, `background?` |
| `grid` / `setGrid` | `visible?`, `snap?`, `size?` |
| `name` / `setName` | `name` |
| `fit` | — |
| `zoom` | `zoom` |

示例：

```js
StagePlot.apply([
  { op: 'addAsset', asset: 'singer/singer.png', x: 420, y: 480, label: '主唱', labelSize: 14 },
  { op: 'addAsset', asset: 'monitor/Wedge.png', x: 500, y: 600, scale: 0.9 },
  { op: 'update', items: [{ id: 'img_xxx', rotation: 15, label: { text: 'LEAD VOX', pos: 'top' } }] },
  { op: 'align', mode: 'hcenter', relativeTo: 'page' },
]);
```

---

## 5. 导出

导出方法均为 `async`，在浏览器内完成。`download: true` 会触发浏览器下载。

### PNG

```js
const r = await StagePlot.exportPNG({
  area: 'page',          // page | content | selection
  scale: 2,              // 像素倍率，默认 2
  background: 'page',    // page | transparent | white
  download: true,
  returnDataUrl: false,
});
// r = { width, height, scale, filename, area, warnings }
```

超大画布会自动降倍率：最长边 ≤ 12000px、总面积 ≤ 9000 万像素。发生限制时 `warnings` 会说明实际倍率。`area: 'selection'` 需要当前有选中对象，否则会抛出错误。

### PDF

```js
const r = await StagePlot.exportPDF({
  area: 'page',
  pageSize: 'fit',       // fit | a4 | a3 | letter（默认 fit）
  orientation: 'auto',   // auto | portrait | landscape
  dpi: 200,              // 嵌入位图 DPI，默认 200
  margin: 28,            // 页边距 pt；fit 模式忽略
  download: true,
  returnBase64: false,
});
// r = { filename, pageWidth, pageHeight, imageWidth, imageHeight, area, base64?, warnings }
```

PDF 为单页、内嵌 JPEG（DCTDecode），字体/图形在导出前已栅格化，所见即所得。
`area: 'selection'` 同样要求当前有选中对象。

### SVG / JSON

```js
const svg = await StagePlot.toSVG({ area: 'content', background: 'page', download: false });
// { svg, width, height, warnings }

StagePlot.saveJSON();                    // 触发下载 <name>.stageplot.json，返回文件名
StagePlot.loadJSON(doc, { fit: true });  // 载入文档并适应画布，返回新文档
StagePlot.setDocument(doc, { fit: true });
StagePlot.newDocument({ width: 1056, height: 816, name: '空白舞台' });
StagePlot.loadSample();
```

---

## 6. 事件

```js
const off = StagePlot.on('stageplot:change', (e) => {
  // e = { rev, selection: string[] }，每次提交（撤销点）触发
});
const off2 = StagePlot.on('stageplot:selection', (e) => {
  // e = { selection: string[] }
});
off();
off2();
```

事件同时以 `CustomEvent` 形式派发到 `window`（`event.detail` 为上述 payload）：

- `stageplot:change`
- `stageplot:selection`
- `stageplot:api-ready`（API 安装完成；加载后立即触发一次，并在下一个宏任务再触发一次）

---

## 7. postMessage 桥

支持请求（仅同源）：

| 请求 | 字段 | 说明 |
| --- | --- | --- |
| `stageplot:ping` | `id` | 探活，回复 `stageplot:pong` |
| `stageplot:get` | `id`, `what` | `document \| doc \| state \| selection \| assets \| presets \| categories \| schema \| tools`；`assets` 可带 `query / category / limit` |
| `stageplot:exec` | `id`, `ops` 或 `op` + `args`, `atomic?` | 执行编辑操作，等价于 `apply` |

应答：

```jsonc
{ "type": "stageplot:pong",   "id": "p1", "ok": true, "ready": true, "version": "1.0.0", "name": "..." }
{ "type": "stageplot:result", "id": "g1", "ok": true, "result": { /* ... */ } }
{ "type": "stageplot:error",  "id": "e1", "ok": false, "error": "第 2 个操作（addAsset）失败：未知素材键..." }
```

编辑器只接受与自身同源（或本地 `file://`）的消息来源；回复使用 `postMessage(payload, '*')`。

---

## 8. 工具定义 / Schema / 提示词

```js
StagePlot.version;          // '1.0.0'
StagePlot.api;              // 'stageplot-agent/1'
StagePlot.ready;            // true

StagePlot.toolDefinitions(); // 6 个工具：get_document / list_assets / apply / export_png / export_pdf / undo_redo
StagePlot.schema();          // StageDocument JSON Schema（含 x-ops）
StagePlot.describe();        // 人类可读的 API 摘要
StagePlot.prompt();          // 推荐给 AI Agent 的系统提示词
```

也可直接请求静态文件：

```js
const tools = await fetch(new URL('agent-tools.json', document.baseURI)).then((r) => r.json());
```

工具名：`stageplot_get_document`、`stageplot_list_assets`、`stageplot_apply`、`stageplot_export_png`、`stageplot_export_pdf`、`stageplot_undo_redo`。

---

## 9. 错误处理与回滚

- `apply` 遇到无效操作会抛出中文错误，例如：
  `第 2 个操作（addAsset）失败：未知素材键「foo/bar.png」，可用 listAssets(query) 搜索`
- `atomic:true`（默认）时，前序已执行的操作会全部回滚，文档与撤销栈恢复到调用前。
- 传入已存在的 `batchSnapshot`（编辑器正在拖拽等批次中）时，`apply` 会加入当前批次而不额外创建撤销点。
- 坐标/尺寸非法值会被钳制或忽略；`addItems` 会规范化对象字段。

---

## 10. 推荐工作流

1. `getDocument()` 读取页面尺寸、网格与现有对象。
2. `listAssets('singer')` / `listPresets()` 找到素材键或预设。
3. 用 `apply([...])` 一次完成布局（整组一步撤销，失败自动回滚）。
4. 需要精调时读取返回的 id，`update([{ id, x, y, rotation }])`。
5. `exportPNG({ download:true })` 或 `exportPDF({ download:true })` 交付。
6. 监听 `stageplot:change` 以在外部 UI 中同步状态。

回到界面操作时，整组 AI 修改只占一步撤销（Ctrl/Cmd+Z）。
