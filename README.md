# LiteQR

轻量、纯前端、零后端依赖的**二维码 / 条形码标签生成器**，专为工业库位码、货架编码、资产标签等高精度排版与批量出图场景设计。

## ✨ 核心特性

- **双码矢量引擎**：原生 SVG 渲染，同时支持 **二维码（QR Code）** 与 **条形码（Code 128 / Code 39 / EAN-13 / EAN-8 / UPC-A / ITF-14）**，放大不失真。
- **所见即所得排版**：支持圆角外框、文字方位（右 / 下 / 左 / 上 / 隐藏）、基于字形视觉中线的精准居中对齐、X/Y 像素微调、字体字重字距、透明背景与固定画布尺寸。
- **模板保存与复用**：内置工业右侧编码、条形码标签等预设模板；支持保存自定义模板、重命名、复制、设为启动默认模板，以及 **JSON 配置文件导入/导出**。
- **规则化批量生成**：
  - 规则序列语法（如 `A-{01..05}-{01..10}`、`{A..C}-{01..20:2}`）
  - 多行文本 / Excel 复制粘贴（支持 `扫码内容,显示文字` 两列格式）
  - CSV / TXT 文件导入
  - 一键打包导出全套高清 **PNG / JPG `.zip`**
- **纯本地自动扫码校验**：基于 `jsQR` + `@zxing/library` 在浏览器离线反向解码，实时验证当前样式是否可被准确识别，并支持批量校验。
- **隐私友好**：100% 浏览器本地计算，不上传任何编码数据。

## 🚀 本地运行

需要 Node.js 18+（推荐 Node.js 20+）：

```bash
# 安装依赖
npm install

# 启动本地开发服务器
npm run dev
```

启动后在浏览器访问 `http://localhost:5173` 即可使用。

```bash
# 类型检查与生产构建
npm run build

# 本地预览生产构建结果
npm run preview
```

## ☁️ 纯静态部署

执行 `npm run build` 后会生成纯静态目录 `dist/`，可直接部署到任意静态托管平台：

### 方式一：Cloudflare Workers Static Assets（推荐）

项目已内置 [`wrangler.jsonc`](./wrangler.jsonc)，可直接部署：

```bash
npm run build
npx wrangler deploy
```

也可以在 Cloudflare Dashboard 中绑定 GitHub 仓库，构建命令填 `npm run build`，静态资源目录指向 `dist`。

### 方式二：自有服务器（Nginx）

将 `dist/` 目录上传至服务器，配置标准静态站点即可：

```nginx
server {
    listen 80;
    server_name your-domain.com;
    root /var/www/liteqr/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

## 🛠️ 技术栈

- [Vue 3](https://vuejs.org/) + [Vite](https://vite.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS v4](https://tailwindcss.com/) + [Lucide Icons](https://lucide.dev/)
- [qrcode](https://github.com/soldair/node-qrcode) · [JsBarcode](https://github.com/lindell/JsBarcode) · [JSZip](https://stuk.github.io/jszip/)
- [jsQR](https://github.com/cozmo/jsQR) · [@zxing/library](https://github.com/zxing-js/library)

## 📄 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
