export type CodeType = 'qr' | 'barcode'

export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H'

export type BarcodeFormat = 'CODE128' | 'CODE39' | 'EAN13' | 'EAN8' | 'UPC' | 'ITF14'

export type TextPosition = 'right' | 'bottom' | 'left' | 'top' | 'none'

export type TextAlign = 'start' | 'center' | 'end'

export type FontWeight = 400 | 500 | 600 | 700 | 800

export type SubtitlePosition = 'below' | 'above'

export interface LabelStyleConfig {
  codeType: CodeType

  // QR Code settings
  qrSize: number
  qrErrorCorrection: QrErrorCorrection
  qrQuietZone: number // in modules

  // Barcode settings
  barcodeFormat: BarcodeFormat
  barcodeWidth: number // single bar width in px
  barcodeHeight: number // bar height in px
  barcodeQuietZone: number // margin in px

  // Colors
  fgColor: string
  bgColor: string
  transparentBg: boolean

  // Outer frame around the code
  frameEnabled: boolean
  frameColor: string
  frameWidth: number
  frameRadius: number
  framePadding: number

  // Text label settings
  textPosition: TextPosition
  textAlign: TextAlign
  textGap: number
  textOffsetX: number
  textOffsetY: number
  textColor: string
  fontFamily: string
  fontSize: number
  fontWeight: FontWeight
  letterSpacing: number

  // Subtitle / second line settings
  subtitleEnabled: boolean
  subtitleDefaultText: string
  subtitlePosition: SubtitlePosition
  subtitleGap: number
  subtitleFontSize: number
  subtitleFontWeight: FontWeight
  subtitleColor: string
  subtitleLetterSpacing: number

  // Canvas padding & optional fixed dimensions
  canvasPaddingX: number
  canvasPaddingY: number
  fixedCanvasEnabled: boolean
  fixedCanvasWidth: number
  fixedCanvasHeight: number

  // Export default scale
  exportScale: number
}

export interface LabelTemplate {
  schemaVersion: 1
  id: string
  name: string
  description?: string
  builtin: boolean
  sampleCode: string
  createdAt: number
  updatedAt: number
  config: LabelStyleConfig
}

export interface BatchItem {
  id: string
  code: string
  label: string // if empty, falls back to code
  subtitle?: string // if empty, falls back to config.subtitleDefaultText
  verifyStatus?: 'idle' | 'checking' | 'pass' | 'mismatch' | 'fail'
  verifiedText?: string
  verifyError?: string
}

export interface RenderResult {
  svg: string
  width: number
  height: number
  error?: string
}

export interface VerifyResult {
  status: 'pass' | 'mismatch' | 'fail'
  decodedText?: string
  format?: string
  message: string
  durationMs: number
}

export interface TemplateExportPayload {
  app: 'LiteQR'
  schemaVersion: 1
  exportedAt: string
  templates: LabelTemplate[]
}
