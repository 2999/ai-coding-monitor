# AGENTS.md

面向在本仓库里改代码的 AI / 协作者。写代码前先读一遍；改动涉及页面加载、切换或注入时，必须遵守「性能规范」。

## 项目速览

macOS 本地 Electron 应用：把常用网页收进收藏，在应用内的 webview 里切换。

```
main.js                     主进程：窗口、托盘、快捷键、webview 生命周期、IPC
preload.js                  contextBridge 暴露给渲染进程的 window.api
src/config.js               配置读写、URL 归一化、默认值
src/renderer/               应用自己的界面（index.html / app.js / styles.css / settings.*）
src/guest/customizations/   注入到目标站点的页面定制（见下）
assets/                     图标
build.sh                    打包 → ad-hoc 签名 → 出 zip → 安装到 /Applications
```

- 配置与登录态：`~/Library/Application Support/AI Coding Monitor/config.json`，站点数据在 Electron 分区 `persist:aimon`。
- 构建安装：`bash build.sh`，完成后 `open -a "AI Coding Monitor"`。
- 主进程不写具体站点的逻辑；站点差异一律放进 `src/guest/customizations/`。

## 性能规范（必须遵守）

### 0. 总原则

- **首屏路径上不做非必要工作。** 页面初始化、切换、注入时，任何可以延后的事情都延后；能空闲执行的就放到空闲期。
- **感知性能也是性能。** 白屏、布局跳变、切换卡顿都算问题，即使底层加载时间没变。
- **不要猜。** 性能改动前后用真实登录分区和 CDP 测量；网络/服务端方差很大，单次数字不可信。

### 1. 页面切换不出现白屏

webview 从创建到首帧绘制之间有约 1–2s 的空白期，不能把纯白露给用户。

- 由 `#page-loading` 占位层覆盖：有历史缩略图时模糊铺底，否则显示图标 + 名称 + 域名 + 进度条。
- 由 `showPageLoading(favorite)` / `hidePageLoading(id)` 管理：
  - 激活一个 `!ready` 或 `isLoading()` 的页面时**立即**显示，早于任何加载事件。
  - 只在**主 frame** 的导航开始时显示：用 `did-start-navigation` 判断 `isMainFrame && !isInPlace`，不要用 `did-start-loading`。
  - `did-stop-loading` 时隐藏；最短显示 `LOADING_MIN_MS`（320ms）防闪烁，最长 `LOADING_MAX_MS`（12s）兜底。
  - 用 `state.pendingId` 忽略过期的加载事件，快速来回切换时不能把新页的占位提前关掉。
  - 出错（`did-fail-load` / `render-process-gone`）/ 回首页时强制隐藏，交给错误层。
- **子 frame 的加载不算页面刷新。** 这些站点的页面会周期性创建临时 iframe（例如 `sub.ap-sub.top` 每分钟一次 `about:blank`），`did-start-loading` / `did-stop-loading` 对子 frame 同样会触发；若直接用它驱动占位层，占位会每分钟闪一次，看起来像页面在自动刷新。
  - 缩略图截取、`warmPages()` 这类“主页面加载完成”才该做的事，也要用主 frame 的 `navigating` 标记门控，不能被子 frame 的 `did-stop-loading` 触发。
- 占位层的 `z-index` 必须低于收藏栏、页面总览、设置和 HUD，不能挡住应用自己的交互。
- 已就绪的常驻页切回来时不要显示占位（内容本来就在），否则会有多余闪烁。

### 2. 常驻页与后台预热

- `residentLimit` 是同时保留的页面上限（0–5），语义不能悄悄改变。
- 当前页**主 frame** 加载稳定后，再调用 `warmPages()` 预热其他收藏：**串行、间隔约 1.8s**，每次只补到 `residentLimit`，避免和首屏抢带宽。
- 预热出来的页面要加入 `state.lru`，否则会在下一次切换时被立刻淘汰。
- webview 必须带 `webpreferences="backgroundThrottling=no"`，否则隐藏页会被 Chrome 深度节流，切回来需要重新补帧。
- `evictPages()` 只淘汰「非当前页」中最久未用的；不要为了省内存提前销毁刚加载好的页面。
- 预热/淘汰逻辑改动后，确认同时存在的 webview 数量不超过 `residentLimit`。

