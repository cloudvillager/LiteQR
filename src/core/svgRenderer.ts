import QRCode from 'qrcode'
import JsBarcode from 'jsbarcode'
import type { LabelStyleConfig, RenderResult } from '@/types/template'

let measureCanvas: HTMLCanvasElement | null = null

interface TextMetricsBox {
  width: number
  height: number
  ascent: number
  descent: number
}

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas')
  }
  return measureCanvas.getContext('2d')
}

function measureTextVisualBox(
  text: string,
  fontSize: number,
  fontWeight: number,
  fontFamily: string,
  letterSpacing: number,
): TextMetricsBox {
  const ctx = getMeasureContext()
  if (!ctx) {
    const fallbackWidth = Math.max(fontSize * 0.6 * text.length + Math.max(0, text.length - 1) * letterSpacing, 10)
    const ascent = fontSize * 0.72
    const descent = fontSize * 0.08
    return {
      width: fallbackWidth,
      height: ascent + descent,
      ascent,
      descent,
    }
  }

  ctx.save()
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`

  // Apply letterSpacing if supported by browser Canvas2D
  const canvasCtx = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  let appliedNativeLetterSpacing = false
  if ('letterSpacing' in canvasCtx) {
    canvasCtx.letterSpacing = `${letterSpacing}px`
    appliedNativeLetterSpacing = true
  }

  const metrics = ctx.measureText(text)
  ctx.restore()

  const extraSpacing = appliedNativeLetterSpacing ? 0 : Math.max(0, [...text].length - 1) * letterSpacing
  const bboxWidth =
    typeof metrics.actualBoundingBoxLeft === 'number' && typeof metrics.actualBoundingBoxRight === 'number'
      ? metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight
      : metrics.width

  const width = Math.max(metrics.width, bboxWidth) + extraSpacing
  const ascent =
    typeof metrics.actualBoundingBoxAscent === 'number' && metrics.actualBoundingBoxAscent > 0
      ? metrics.actualBoundingBoxAscent
      : fontSize * 0.72
  const descent =
    typeof metrics.actualBoundingBoxDescent === 'number' && metrics.actualBoundingBoxDescent >= 0
      ? metrics.actualBoundingBoxDescent
      : fontSize * 0.08

  return {
    width: Math.ceil(width),
    height: Math.ceil(ascent + descent),
    ascent,
    descent,
  }
}

function safeAttrNum(value: unknown, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function buildQrInnerSvg(
  value: string,
  config: LabelStyleConfig,
): { innerSvg: string; width: number; height: number } {
  const qr = QRCode.create(value, {
    errorCorrectionLevel: config.qrErrorCorrection,
  })
  const modules = qr.modules
  const count = modules.size
  const quiet = Math.max(0, config.qrQuietZone)
  const totalModules = count + quiet * 2
  const moduleSize = config.qrSize / totalModules

  // Combine adjacent dark cells horizontally per row into merged path segments for crisp, tiny SVG
  const pathParts: string[] = []
  for (let row = 0; row < count; row++) {
    let col = 0
    while (col < count) {
      if (modules.get(row, col)) {
        const startCol = col
        while (col < count && modules.get(row, col)) {
          col++
        }
        const runLength = col - startCol
        const x = (startCol + quiet) * moduleSize
        const y = (row + quiet) * moduleSize
        const w = runLength * moduleSize
        // Slight vertical overlap (0.02px) avoids hairline anti-aliasing seams on fractional scales
        pathParts.push(`M${x.toFixed(3)},${y.toFixed(3)}h${w.toFixed(3)}v${(moduleSize + 0.02).toFixed(3)}h-${w.toFixed(3)}z`)
      } else {
        col++
      }
    }
  }

  return {
    innerSvg: `<path d="${pathParts.join('')}" fill="${escapeXml(config.fgColor)}" shape-rendering="crispEdges"/>`,
    width: config.qrSize,
    height: config.qrSize,
  }
}

function buildBarcodeInnerSvg(
  value: string,
  config: LabelStyleConfig,
): { innerSvg: string; width: number; height: number } {
  if (typeof document === 'undefined') {
    throw new Error('条形码渲染需要在浏览器环境中运行')
  }

  const tempSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  let isValid = true

  JsBarcode(tempSvg, value, {
    format: config.barcodeFormat,
    width: config.barcodeWidth,
    height: config.barcodeHeight,
    displayValue: false,
    margin: Math.max(0, config.barcodeQuietZone),
    lineColor: config.fgColor,
    background: 'transparent',
    xmlDocument: document,
    valid: (valid: boolean) => {
      isValid = valid
    },
  })

  if (!isValid) {
    throw new Error(`当前内容「${value}」不符合 ${config.barcodeFormat} 码制规范`)
  }

  const rawWidth = Number.parseFloat(tempSvg.getAttribute('width') || '0')
  const rawHeight = Number.parseFloat(tempSvg.getAttribute('height') || '0')
  if (!rawWidth || !rawHeight) {
    throw new Error(`无法使用 ${config.barcodeFormat} 生成条形码，请检查输入字符`)
  }

  // Extract bar rectangles (skip background rect if JsBarcode added one)
  const rects = Array.from(tempSvg.querySelectorAll('rect'))
  const barElements: string[] = []

  // JsBarcode puts bars inside a <g transform="translate(margin, margin)">
  const groups = Array.from(tempSvg.querySelectorAll('g'))
  if (groups.length > 0) {
    for (const g of groups) {
      const transform = g.getAttribute('transform') || ''
      const gRects = Array.from(g.querySelectorAll('rect'))
        .map((r) => {
          const x = r.getAttribute('x') || '0'
          const y = r.getAttribute('y') || '0'
          const w = r.getAttribute('width') || '0'
          const h = r.getAttribute('height') || '0'
          return `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`
        })
        .join('')
      barElements.push(
        `<g ${transform ? `transform="${escapeXml(transform)}"` : ''} fill="${escapeXml(config.fgColor)}" shape-rendering="crispEdges">${gRects}</g>`,
      )
    }
  } else {
    for (const r of rects) {
      const fill = r.getAttribute('fill')
      if (fill === 'transparent' || fill === 'none') continue
      const x = r.getAttribute('x') || '0'
      const y = r.getAttribute('y') || '0'
      const w = r.getAttribute('width') || '0'
      const h = r.getAttribute('height') || '0'
      barElements.push(
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${escapeXml(config.fgColor)}" shape-rendering="crispEdges"/>`,
      )
    }
  }

  return {
    innerSvg: barElements.join(''),
    width: Math.ceil(rawWidth),
    height: Math.ceil(rawHeight),
  }
}

