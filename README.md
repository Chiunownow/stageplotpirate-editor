# StagePlotPirate

![StagePlotPirate](docs/brand.png)

乐队 / 活动执行用的**舞台站位图（Stage Plot）编辑器**。基于 [StagePlotPirate](https://github.com/Chiunownow/StagePlotPirate) 整理的 1889 个 StagePlotPro 灰度素材构建，交互尽量贴近 draw.io：拖拽、框选、吸附、缩放旋转、图层、组合、撤销重做、右键菜单、双击编辑……同时适配手机触屏与 AI Agent 自动化，支持一键导出 PNG / PDF。

![desktop screenshot](docs/desktop.png)

## 命名与致敬

- **StagePlotPro** 曾是现场演出团队常用的舞台图工具，作者 Albert Francis 去世后官方渠道已停止维护。
- **StagePlotPirate** 将 StagePlotPro 的图像素材移植到 draw.io，让这套经典素材继续可用（MIT License）。
- 本项目取名 **StagePlotPirate**，是对原项目与 StagePlotPro 的致敬：沿用同一套素材语言，重建为一个现代、可离线、适配移动端与 AI Agent 的编辑器。
- 本项目为独立作品，与 StagePlotPirate 作者及 StagePlotPro 权利方无隶属关系。

Logo 采用黑底、红框、白字红边的徽章式设计，保留原版“Stage / Plot + 小字标注”的构成，以骷髅与交叉骨替换原版角标，作为海盗主题的致敬。

## 功能

- **现代画布编辑**：无限画布视图，标尺式网格与吸附、Shift 锁定水平/垂直、Alt 临时关闭吸附、方向键微调、框选/加选、成组选择。
- **对象类型**：图片素材、矩形、椭圆、文字、直线/箭头；支持旋转、等比缩放、透明度、翻转、锁定、隐藏、对齐与等距分布、层级排序。
- **素材与预设**：33 类 1889 个素材，中文搜索 + 英文关键词；5 套组合预设（鼓组、键盘、贝斯、电吉他、合唱）；点击放置或直接拖入画布。
- **自定义素材**：上传 PNG / JPG / WebP / GIF / SVG / AVIF / BMP（单文件 ≤16MB），自动生成缩略图并存入本机 IndexedDB；支持拖拽文件进画布、搜索与删除（SVG 会移除脚本与事件属性）。
- **自定义舞台预设**：把选区（未选中时为整个舞台）保存为可复用预设，自动生成预览图，一键放回或拖入画布，插入后自动成组。
- **编辑体验**：双击就地编辑文字/标签，F2 / Enter 编辑，右键与长按上下文菜单，剪贴板复制粘贴（可跨标签页），自动保存到 localStorage。
- **移动端**：底部 Dock + 底部抽屉面板，单指平移、双指捏合缩放、长按呼出菜单，安全区适配。
- **导出**：所见即所得渲染 PNG（透明背景 / 倍率与画布上限保护）、单页 PDF（fit/A4/A3/Letter、方向、DPI、页边距）、SVG，也可保存/打开 JSON 文档。
- **AI Agent API**：`window.StagePlot` + 同源 postMessage 桥 + 工具定义 / JSON Schema / 系统提示词，可用 `apply([...ops])` 原子编辑并自动回滚。详见 [AGENT_API.md](public/AGENT_API.md)。

## 快速开始

```bash
npm install
npm run dev          # 开发服务器 http://localhost:5173
npm run build        # 产出 dist/（TypeScript 校验 + Vite 构建）
npm run serve        # 本地静态预览 dist/，默认 http://localhost:4173
```

`dist/` 可直接部署到任意静态服务器（无后端、无路由依赖，`base: './'`）。

也提供独立静态服务器脚本：

```bash
node serve.mjs 8080 dist
```

素材库可由脚本从 [StagePlotPirate](https://github.com/Chiunownow/StagePlotPirate) 重新生成（需要 Python 3 + Pillow）：

```bash
git clone --depth 1 https://github.com/Chiunownow/StagePlotPirate ../StagePlotPirate
python3 scripts/build_assets.py --repo ../StagePlotPirate --app .
```

## 部署

线上地址：<https://stage.nownow.workers.dev>

### Cloudflare Workers（静态资源）

```bash
npm run build
npx wrangler deploy
```

`wrangler.toml` 已声明 Worker 名称 `stage`、静态资源目录 `dist/` 与 SPA 回退。首次运行按提示登录 Cloudflare；非交互环境设置 `CLOUDFLARE_API_TOKEN`（Workers Scripts: Edit）与 `CLOUDFLARE_ACCOUNT_ID` 后执行上述命令即可。纯静态资源，无后端与路由依赖。

### Cloudflare Pages（可选）

```bash
npm run build
npx wrangler pages deploy dist --project-name stageplotpirate
```

需要使用 Pages: Edit 权限的 Token，或按提示登录授权。

### GitHub

```bash
git init
git add .
git commit -m "StagePlotPirate: stage plot editor"
git branch -M main
git remote add origin https://github.com/<owner>/stageplotpirate.git
git push -u origin main
```

仓库中已包含 `.gitignore`；`dist/`、`node_modules/`、`exports/` 不进入版本库。若希望通过 GitHub Actions 自动发布 Pages，可在仓库 Settings → Pages 中选择 “GitHub Actions”，使用官方静态站点工作流构建 `npm run build` 并上传 `dist/`。

## 使用说明

| 操作 | 桌面 | 移动端 |
| --- | --- | --- |
| 选择 / 多选 | 点击 / Shift+点击、框选 | 轻点；底部「属性」查看 |
| 移动 | 拖拽对象 | 拖拽对象 |
| 平移画布 | 空格+拖拽、中键、滚轮 | 单指拖拽空白处 |
| 缩放 | Ctrl/Cmd+滚轮、双指 | 双指捏合、右下角缩放条 |
| 编辑文字/标签 | 双击、Enter / F2 | 双击 |
| 菜单 | 右键 | 长按对象或空白 |
| 撤销 / 重做 | Ctrl/Cmd+Z / Shift+Z | 顶栏按钮 |
| 导出 | 顶栏「导出」或 Ctrl/Cmd+E | 顶栏下载按钮 / 添加面板底部 |

快捷键：`V H T R O L A` 工具切换，`Delete` 删除，`Ctrl+D` 副本，`Ctrl+G` 组合，`Ctrl+[ / ]` 层级，`Ctrl+L` 锁定，`Ctrl+0` 适应画布，`Ctrl+1` 100%，`?` 帮助。

URL 参数（便于自动化/嵌入）：

- `?reset=1` 清除自动保存并重新加载示例
- `?sample=1` 加载示例舞台；`?empty=1` 新建空白文档
- `?agent=1` 打开 AI Agent 控制台
- `?export=png` / `?export=pdf` 直接打开导出面板
- `?doc=<url>` 从同源 / CORS 可访问的 URL 加载 `.stageplot.json`

## AI Agent

页面加载后即可在控制台或同源脚本中使用：

```js
StagePlot.listAssets('singer');
StagePlot.apply([
  { op: 'addAsset', asset: 'singer/singer.png', x: 496, y: 448, label: '主唱' },
  { op: 'addPreset', preset: 'drum-kit-setup', x: 600, y: 280, scale: 0.9 },
]);
await StagePlot.exportPNG({ download: true, scale: 2 });
```

- 完整 API：[`public/AGENT_API.md`](public/AGENT_API.md)
- 工具定义：[`public/agent-tools.json`](public/agent-tools.json)
- 文档 Schema：[`public/agent-schema.json`](public/agent-schema.json)
- 系统提示词：[`public/stageplot-agent-prompt.md`](public/stageplot-agent-prompt.md)

运行时也可调用 `StagePlot.toolDefinitions()` / `StagePlot.schema()` / `StagePlot.prompt()` / `StagePlot.describe()`。跨窗口使用 `postMessage`（仅同源），协议见文档。

## 项目结构

```
src/
  components/    TopBar, LeftPanel, PropertiesPanel, Canvas, SceneView,
                 Toolbar, StatusBar, dialogs (export/agent/help/confirm), Mobile, menus
  lib/           geometry, scene (SVG build), export (PNG/SVG), pdf (writer),
                 catalog, doc (factories), agent (window.StagePlot + bridge), hooks
  data/          catalog.json (1889 assets), presets.json
  store.ts       Zustand editor store (history, selection, view, UI)
  styles.css     design system + responsive/mobile styles
public/
  assets/ thumbs/ preset-previews/   StagePlotPro 素材（经 StagePlotPirate 移植）
  brand/          Logo、图标、社交分享图
  AGENT_API.md agent-tools.json agent-schema.json stageplot-agent-prompt.md
docs/            README 截图与品牌图
serve.mjs        zero-dependency static server
```

渲染与导出共享同一个 SVG 场景构建器（`src/lib/scene.ts`），因此画布预览、PNG、PDF、SVG 的输出保持一致。

## 数据与隐私

- 文档自动保存在浏览器 `localStorage`（`stageplot:autosave:v1`），最近素材与面板偏好也仅存本地。
- 无后端、无账号、无追踪脚本；所有导出在浏览器内完成。
- 使用「帮助 → 关于与素材」或顶栏「清除本地数据」可删除本地记录。

## 已知限制

- PDF 为**单页栅格 PDF**（内嵌 JPEG），适合分享/打印站位图，不是可编辑矢量 PDF；需要矢量请导出 SVG。
- PNG 超大画布会自动限制倍率（最长边 12000px、总面积 9000 万像素），导出结果中会给出 warning。
- 素材库为灰度位图；暂不支持自定义上传素材（可通过 `addItems` 注入自定义图片字段，需自行提供 URL/dataURL）。
- 跨域 iframe 默认被 postMessage 来源校验拦截；请同源部署或直接调用页面内 API。

## 素材来源与许可

内置素材来自 [StagePlotPirate](https://github.com/Chiunownow/StagePlotPirate)（MIT License），该项目将已停止维护的 StagePlotPro 图像素材移植到 draw.io。素材版权归原作者所有；本编辑器为独立项目，与 StagePlotPirate / StagePlotPro 无隶属关系。完整声明与 MIT 许可文本见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

品牌 Logo 使用 Alfa Slab One 与 Anton（SIL Open Font License）绘制为位图，仓库不包含字体文件。

## 技术栈

React 18 · TypeScript · Vite 5 · Zustand 4 · 原生 SVG / Canvas / 手写 PDF 写入器。无 UI 组件库。