### 3. 页面定制的注入时机

**定制不能拖慢页面首屏。** 目标是：定制只影响「样式/布局的最终结果」，不占用站点自己挂载和首屏渲染的主线程时间。

注入由 `main.js` 的 `installGuestScripts(contents, phase)` 统一调度，每个定制在 `index.js` 里用 `early` 声明自己属于哪一阶段：

| 阶段 | 触发点 | 适用 |
| --- | --- | --- |
| `early`（`early: true`） | `dom-ready` 立即执行 | **只有纯 CSS 注入**。不查 DOM、不挂 observer、不改 DOM 结构。 |
| 默认（不写 `early`） | `did-finish-load` / `did-stop-loading` 之后，包在 `requestIdleCallback(run, { timeout: 1500 })` 里 | 所有需要操作 DOM 的定制：移动节点、改列顺序、加按钮、读文本等。 |

规则：

1. **默认延后，不要提前。** 新增定制时不要写 `early: true`，除非脚本只做一件事：往 `<head>` 插一段 `<style>`。即使是纯 CSS，也要保证不读布局（不调用 `getBoundingClientRect`、`offsetWidth` 等），否则会强制同步布局。
2. **CSS 定制可以 early**，这样页面不会先按原样式渲染再跳变（例如 `sidebar-width` 把侧边栏从 256px 收窄到 170px）。early 脚本必须自身幂等，并且只在 `document.head` 存在时插入。
3. **不要自己决定注入时机。** 不要在 `inject.js` 里用 `DOMContentLoaded`、`load`、`setTimeout` 去“提前”执行；主进程已经负责延后到空闲期。脚本被包进 `requestIdleCallback` 后，只要保证「进来就能干活或安静退出」。
4. **站内路由同样延后。** `did-navigate-in-page` 只会在页面已 `load` 后注入；首次挂载时的 `history.replaceState` 不会触发提前注入。同一次导航只注入一次（`lateInstalled` 去重）。
5. **兜底存在。** 若 `load` 因挂起资源一直不来，主进程会在 `dom-ready` 后 8s 强制执行一次延后注入。所以脚本不能假设自己一定在某个确切时刻跑第一次。
6. **后台预加载的页面也要正确。** 页面可能在隐藏状态下完成加载，样式/过渡不会正常推进；需要“立即落位”的 CSS 定制（如宽度）要先禁用过渡一帧再恢复，不能等页面显示时才跳变。

### 4. 主线程与昂贵操作

- 批量 DOM 操作、`capturePage()`、图片编码等昂贵操作必须串行并放到空闲期；不要紧跟在 `did-stop-loading` 后面直接执行。
- 缩略图统一走 `scheduleCaptureThumb()`：串行队列 + `requestIdleCallback`（超时 2500ms），切换页面时截取上一个页面。
- 不要在 `requestAnimationFrame` 里做全量 DOM 扫描或布局读取；rAF 就在渲染帧内，会直接推迟绘制。
- 不要同步读取布局（`getBoundingClientRect`、`offsetWidth`、`getComputedStyle` 后立即改样式）来“探测”页面状态；优先用已知的类名/结构判断。
- 轮询只做兜底：间隔 ≥ 1s，并且状态已正确时立即返回。

### 5. 性能测量

- 用 `./node_modules/.bin/electron . --remote-debugging-port=<port>` 启动，连 guest 的 CDP target 读取 `performance` 数据。
- 至少记录：`first-contentful-paint`、`domContentLoaded`、首屏前 long task 数量与总时长。
- 这些 SPA 的 FCP 常常晚于 `load`，所以「在 load 后执行」不等于「在首屏后执行」；必要时同时看 long task 的时间分布。
- 同一配置交替跑多轮再比较（例如 A/B/B/A），单轮结论不可信。

### 性能检查清单

