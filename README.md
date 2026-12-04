# PRISM // Modern Swiss Observatory — CF-Server-Monitor 现代 Web 第三方主题

![PRISM Modern Theme Preview](./docs/preview.svg)

专为 [CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor/) 打造的现代瑞士精密排版风格第三方主题（Vue 3 + Vite Hash SPA）。基于现代 Web 平台标准（OKLCH 感知色彩空间、`light-dark()` 原生双色模式、CSS `@container` 容器查询、原生 `<dialog closedby="any">` + `@starting-style` 顶层动画、Same-Document View Transitions、`content-visibility: auto` 视口外延迟渲染、无障碍可排序数据矩阵表）构建，并 **100% 严格遵守官方 D1 数据库零冗余消耗铁律**。

- **源码分支**：`main`
- **构建产物分支**：`dist`（根目录仅含 `index.html` 与 `assets/`）

---

## 快速使用方式

### 方式一：在 CF-Server-Monitor 管理后台直接加载（推荐，同域零跨域配置）

登录你的 CF-Server-Monitor 管理后台，进入 **「外观设置 → 自定义主题地址」**，填入本仓库 `dist` 分支最新提交地址：

```text
https://github.com/CEXpp/cfsm-theme-modern/tree/<dist分支最新commit的SHA>
```

> 切换到本仓库的 `dist` 分支即可复制最新 commit SHA，Worker 会自动代理并缓存 `index.html` 与 `assets/`。

### 方式二：通过 GitHub Pages 纯静态跨域部署

1. **开启 Actions 写权限**：
   进入仓库 **Settings → Actions → General → Workflow permissions**，选择 **Read and write permissions**（开启 `contents: write`）。
2. **配置仓库 Secrets**（**Settings → Secrets and variables → Actions → New repository secret**，切勿把 Worker 地址硬编码写进仓库文件）：
   - `API_BASE`（必填）：后端 Worker 纯 origin 地址，多站用英文逗号分隔，例如 `https://status.example.com`
   - `TITLE`（选填）：静态页面标题
   - `BACKGROUND_IMAGE`（选填）：静态页面背景图 HTTPS URL
   - `CSP_API` / `CSP_STATIC`（选填）：追加到 CSP 白名单的 API 或静态资源域名
3. **选择 GitHub Pages 分支**：
   进入仓库 **Settings → Pages**，在 **Build and deployment → Source** 选择 **Deploy from a branch**，分支选 **`dist`**（目录 `/ (root)`）。
4. **配置源站 Worker 跨域白名单（跨域必配）**：
   在**每一个**源站 Cloudflare Worker 的环境变量中添加 `CORS_ALLOWED_ORIGINS`（纯 origin、英文逗号分隔，不要带路径、参数或结尾 `/`）：
   ```text
   https://localhost:5173,https://cexpp.github.io
   ```

---

## 核心特性

- **Modern Web 原生平台工程**：
  - **OKLCH + `light-dark()` 感知色彩引擎**：内置 6 款高对比度 OKLCH 强调色板（曜石靛蓝、翡翠脉冲、博朗琥珀、绯红信标、冰川青蓝、极简石墨）、支持自动/浅色/深色切换与自定义背景壁纸毛玻璃透出调节，所有主题个性化项通过 `POST /api/theme_options` 持久化至服务端。
  - **三种自适应视图**：`@container` 容器查询 **Bento 卡片视图**、高密度 **紧凑条带视图**、遵循 WAI-ARIA 规范的 **响应式可排序矩阵表视图**（窄容器自动折叠为卡片标签）。
  - **原生 `<dialog>` 速览抽屉 + View Transitions**：首页点击「速览」弹出原生 `<dialog closedby="any">` 侧边检视面板并直接复用 `subscribe=all` 内存态；进入 `/#/server/:id` 完整遥测页触发平滑同文档视图过渡并自动聚焦页面主标题。
- **D1 额度零浪费保障**：
  - 全生命周期 `GET /api/config` 与首页首次 `GET /api/servers` 仅查 1 次，零 `setInterval` 轮询。
  - WebSocket `batchUpdate` 增量合并进入非响应式内存池，首页最高 **1 次/秒** 批量提交渲染；全程 `font-variant-numeric: tabular-nums` 等宽数字与固定状态胶囊尺寸，零跳动。
  - 严格实现 `ping/loss` 的 `false`（隐藏）/ `null`（显示“超时”并保留图表图例与折线断点）/ `0`（有效值正常渲染）三态语义，按需展示磁盘 I/O 与 GPU 曲线。
  - 完整支持 `document.visibilitychange` 切后台断连止损与回前台补拉重连、指数退避重连、`frontend_ws_timeout_minutes` 超时询问，以及公开/私有 × Turnstile 开/关四象限鉴权。

---

## 本地开发与校验

```bash
npm install
npm run dev

# 构建静态产物（仅输出 dist/index.html 与 dist/assets/）
npm run build:github-page

# 运行全量合规与四象限鉴权自动化测试
npm run verify
```
