import JSZip from 'jszip'
import type { BatchItem, LabelStyleConfig } from '@/types/template'
import { renderLabelSvg } from '@/core/svgRenderer'

const WINDOWS_RESERVED_NAME_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

/**
 * Sanitize an arbitrary code string into a safe filename across Windows/macOS/Linux.
 */
export function sanitizeFileName(raw: string, fallback = 'liteqr'): string {
  let cleaned = raw
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^\.+/, '')
    .replace(/[. ]+$/, '')
    .slice(0, 120)
  if (!cleaned) return fallback
  if (WINDOWS_RESERVED_NAME_RE.test(cleaned)) {
    cleaned = `_${cleaned}`
  }
  return cleaned
}

/**
 * Convert an SVG string to a high-resolution PNG Blob via offscreen Canvas.
 */
export async function svgToPngBlob(
  svgString: string,
  width: number,
  height: number,
  scale = 2,
  bgColorForOpaque?: string,
): Promise<Blob> {
  return svgToRasterBlob(svgString, width, height, scale, 'image/png', bgColorForOpaque)
}

/**
 * Convert an SVG string to a high-quality JPG Blob via offscreen Canvas.
 * Always fills an opaque backdrop (defaults to white) because JPEG has no alpha channel.
 */
export async function svgToJpgBlob(
  svgString: string,
  width: number,
  height: number,
  scale = 2,
  bgColor = '#ffffff',
  quality = 0.95,
): Promise<Blob> {
  return svgToRasterBlob(svgString, width, height, scale, 'image/jpeg', bgColor || '#ffffff', quality)
}

async function svgToRasterBlob(
  svgString: string,
  width: number,
  height: number,
  scale: number,
  mimeType: 'image/png' | 'image/jpeg',
  bgColorForOpaque?: string,
  quality?: number,
): Promise<Blob> {
  const safeScale = Math.max(0.5, Math.min(8, scale))
  const outWidth = Math.max(1, Math.round(width * safeScale))
  const outHeight = Math.max(1, Math.round(height * safeScale))

  const img = await loadSvgImage(svgString)
  const canvas = document.createElement('canvas')
  canvas.width = outWidth
  canvas.height = outHeight

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法初始化 Canvas 上下文')

  if (bgColorForOpaque) {
    ctx.fillStyle = bgColorForOpaque
    ctx.fillRect(0, 0, outWidth, outHeight)
  }

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, outWidth, outHeight)

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error(mimeType === 'image/jpeg' ? 'JPG 导出失败' : 'PNG 导出失败'))
      },
      mimeType,
      quality,
    )
  })
}

export function loadSvgImage(svgString: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('SVG 图像加载失败'))
    }
    img.src = url
  })
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function downloadPng(
  svgString: string,
  width: number,
  height: number,
  scale: number,
  baseName: string,
): Promise<void> {
  const blob = await svgToPngBlob(svgString, width, height, scale)
  triggerBlobDownload(blob, `${sanitizeFileName(baseName)}.png`)
}

export async function downloadJpg(
  svgString: string,
  width: number,
  height: number,
  scale: number,
  baseName: string,
  bgColor = '#ffffff',
): Promise<void> {
  const blob = await svgToJpgBlob(svgString, width, height, scale, bgColor)
  triggerBlobDownload(blob, `${sanitizeFileName(baseName)}.jpg`)
}

export async function copyPngToClipboard(
  svgString: string,
  width: number,
  height: number,
  scale: number,
): Promise<void> {
  if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
    throw new Error('当前浏览器环境不支持复制图片到剪贴板（请使用 HTTPS 或 localhost）')
  }
  const blob = await svgToPngBlob(svgString, width, height, scale)
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
}

export type ExportFormat = 'png' | 'jpg'

export interface BatchExportOptions {
  items: BatchItem[]
  config: LabelStyleConfig
  format: ExportFormat
  scale: number
  onProgress?: (completed: number, total: number) => void
  signal?: AbortSignal
}

export interface BatchExportSummary {
  exportedCount: number
  failedItems: Array<{ code: string; error: string }>
}

export async function exportBatchZip(options: BatchExportOptions): Promise<BatchExportSummary> {
  const { items, config, format, scale, onProgress, signal } = options
  const zip = new JSZip()
  const usedLowerNames = new Set<string>()
  const failedItems: Array<{ code: string; error: string }> = []

  const total = items.length
  let exportedCount = 0

  for (let i = 0; i < total; i++) {
    if (signal?.aborted) {
      throw new Error('已取消批量导出')
    }

    const item = items[i]
    const displayText = item.label || item.code
    const rendered = renderLabelSvg(item.code, displayText, config, item.subtitle || '')

    if (rendered.error || !rendered.svg) {
      failedItems.push({ code: item.code, error: rendered.error || '渲染失败' })
      onProgress?.(i + 1, total)
      continue
    }

    const rawBase = sanitizeFileName(item.label || item.code, `item_${i + 1}`)
    let uniqueBase = rawBase
    let suffix = 2
    while (usedLowerNames.has(uniqueBase.toLowerCase())) {
      uniqueBase = `${rawBase}_${suffix}`
      suffix++
    }
    usedLowerNames.add(uniqueBase.toLowerCase())

    if (format === 'jpg') {
      const jpgBg = config.transparentBg ? '#ffffff' : config.bgColor
      const blob = await svgToJpgBlob(rendered.svg, rendered.width, rendered.height, scale, jpgBg)
      zip.file(`${uniqueBase}.jpg`, blob)
    } else {
      const blob = await svgToPngBlob(rendered.svg, rendered.width, rendered.height, scale)
      zip.file(`${uniqueBase}.png`, blob)
    }

    exportedCount++
    onProgress?.(i + 1, total)

    // Yield to browser main thread periodically to keep UI responsive
    if (i % 8 === 7) {
      await new Promise((r) => setTimeout(r, 0))
    }
  }

  if (exportedCount === 0) {
    throw new Error('没有可导出的有效图片，请检查编码内容是否符合当前码制要求')
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' })
  const stamp = new Date().toISOString().slice(0, 10)
  triggerBlobDownload(zipBlob, `LiteQR_${format.toUpperCase()}_${exportedCount}pcs_${stamp}.zip`)

  return { exportedCount, failedItems }
}
