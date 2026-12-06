import type { LabelStyleConfig, LabelTemplate } from '@/types/template'

export const FONT_OPTIONS = [
  {
    label: '现代无衬线 (Arial / 系统默认)',
    value: 'Arial, "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif',
  },
  {
    label: '工业黑体 (Segoe UI / 思源黑)',
    value: '"Segoe UI", "PingFang SC", "Microsoft YaHei", Roboto, sans-serif',
  },
  {
    label: '等宽编码体 (Consolas / Mono)',
    value: '"JetBrains Mono", Consolas, "Courier New", monospace',
  },
  {
    label: '紧凑粗体 (Impact / Arial Black)',
    value: '"Arial Black", Arial, "Microsoft YaHei", sans-serif',
  },
  {
    label: '衬线体 (Georgia / 宋体)',
    value: 'Georgia, "Times New Roman", "Songti SC", serif',
  },
] as const

export const BARCODE_FORMAT_OPTIONS = [
  { value: 'CODE128', label: 'Code 128（通用，支持字母+数字+符号）', sample: 'A-01-05' },
  { value: 'CODE39', label: 'Code 39（工业标准，大写字母+数字）', sample: 'A-01-05' },
  { value: 'EAN13', label: 'EAN-13（12-13位纯数字商品码）', sample: '6901234567892' },
  { value: 'EAN8', label: 'EAN-8（7-8位纯数字短商品码）', sample: '69012344' },
  { value: 'UPC', label: 'UPC-A（11-12位纯数字北美码）', sample: '012345678905' },
  { value: 'ITF14', label: 'ITF-14（13-14位纯数字物流箱码）', sample: '10012345678902' },
] as const

export function createBaseConfig(overrides: Partial<LabelStyleConfig> = {}): LabelStyleConfig {
  return {
    codeType: 'qr',

    qrSize: 164,
    qrErrorCorrection: 'M',
    qrQuietZone: 0,

    barcodeFormat: 'CODE128',
    barcodeWidth: 2.2,
    barcodeHeight: 84,
    barcodeQuietZone: 10,

    fgColor: '#000000',
    bgColor: '#ffffff',
    transparentBg: false,

    frameEnabled: true,
    frameColor: '#000000',
    frameWidth: 4,
    frameRadius: 16,
    framePadding: 11,

    textPosition: 'right',
    textAlign: 'center',
    textGap: 36,
    textOffsetX: 0,
    textOffsetY: 0,
    textColor: '#000000',
    fontFamily: FONT_OPTIONS[0].value,
    fontSize: 96,
    fontWeight: 700,
    letterSpacing: 1,

    subtitleEnabled: false,
    subtitleDefaultText: '',
    subtitlePosition: 'below',
    subtitleGap: 10,
    subtitleFontSize: 28,
    subtitleFontWeight: 500,
    subtitleColor: '#475569',
    subtitleLetterSpacing: 0.5,

    canvasPaddingX: 16,
    canvasPaddingY: 14,
    fixedCanvasEnabled: false,
    fixedCanvasWidth: 640,
    fixedCanvasHeight: 240,

    exportScale: 2,
    ...overrides,
  }
}

export const BUILTIN_TEMPLATES: LabelTemplate[] = [
  {
    schemaVersion: 1,
    id: 'builtin-classic-right-qr',
    name: '经典右侧编码 · 二维码',
    description: '圆角黑框二维码 + 右侧大号粗体垂直居中编码（默认模板）',
    builtin: true,
    sampleCode: 'A-01-05',
    createdAt: 1735689600000,
    updatedAt: 1735689600000,
    config: createBaseConfig(),
  },
  {
    schemaVersion: 1,
    id: 'builtin-classic-bottom-barcode',
    name: '工业标签 · 条形码',
    description: 'Code 128 条形码 + 下方居中清晰编码',
    builtin: true,
    sampleCode: 'A-01-05',
    createdAt: 1735689600000,
    updatedAt: 1735689600000,
    config: createBaseConfig({
      codeType: 'barcode',
      barcodeFormat: 'CODE128',
      barcodeWidth: 2.6,
      barcodeHeight: 88,
      barcodeQuietZone: 12,
      frameEnabled: false,
      textPosition: 'bottom',
      textAlign: 'center',
      textGap: 14,
      fontSize: 34,
      fontWeight: 700,
      letterSpacing: 3,
      canvasPaddingX: 20,
      canvasPaddingY: 16,
    }),
  },
  {
    schemaVersion: 1,
    id: 'builtin-bottom-qr',
    name: '方形贴纸 · 下方编码',
    description: '圆角黑框二维码 + 下方居中大字编码',
    builtin: true,
    sampleCode: 'A-01-05',
    createdAt: 1735689600000,
    updatedAt: 1735689600000,
    config: createBaseConfig({
      qrSize: 180,
      frameEnabled: true,
      frameWidth: 3.5,
      frameRadius: 14,
      framePadding: 10,
      textPosition: 'bottom',
      textAlign: 'center',
      textGap: 16,
      fontSize: 42,
      fontWeight: 700,
      letterSpacing: 1,
      canvasPaddingX: 20,
      canvasPaddingY: 18,
    }),
  },
  {
    schemaVersion: 1,
    id: 'builtin-minimal-qr',
    name: '极简无框 · 纯二维码',
    description: '标准无文字纯二维码，适合嵌入海报或系统页面',
    builtin: true,
    sampleCode: 'A-01-05',
    createdAt: 1735689600000,
    updatedAt: 1735689600000,
    config: createBaseConfig({
      qrSize: 220,
      qrQuietZone: 2,
      frameEnabled: false,
      textPosition: 'none',
      canvasPaddingX: 12,
      canvasPaddingY: 12,
    }),
  },
]
