import jsQR from 'jsqr'
import {
  BarcodeFormat as ZxingBarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  GlobalHistogramBinarizer,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
} from '@zxing/library'
import { loadSvgImage } from '@/core/exporter'
import type { BarcodeFormat, CodeType, VerifyResult } from '@/types/template'

const FORMAT_MAP: Record<BarcodeFormat, ZxingBarcodeFormat[]> = {
  CODE128: [ZxingBarcodeFormat.CODE_128],
  CODE39: [ZxingBarcodeFormat.CODE_39],
  EAN13: [ZxingBarcodeFormat.EAN_13],
  EAN8: [ZxingBarcodeFormat.EAN_8],
  UPC: [ZxingBarcodeFormat.UPC_A, ZxingBarcodeFormat.UPC_E],
  ITF14: [ZxingBarcodeFormat.ITF],
}

const CHECK_DIGIT_FORMATS: Partial<Record<BarcodeFormat, number>> = {
  EAN13: 12,
  EAN8: 7,
  UPC: 11,
  ITF14: 13,
}

function rgbaToLuminance(rgba: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const luminances = new Uint8ClampedArray(width * height)
  for (let i = 0, p = 0; i < luminances.length; i++, p += 4) {
    const r = rgba[p]
    const g = rgba[p + 1]
    const b = rgba[p + 2]
    // Fast perceptual luminance
    luminances[i] = (r * 77 + g * 150 + b * 29) >> 8
  }
  return luminances
}

function decodeWithZxing(
  imageData: ImageData,
  formats: ZxingBarcodeFormat[],
): { text: string; format: string } | null {
  const { width, height, data } = imageData
  const luminances = rgbaToLuminance(data, width, height)
  const source = new RGBLuminanceSource(luminances, width, height)

  const hints = new Map<DecodeHintType, unknown>()
  hints.set(DecodeHintType.TRY_HARDER, true)
  hints.set(DecodeHintType.POSSIBLE_FORMATS, formats)

  const reader = new MultiFormatReader()
  reader.setHints(hints)

  // Try HybridBinarizer first, then GlobalHistogramBinarizer
  for (const createBinarizer of [
    () => new HybridBinarizer(source),
    () => new GlobalHistogramBinarizer(source),
  ]) {
    try {
      const bitmap = new BinaryBitmap(createBinarizer())
      const result = reader.decode(bitmap)
      if (result) {
        return {
          text: result.getText(),
          format: ZxingBarcodeFormat[result.getBarcodeFormat()] || 'UNKNOWN',
        }
      }
    } catch {
      // Try next binarizer
    } finally {
      reader.reset()
    }
  }

  return null
}

function isExpectedMatch(
  decoded: string,
  expected: string,
  codeType: CodeType,
  barcodeFormat?: BarcodeFormat,
): { matched: boolean; note?: string } {
  if (decoded === expected) {
    return { matched: true }
  }
  if (codeType === 'barcode' && barcodeFormat) {
    const baseLen = CHECK_DIGIT_FORMATS[barcodeFormat]
    if (baseLen && expected.length === baseLen && decoded.length === baseLen + 1 && decoded.startsWith(expected)) {
      return {
        matched: true,
        note: `含自动校验位 ${decoded}`,
      }
    }
  }
  return { matched: false }
}

/**
 * Render the generated SVG onto an offscreen white-backed Canvas and decode it back
 * to verify scan readability & content accuracy.
 */
export async function verifyLabelSvg(
  svgString: string,
  width: number,
  height: number,
  expectedCode: string,
  codeType: CodeType,
  barcodeFormat?: BarcodeFormat,
): Promise<VerifyResult> {
  const start = performance.now()
  const expected = expectedCode.trim()

  if (!svgString || !width || !height || !expected) {
    return {
      status: 'fail',
      message: '无有效图像可供校验',
      durationMs: Math.round(performance.now() - start),
    }
  }

  try {
    const img = await loadSvgImage(svgString)

    // Render at a crisp scan resolution with a clean white margin so real-world decoders have quiet zone context
    const maxDim = Math.max(width, height)
    const scale = maxDim < 420 ? Math.min(3, 640 / maxDim) : maxDim > 1100 ? 1100 / maxDim : 1.5
    const pad = 24
    const drawW = Math.max(1, Math.round(width * scale))
    const drawH = Math.max(1, Math.round(height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = drawW + pad * 2
    canvas.height = drawH + pad * 2

    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      throw new Error('无法创建校验画布')
    }

    // White paper simulation backdrop
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(img, pad, pad, drawW, drawH)

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)

    let decodedText: string | undefined
    let decodedFormat: string | undefined

    if (codeType === 'qr') {
      const qrResult = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      })
      if (qrResult?.data) {
        decodedText = qrResult.data
        decodedFormat = 'QR_CODE'
      } else {
        const zxingQr = decodeWithZxing(imageData, [ZxingBarcodeFormat.QR_CODE])
        if (zxingQr) {
          decodedText = zxingQr.text
          decodedFormat = zxingQr.format
        }
      }
    } else {
      const preferredFormats = barcodeFormat
        ? FORMAT_MAP[barcodeFormat]
        : [
            ZxingBarcodeFormat.CODE_128,
            ZxingBarcodeFormat.CODE_39,
            ZxingBarcodeFormat.EAN_13,
            ZxingBarcodeFormat.EAN_8,
            ZxingBarcodeFormat.UPC_A,
            ZxingBarcodeFormat.ITF,
          ]
      const zxingRes = decodeWithZxing(imageData, preferredFormats)
      if (zxingRes) {
        decodedText = zxingRes.text
        decodedFormat = zxingRes.format
      }
    }

    const durationMs = Math.round(performance.now() - start)

    if (!decodedText) {
      return {
        status: 'fail',
        message:
          codeType === 'qr'
            ? '未能识别二维码：请尝试增大尺寸、增加外框内边距或提高颜色对比度'
            : '未能识别条形码：请尝试增大单条宽度、条码高度或静区留白',
        durationMs,
      }
    }

    const check = isExpectedMatch(decodedText, expected, codeType, barcodeFormat)
    if (check.matched) {
      return {
        status: 'pass',
        decodedText,
        format: decodedFormat,
        message: check.note ? `校验通过（${check.note}）` : `校验通过：${decodedText}`,
        durationMs,
      }
    }

    return {
      status: 'mismatch',
      decodedText,
      format: decodedFormat,
      message: `识别内容不一致：扫出「${decodedText}」，预期「${expected}」`,
      durationMs,
    }
  } catch (err) {
    return {
      status: 'fail',
      message: err instanceof Error ? err.message : '校验过程出错',
      durationMs: Math.round(performance.now() - start),
    }
  }
}
