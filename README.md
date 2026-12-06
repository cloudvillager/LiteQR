# LiteQR

轻量、开源、高精度的**二维码 / 条形码标签生成器**，专为工业库位码、货架编码、资产标签等排版与批量出图场景设计。

支持 **Cloudflare Workers 一体化部署**：同一个 Worker 同时托管前端页面与轻量 API，提供**密码登录门禁**与 **Cloudflare KV 云端模板跨设备同步**；同时也兼容普通静态服务器（如 Nginx）零配置纯本地运行。

---

## 界面预览

### 单张生成与可视化排版
![单张生成与可视化排版](./docs/screenshots/single-editor.png)

### 批量生成与导出
![批量生成与导出](./docs/screenshots/batch-editor.png)

### 访问密码登录页
![访问密码登录页](./docs/screenshots/login.png)

---

## 核心特性

- **双码矢量渲染**：底层采用原生 SVG 矢量渲染，支持 **二维码（QR Code）** 与 **条形码（Code 128 / Code 39 / EAN-13 / EAN-8 / UPC-A / ITF-14）**，导出 1x–4x 高清 PNG / JPG 依然锐利清晰。
- **所见即所得精细排版**：
  - 支持圆角外框、文字摆放位置（右 / 下 / 左 / 上 / 隐藏）、基于字形视觉中线的精准居中对齐、X/Y 偏移微调、透明背景与固定画布尺寸；
  - 支持 **副标题 / 第二行文字**（可位于主文字上方或下方，独立设置字号、行距、字重与颜色）；
  - 所有参数滑块旁均支持**直接键盘输入精确数值**；
  - 自动持久化当前工作区状态与未保存草稿，刷新页面无缝回到上次界面。
- **模板保存与跨设备同步**：
  - 内置经典右侧编码（`A-01-05`）、条形码标签、方形贴纸、极简纯码 4 套预设（内置预设支持删除与一键恢复）；
  - 支持最多 200 个自定义模板的保存、覆盖更新、重命名、复制、设为启动默认模板、删除二次确认以及 **JSON 备份导入/导出**；
  - 部署到 Cloudflare 后，模板与默认配置自动保存在 **Cloudflare KV**，换设备登录即同步。
- **规则化批量生成与打包**：
  - **规则序列生成**：支持多段全排列、步长、补零、枚举及**多行规则**，内置实时展开预览、一键复制全部编码、一键转入「文本粘贴」逐条微调；
  - **文本 / Excel / 文件导入**：支持直接粘贴或导入 CSV / TXT（最多 3 列：`扫码内容,显示文字,副标题`）；
  - **批量管理**：支持查看重复明细确认去重、清空二次确认、每页 60 张分页网格总览；
  - **ZIP 打包导出**：支持全量打包导出高清 **PNG / JPG `.zip`**，自动过滤非法及 Windows 保留文件名，避免重名覆盖。
- **纯本地自动扫码校验**：基于 `jsQR` + `@zxing/library` 在浏览器离线反向解码，单张实时校验、批量一键全量校验，确保极限样式下依然可被准确识别。
- **安全与隐私**：
  - 全部二维码生成与扫码校验均在浏览器本地完成，业务编码不上传服务器；
  - 访问密码存于 Cloudflare 加密环境变量（`ACCESS_PASSWORD`），采用 Web Crypto 恒定时间比对与 `HMAC-SHA256` 签名 `HttpOnly` Cookie；
  - 内置同源校验、安全响应头及基于 KV 的登录防暴力破解限流（10 分钟内同 IP 最多 10 次失败）。

---

## 批量规则生成语法速查

固定字符直接写，变化部分用英文大括号 `{}` 包裹，支持任意多段组合与换行多条规则（单次最多 2000 条）：

| 类型 | 语法 | 示例 | 生成结果 |
| --- | --- | --- | --- |
| 数字区间 | `{起..止}` | `A-{01..05}` | `A-01` ~ `A-05`（带前导 `0` 自动补零，支持倒序 `{05..01}`） |
| 步长递增 | `{起..止:步长}` | `A-{01..09:2}` | `A-01, A-03, A-05, A-07, A-09` |
| 字母区间 | `{起..止}` | `{A..C}-01` | `A-01, B-01, C-01`（支持大小写、倒序与步长） |
| 自定义枚举 | `{项1,项2,...}` | `A-01-{左,中,右}` | `A-01-左, A-01-中, A-01-右` |
| 多段组合 | 多个 `{}` 拼接 | `{A..B}-{01..02}-{01..03}` | 自动全排列生成 12 条（`A-01-01` ~ `B-02-03`） |

---

## 本地开发运行

需要 **Node.js 20+**。

### 1. 安装依赖

```bash
npm install
```

### 2. 配置本地登录密码

复制模板生成 `.dev.vars`（该文件已在 `.gitignore` 中忽略，**不会提交到 Git**）：

```bash
# macOS / Linux
cp .dev.vars.example .dev.vars

# Windows PowerShell
Copy-Item .dev.vars.example .dev.vars
```

默认本地密码为 `liteqr123`，可直接打开 `.dev.vars` 修改：

```env
ACCESS_PASSWORD=liteqr123
```

### 3. 启动本地开发服务器

```bash
npm run dev
```

通过 `@cloudflare/vite-plugin`，一条命令会同时启动前端热更新与本地模拟的 Cloudflare Worker + KV。浏览器打开 `http://localhost:5173`，输入 `.dev.vars` 中的密码即可完整体验。