export function renderLabelSvg(
  codeValue: string,
  displayText: string,
  config: LabelStyleConfig,
  subtitleText = '',
): RenderResult {
  const cleanCode = codeValue.trim()
  if (!cleanCode) {
    return {
      svg: '',
      width: 0,
      height: 0,
      error: '请输入需要编码的内容',
    }
  }

  let codeGraphic: { innerSvg: string; width: number; height: number }
  try {
    codeGraphic =
      config.codeType === 'qr'
        ? buildQrInnerSvg(cleanCode, config)
        : buildBarcodeInnerSvg(cleanCode, config)
  } catch (err) {
    const msg = err instanceof Error ? err.message : '生成失败，请检查编码内容与码制'
    return {
      svg: '',
      width: 0,
      height: 0,
      error: msg,
    }
  }

  // Code box (including optional outer frame + inner padding)
  const frameInset = config.frameEnabled ? config.framePadding + config.frameWidth : 0
  const codeBoxWidth = codeGraphic.width + frameInset * 2
  const codeBoxHeight = codeGraphic.height + frameInset * 2

  // Main text & optional subtitle measurement
  const finalText = displayText.trim()
  const finalSubtitle = config.subtitleEnabled
    ? (subtitleText.trim() || config.subtitleDefaultText.trim())
    : ''

  const hasMainText = config.textPosition !== 'none' && finalText.length > 0
  const hasSubtitle = config.textPosition !== 'none' && finalSubtitle.length > 0
  const showText = hasMainText || hasSubtitle

  const mainBox = hasMainText
    ? measureTextVisualBox(
        finalText,
        config.fontSize,
        config.fontWeight,
        config.fontFamily,
        config.letterSpacing,
      )
    : { width: 0, height: 0, ascent: 0, descent: 0 }

  const subBox = hasSubtitle
    ? measureTextVisualBox(
        finalSubtitle,
        config.subtitleFontSize,
        config.subtitleFontWeight,
        config.fontFamily,
        config.subtitleLetterSpacing,
      )
    : { width: 0, height: 0, ascent: 0, descent: 0 }

  const lineGap = hasMainText && hasSubtitle ? Math.max(0, config.subtitleGap) : 0
  const textBox = {
    width: Math.max(mainBox.width, subBox.width),
    height: mainBox.height + lineGap + subBox.height,
  }

  // Compute content group bounding box before outer canvas padding
  const isHorizontal = config.textPosition === 'left' || config.textPosition === 'right'
  const gap = showText ? config.textGap : 0

  let contentWidth = codeBoxWidth
  let contentHeight = codeBoxHeight

  let codeBoxX = 0
  let codeBoxY = 0
  let textAreaX = 0
  let textAreaY = 0

  if (showText) {
    if (isHorizontal) {
      contentWidth = codeBoxWidth + gap + textBox.width
      contentHeight = Math.max(codeBoxHeight, textBox.height)

      codeBoxY = (contentHeight - codeBoxHeight) / 2
      if (config.textPosition === 'right') {
        codeBoxX = 0
        textAreaX = codeBoxWidth + gap
      } else {
        textAreaX = 0
        codeBoxX = textBox.width + gap
      }

      // Vertical alignment for left/right text block relative to codeBox
      if (config.textAlign === 'start') {
        textAreaY = codeBoxY
      } else if (config.textAlign === 'end') {
        textAreaY = codeBoxY + codeBoxHeight - textBox.height
      } else {
        // Visually centered relative to code box
        textAreaY = (contentHeight - textBox.height) / 2
      }
    } else {
      contentWidth = Math.max(codeBoxWidth, textBox.width)
      contentHeight = codeBoxHeight + gap + textBox.height

      codeBoxX = (contentWidth - codeBoxWidth) / 2
      if (config.textPosition === 'bottom') {
        codeBoxY = 0
        textAreaY = codeBoxHeight + gap
      } else {
        textAreaY = 0
        codeBoxY = textBox.height + gap
      }

      // Horizontal alignment for top/bottom text block
      if (config.textAlign === 'start') {
        textAreaX = 0
      } else if (config.textAlign === 'end') {
        textAreaX = contentWidth - textBox.width
      } else {
        textAreaX = (contentWidth - textBox.width) / 2
      }
    }
  }

  // Outer canvas sizing
  const autoWidth = Math.ceil(contentWidth + config.canvasPaddingX * 2)
  const autoHeight = Math.ceil(contentHeight + config.canvasPaddingY * 2)

  const canvasWidth = config.fixedCanvasEnabled ? Math.max(60, Math.round(config.fixedCanvasWidth)) : autoWidth
  const canvasHeight = config.fixedCanvasEnabled ? Math.max(60, Math.round(config.fixedCanvasHeight)) : autoHeight

  // Center the content group inside the canvas (with padding respected in auto mode)
  const originX = config.fixedCanvasEnabled ? (canvasWidth - contentWidth) / 2 : config.canvasPaddingX
  const originY = config.fixedCanvasEnabled ? (canvasHeight - contentHeight) / 2 : config.canvasPaddingY

  const finalCodeBoxX = originX + codeBoxX
  const finalCodeBoxY = originY + codeBoxY
  const finalCodeInnerX = finalCodeBoxX + frameInset
  const finalCodeInnerY = finalCodeBoxY + frameInset

  // Background rect
  const bgSvg = config.transparentBg
    ? ''
    : `<rect x="0" y="0" width="${canvasWidth}" height="${canvasHeight}" fill="${escapeXml(config.bgColor)}"/>`

  // Optional outer frame rect around the code
  let frameSvg = ''
  const frameWidth = Math.max(0, safeAttrNum(config.frameWidth, 0))
  if (config.frameEnabled && frameWidth > 0) {
    const halfStroke = frameWidth / 2
    const rectX = finalCodeBoxX + halfStroke
    const rectY = finalCodeBoxY + halfStroke
    const rectW = Math.max(1, codeBoxWidth - frameWidth)
    const rectH = Math.max(1, codeBoxHeight - frameWidth)
    const maxRadius = Math.min(rectW, rectH) / 2
    const rx = Math.min(Math.max(0, safeAttrNum(config.frameRadius, 0)), maxRadius)

    frameSvg = `<rect x="${rectX.toFixed(2)}" y="${rectY.toFixed(2)}" width="${rectW.toFixed(2)}" height="${rectH.toFixed(2)}" rx="${rx.toFixed(2)}" ry="${rx.toFixed(2)}" fill="none" stroke="${escapeXml(config.frameColor)}" stroke-width="${frameWidth.toFixed(2)}"/>`
  }

  // Text elements (main line + optional subtitle) using optical visual center baselines
  let textSvg = ''
  if (showText) {
    const blockLeftX = originX + textAreaX + safeAttrNum(config.textOffsetX, 0)
    const blockTopY = originY + textAreaY + safeAttrNum(config.textOffsetY, 0)

    const alignLineX = (lineWidth: number): number => {
      if (isHorizontal) {
        return config.textPosition === 'left'
          ? blockLeftX + (textBox.width - lineWidth)
          : blockLeftX
      }
      if (config.textAlign === 'start') return blockLeftX
      if (config.textAlign === 'end') return blockLeftX + (textBox.width - lineWidth)
      return blockLeftX + (textBox.width - lineWidth) / 2
    }

    const subtitleFirst = config.subtitlePosition === 'above'
    const mainTopY = subtitleFirst && hasSubtitle ? blockTopY + subBox.height + lineGap : blockTopY
    const subTopY = subtitleFirst ? blockTopY : blockTopY + (hasMainText ? mainBox.height + lineGap : 0)

    const textParts: string[] = []

    if (hasMainText) {
      const x = alignLineX(mainBox.width)
      const centerY = mainTopY + mainBox.height / 2
      const baselineY = centerY + (mainBox.ascent - mainBox.descent) / 2
      const mainSize = Math.max(8, safeAttrNum(config.fontSize, 96))
      const mainWeight = Math.round(safeAttrNum(config.fontWeight, 700))
      const mainLs = safeAttrNum(config.letterSpacing, 0)
      const lsAttr = mainLs !== 0 ? ` letter-spacing="${mainLs.toFixed(2)}"` : ''
      textParts.push(
        `<text x="${x.toFixed(2)}" y="${baselineY.toFixed(2)}" fill="${escapeXml(config.textColor)}" font-family="${escapeXml(config.fontFamily)}" font-size="${mainSize.toFixed(2)}" font-weight="${mainWeight}"${lsAttr}>${escapeXml(finalText)}</text>`,
      )
    }

    if (hasSubtitle) {
      const x = alignLineX(subBox.width)
      const centerY = subTopY + subBox.height / 2
      const baselineY = centerY + (subBox.ascent - subBox.descent) / 2
      const subSize = Math.max(8, safeAttrNum(config.subtitleFontSize, 28))
      const subWeight = Math.round(safeAttrNum(config.subtitleFontWeight, 500))
      const subLs = safeAttrNum(config.subtitleLetterSpacing, 0)
      const lsAttr = subLs !== 0 ? ` letter-spacing="${subLs.toFixed(2)}"` : ''
      textParts.push(
        `<text x="${x.toFixed(2)}" y="${baselineY.toFixed(2)}" fill="${escapeXml(config.subtitleColor)}" font-family="${escapeXml(config.fontFamily)}" font-size="${subSize.toFixed(2)}" font-weight="${subWeight}"${lsAttr}>${escapeXml(finalSubtitle)}</text>`,
      )
    }

    textSvg = textParts.join('')
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasWidth}" height="${canvasHeight}" viewBox="0 0 ${canvasWidth} ${canvasHeight}">`,
    bgSvg,
    frameSvg,
    `<g transform="translate(${finalCodeInnerX.toFixed(2)}, ${finalCodeInnerY.toFixed(2)})">${codeGraphic.innerSvg}</g>`,
    textSvg,
    `</svg>`,
  ]
    .filter(Boolean)
    .join('')

  return {
    svg,
    width: canvasWidth,
    height: canvasHeight,
  }
}