改动页面加载/切换/注入相关代码后，逐条确认：

- [ ] 首帧前没有新增同步 DOM 扫描、布局读取或大段脚本执行。
- [ ] 新页面在首帧前有占位，不露白屏。
- [ ] 页面切换/刷新/报错时占位能正确显示和关闭，不会卡住。
- [ ] 子 frame 的周期性加载不会触发占位层、缩略图截取或预热。
- [ ] 后台页没有被不必要地销毁，预热数量不超过 `residentLimit`。
- [ ] 昂贵操作（截图、编码、批量 DOM）已串行且空闲执行。
- [ ] 定制默认在 load 后空闲执行，只有纯 CSS 才 `early`。
- [ ] 用 CDP 在 `sub.ap-sub.top`、`api.svips.org`、`codex.svips.org` 实际验证过。

## 定制脚本编写约定

每个定制一个目录：

```
src/guest/customizations/<name>/
├── index.js    # id、matches(url)、可选 early、script
└── inject.js   # 页面内执行，只关心自己的 DOM 逻辑
```

`index.js` 模板：

```js
const fs = require('fs');
const path = require('path');
const { matchesHost } = require('../hosts');

module.exports = {
  id: 'my-tweak',
  // early: true,  // 仅纯 CSS 注入时才加
  matches(url) {
    return matchesHost(url.hostname) && /^\/usage\/?$/.test(url.pathname);
  },
  script: fs.readFileSync(path.join(__dirname, 'inject.js'), 'utf8'),
};
```

注册：在 `src/guest/customizations/index.js` 的 `customizations` 数组里加 `require('./my-tweak')`，顺序即注入顺序。

`inject.js` 要求：

- **幂等**：用 `window.__aimonXxxInstalled` 之类的标记做一次性守卫，重复注入不能重复绑定。
- **观察范围尽量小**：优先 `observe()` 目标容器而不是 `document.documentElement`；能用 `childList` 就不要 `subtree` + 全量 `querySelectorAll`。确实需要全文档时，也要在回调里先做便宜的早退判断。
- **避免轮询**：`setInterval(ensure, 1000)` 只作为「站点不触发 MutationObserver」时的兜底，间隔不要低于 1s，并且要在已经正确时立刻 return。能用事件（`popstate` / `hashchange` / `load`）就不要轮询。
- **只改自己的目标**：查询尽量带上下文（`main`、`aside.sidebar`、`.card`），不要全局扫描；移动节点前先判断是否已就位，避免和站点的渲染互相拉扯。
- **样式优先用 CSS**：能靠 CSS 完成的（宽度、间距、隐藏）不要用 JS 逐个改内联样式。覆盖样式时保持选择器最小，除非站点用内联样式，否则不加 `!important`。
- **失败要安静**：所有 DOM 查询都要能容忍元素不存在（页面结构会随版本变），不要抛错。

## 渲染进程约定

- `src/renderer/app.js` 是单文件 IIFE，用 `$` / `$$` 取节点，`state` 集中放运行时状态。
- 页面切换的体验要求见「性能规范」：`#page-loading` 占位、常驻页预热、缩略图走空闲串行队列。
- 新增 UI 文案用中文，风格与现有界面一致（简洁、短句）。

## 验证方式

改完页面加载/切换/定制相关代码后，至少确认：

1. `node --check main.js`（以及改到的 JS 文件）通过。
2. 用 `--remote-debugging-port` 启动，连上 guest 的 CDP target 检查实际 DOM 与 timing（侧边栏宽度、卡片顺序、时间范围、FCP/long task），不要只看代码。
3. 三站都过一遍：`sub.ap-sub.top`、`api.svips.org`、`codex.svips.org`。
4. 站内路由（`history.pushState`）切换后定制仍生效。
5. 最后 `bash build.sh` 并重启应用确认。

## 提交

- 提交信息用英文祈使句，一句话说明做了什么，例如 `Narrow the dashboard sidebars to 170px`。
- 一个提交只做一件事；构建产物 `dist/` 不进版本库。