### 常用命令

```bash
npm run typecheck   # TypeScript 全量类型检查（前端 + Worker）
npm run build       # 构建生产产物（dist/client 与 dist/liteqr）
npm run cf-typegen  # 根据 wrangler.jsonc 重新生成 worker-configuration.d.ts
npm run deploy      # 构建并部署到 Cloudflare Workers
```

---

## 部署到 Cloudflare Workers（推荐）

[`wrangler.jsonc`](./wrangler.jsonc) 已启用 Cloudflare **自动资源配置（Automatic Provisioning）**，**不需要**在配置文件里手动填写或暴露你的个人 KV ID。部署时 Cloudflare 会自动为你创建并关联 `TEMPLATES_KV`，后续更新也会持续保持绑定。

### 方式一：Cloudflare 网页控制台关联 GitHub 自动部署（最省心）

1. 登录 Cloudflare Dashboard，进入 **Workers & Pages → Create → Import a repository**，选择你的 GitHub 仓库：
   - **Build command**：`npm run build`
   - **Deploy command**：`npx wrangler deploy`
2. 直接点击部署，Cloudflare 会自动创建并绑定 `TEMPLATES_KV`（不会改动你的 GitHub 仓库代码）。
3. 首次部署完成后，进入该 Worker 的 **Settings → Variables and Secrets**，点击 **Add**：
   - **Type**：`Secret`
   - **Variable name**：`ACCESS_PASSWORD`
   - **Value**：你想要的访问密码
4. 保存后即可通过分配的 `*.workers.dev` 域名（或在 **Settings → Domains & Routes** 绑定的自定义域名）登录使用。

### 方式二：本地命令行一键部署（Wrangler CLI）

1. **登录 Cloudflare 账号**
   ```bash
   npx wrangler login
   ```

2. **构建并首次部署**（自动创建并绑定 KV）
   ```bash
   npm run deploy
   ```
   > 提示：本地命令行首次部署时，Wrangler 可能会把自动生成的 KV `id` 回写到本地 `wrangler.jsonc`；如果你不想把个人 KV ID 提交到公开 GitHub 仓库，只需撤销对 `wrangler.jsonc` 的改动即可（线上绑定仍会自动保持）。

3. **配置线上登录密码（Secret）**
   ```bash
   npx wrangler secret put ACCESS_PASSWORD
   ```
   按提示输入你想要的访问密码即可。密码加密保存在 Cloudflare 服务端，不进入代码仓库；后续修改密码只需重新执行此命令（或在网页端修改），旧登录会话会自动失效。

---

## 纯静态托管（可选，免登录本地模式）

如果你不想使用 Cloudflare，只想将前端部署到自有服务器（如 Nginx）：

1. 执行 `npm run build`，将生成的 `dist/client/` 目录上传到服务器；
2. 配置标准 SPA 静态站点即可：

```nginx
server {
    listen 80;
    server_name your-domain.com;
    root /var/www/liteqr/dist/client;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

当未检测到 `/api/*` Worker 后端时，前端会自动降级为**免登录纯本地模式**（模板保存在当前浏览器 `localStorage`，支持 JSON 导入/导出迁移）。

---

## 项目结构

```text
LiteQR/
├── docs/screenshots/           # README 界面预览截图
├── worker/
│   └── index.ts                # Cloudflare Worker（密码登录、限流、KV 模板 API、安全响应头）
├── src/
│   ├── core/
│   │   ├── svgRenderer.ts      # 统一 SVG 矢量排版引擎（二维码 + 条形码 + 副标题）
│   │   ├── exporter.ts         # 高清 PNG / JPG / 剪贴板 / ZIP 批量导出
│   │   ├── verifier.ts         # 纯前端离线扫码校验（jsQR + ZXing）
│   │   ├── sequence.ts         # 规则序列解析器与 CSV / 粘贴文本解析
│   │   ├── cloudApi.ts         # 前端认证与云端模板接口封装
│   │   └── workspaceStorage.ts # 工作区界面状态持久化
│   ├── composables/
│   │   └── useTemplates.ts     # 模板管理、草稿恢复与云端自动同步
│   ├── components/             # 登录页、顶部栏、模板库、预览画布、属性面板、批量面板及弹窗
│   ├── data/presets.ts         # 内置预设模板与配置强校验净化
│   └── types/                  # TypeScript 类型定义
├── wrangler.jsonc              # Cloudflare Workers 部署与绑定配置
├── .dev.vars.example           # 本地开发环境变量模板
├── LICENSE                     # MIT 开源协议
└── README.md
```

---

## 技术栈

- **前端**：[Vue 3](https://vuejs.org/) · [Vite](https://vite.dev/) · [TypeScript](https://www.typescriptlang.org/) · [Tailwind CSS v4](https://tailwindcss.com/) · [Lucide Icons](https://lucide.dev/)
- **后端与托管**：[Cloudflare Workers](https://developers.cloudflare.com/workers/) · Workers Static Assets · Cloudflare KV
- **生成与校验**：[qrcode](https://github.com/soldair/node-qrcode) · [JsBarcode](https://github.com/lindell/JsBarcode) · [JSZip](https://stuk.github.io/jszip/) · [jsQR](https://github.com/cozmo/jsQR) · [@zxing/library](https://github.com/zxing-js/library)

---

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
