# LiteQR

轻量、开源、高精度的**二维码 / 条形码标签生成器**，专为工业库位码、货架编码、资产标签等排版与批量出图场景设计。支持 **Cloudflare Workers 一体化部署**：内置访问密码门禁与 **Cloudflare KV 云端模板跨设备同步**。

## ✨ 核心特性

- **双码矢量引擎**：原生 SVG 底层渲染，同时支持 **二维码（QR Code）** 与 **条形码（Code 128 / Code 39 / EAN-13 / EAN-8 / UPC-A / ITF-14）**，导出高倍率位图依然锐利清晰。
- **所见即所得排版**：支持圆角外框、文字方位（右 / 下 / 左 / 上 / 隐藏）、基于字形视觉中线的精准居中对齐、X/Y 像素微调、字体字重字距、透明背景与固定画布尺寸。
- **云端模板保存与跨设备同步**：
  - 内置工业右侧编码（`A-01-05`）、条形码标签等预设模板；
  - 支持自定义模板保存、更新、重命名、复制、设为启动默认模板，以及 **JSON 备份导入/导出**；
  - 部署到 Cloudflare 后，模板自动保存在 **Cloudflare KV**，换任意电脑登录即同步。
- **密码门禁保护**：登录密码存储在 Cloudflare 加密环境变量（`ACCESS_PASSWORD`）中，不进入代码仓库；会话采用 Web Crypto `HMAC-SHA256` 签名 `HttpOnly` Cookie，支持 30 天免重复登录及随时退出。
- **规则化批量生成**：
  - 规则序列语法（如 `A-{01..05}-{01..10}`、`{A..C}-{01..20:2}`）
  - 多行文本 / Excel 复制粘贴（支持 `扫码内容,显示文字` 两列格式）
  - CSV / TXT 文件导入
  - 一键打包导出全套高清 **PNG / JPG `.zip`**
- **纯本地自动扫码校验**：基于 `jsQR` + `@zxing/library` 在浏览器离线反向解码，实时验证当前样式是否可被准确识别，并支持批量校验。

## 🚀 本地开发运行

需要 Node.js 20+：

```bash
# 1. 安装依赖
npm install

# 2. 创建本地测试密码文件（.dev.vars 已被 .gitignore 忽略，不会提交到 Git）
cp .dev.vars.example .dev.vars
# 默认本地测试密码为 liteqr123，可随时自行修改

# 3. 启动本地开发服务器（同时启动前端 HMR + 本地模拟 Cloudflare Worker 与 KV）
npm run dev
```

启动后在浏览器访问 `http://localhost:5173`，输入 `.dev.vars` 中设置的密码即可完整体验登录与云端模板同步。

```bash
# 类型检查与生产构建
npm run build

# 重新生成 Cloudflare Worker 绑定类型
npm run cf-typegen
```

## ☁️ 部署到 Cloudflare Workers（前后端一体）

同一个 Cloudflare Worker 会同时托管 Vue 前端页面与 `/api/*` 登录/模板接口，无需额外服务器。

### 1. 创建 KV 命名空间

在 Cloudflare 控制台（Workers & Pages → KV）或使用 CLI 创建一个 KV 命名空间：

```bash
npx wrangler kv namespace create TEMPLATES_KV
```

将命令行输出的 `id` 填入 [`wrangler.jsonc`](./wrangler.jsonc) 的 `kv_namespaces[0].id` 中。

### 2. 配置线上登录密码（Secret）

密码不会写在代码中，直接通过 Cloudflare 加密环境变量设置：

```bash
npx wrangler secret put ACCESS_PASSWORD
```

（也可以在 Cloudflare Dashboard → 你的 Worker → Settings → Variables and Secrets 中添加类型为 **Secret** 的 `ACCESS_PASSWORD`；之后改密码只需改这里，旧登录态会自动失效。）

### 3. 构建并部署

```bash
npm run deploy
```

> **提示**：如果你只想把 `dist/` 部署到普通静态服务器（如 Nginx），不配置 Worker 时前端会自动降级为「纯本地存储模式」，依然可以正常使用。

## 🛠️ 技术栈

- **前端**：[Vue 3](https://vuejs.org/) · [Vite](https://vite.dev/) · [TypeScript](https://www.typescriptlang.org/) · [Tailwind CSS v4](https://tailwindcss.com/) · [Lucide Icons](https://lucide.dev/)
- **后端与托管**：[Cloudflare Workers](https://developers.cloudflare.com/workers/) · Workers Static Assets · Cloudflare KV
- **生成与校验**：[qrcode](https://github.com/soldair/node-qrcode) · [JsBarcode](https://github.com/lindell/JsBarcode) · [JSZip](https://stuk.github.io/jszip/) · [jsQR](https://github.com/cozmo/jsQR) · [@zxing/library](https://github.com/zxing-js/library)

## 📄 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
