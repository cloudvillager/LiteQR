import type {
  BarcodeFormat,
  CodeType,
  FontWeight,
  LabelStyleConfig,
  LabelTemplate,
  QrErrorCorrection,
  SubtitlePosition,
  TextAlign,
  TextPosition,
} from '@/types/template'

const VALID_CODE_TYPES = new Set<CodeType>(['qr', 'barcode'])
const VALID_QR_LEVELS = new Set<QrErrorCorrection>(['L', 'M', 'Q', 'H'])
const VALID_BARCODE_FORMATS = new Set<BarcodeFormat>([
  'CODE128',
  'CODE39',
  'EAN13',
  'EAN8',
  'UPC',
  'ITF14',
])
const VALID_TEXT_POSITIONS = new Set<TextPosition>(['right', 'bottom', 'left', 'top', 'none'])
const VALID_TEXT_ALIGNS = new Set<TextAlign>(['start', 'center', 'end'])
const VALID_FONT_WEIGHTS = new Set<FontWeight>([400, 500, 600, 700, 800])
const VALID_SUBTITLE_POSITIONS = new Set<SubtitlePosition>(['below', 'above'])
const SAFE_COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(0|1|0?\.\d+)\s*\)|transparent)$/

function safeNum(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback
  return Math.min(max, Math.max(min, val))
}

function safeBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback
}

function safeColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback
  const trimmed = val.trim()
  return SAFE_COLOR_RE.test(trimmed) ? trimmed : fallback
}

function safeEnum<T extends string | number>(val: unknown, allowed: Set<T>, fallback: T): T {
  return allowed.has(val as T) ? (val as T) : fallback
}

function safeFontFamily(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback
  const trimmed = val.trim()
  if (!trimmed || trimmed.length > 200 || /[<>`{}]/.test(trimmed)) return fallback
  return trimmed
}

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
  const o = (overrides && typeof overrides === 'object' ? overrides : {}) as Partial<LabelStyleConfig>
  return {
    codeType: safeEnum(o.codeType, VALID_CODE_TYPES, 'qr'),

    qrSize: safeNum(o.qrSize, 164, 48, 600),
    qrErrorCorrection: safeEnum(o.qrErrorCorrection, VALID_QR_LEVELS, 'M'),
    qrQuietZone: safeNum(o.qrQuietZone, 0, 0, 12),

    barcodeFormat: safeEnum(o.barcodeFormat, VALID_BARCODE_FORMATS, 'CODE128'),
    barcodeWidth: safeNum(o.barcodeWidth, 2.2, 0.5, 10),
    barcodeHeight: safeNum(o.barcodeHeight, 84, 20, 400),
    barcodeQuietZone: safeNum(o.barcodeQuietZone, 10, 0, 64),

    fgColor: safeColor(o.fgColor, '#000000'),
    bgColor: safeColor(o.bgColor, '#ffffff'),
    transparentBg: safeBool(o.transparentBg, false),

    frameEnabled: safeBool(o.frameEnabled, true),
    frameColor: safeColor(o.frameColor, '#000000'),
    frameWidth: safeNum(o.frameWidth, 4, 0, 24),
    frameRadius: safeNum(o.frameRadius, 16, 0, 100),
    framePadding: safeNum(o.framePadding, 11, 0, 80),

    textPosition: safeEnum(o.textPosition, VALID_TEXT_POSITIONS, 'right'),
    textAlign: safeEnum(o.textAlign, VALID_TEXT_ALIGNS, 'center'),
    textGap: safeNum(o.textGap, 36, 0, 240),
    textOffsetX: safeNum(o.textOffsetX, 0, -200, 200),
    textOffsetY: safeNum(o.textOffsetY, 0, -200, 200),
    textColor: safeColor(o.textColor, '#000000'),
    fontFamily: safeFontFamily(o.fontFamily, FONT_OPTIONS[0].value),
    fontSize: safeNum(o.fontSize, 96, 8, 240),
    fontWeight: safeEnum(o.fontWeight, VALID_FONT_WEIGHTS, 700),
    letterSpacing: safeNum(o.letterSpacing, 1, -10, 40),

    subtitleEnabled: safeBool(o.subtitleEnabled, false),
    subtitleDefaultText:
      typeof o.subtitleDefaultText === 'string' ? o.subtitleDefaultText.slice(0, 200) : '',
    subtitlePosition: safeEnum(o.subtitlePosition, VALID_SUBTITLE_POSITIONS, 'below'),
    subtitleGap: safeNum(o.subtitleGap, 10, 0, 120),
    subtitleFontSize: safeNum(o.subtitleFontSize, 28, 8, 160),
    subtitleFontWeight: safeEnum(o.subtitleFontWeight, VALID_FONT_WEIGHTS, 500),
    subtitleColor: safeColor(o.subtitleColor, '#475569'),
    subtitleLetterSpacing: safeNum(o.subtitleLetterSpacing, 0.5, -10, 40),

    canvasPaddingX: safeNum(o.canvasPaddingX, 16, 0, 200),
    canvasPaddingY: safeNum(o.canvasPaddingY, 14, 0, 200),
    fixedCanvasEnabled: safeBool(o.fixedCanvasEnabled, false),
    fixedCanvasWidth: safeNum(o.fixedCanvasWidth, 640, 60, 4000),
    fixedCanvasHeight: safeNum(o.fixedCanvasHeight, 240, 60, 4000),

    exportScale: safeNum(o.exportScale, 2, 1, 4),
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
