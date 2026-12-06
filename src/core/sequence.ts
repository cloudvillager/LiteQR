import type { BatchItem } from '@/types/template'

export interface SequenceParseResult {
  items: BatchItem[]
  truncated: boolean
  totalMatched: number
  error?: string
}

const MAX_SEQUENCE_ITEMS = 2000

/**
 * Expand pattern expressions such as:
 *   "A-{01..05}-{01..10}"
 *   "RACK-{1..20:2}" (with step 2)
 *   "ZONE-{A..C}-{01..04}"
 */
export function expandSequencePattern(pattern: string, maxItems = MAX_SEQUENCE_ITEMS): SequenceParseResult {
  const lines = pattern
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length === 0) {
    return { items: [], truncated: false, totalMatched: 0, error: '请输入序列规则，例如 A-{01..05}-{01..10}' }
  }

  const allCodes: string[] = []
  let totalMatched = 0

  for (const line of lines) {
    const lineResult = expandSinglePatternLine(line, Math.max(0, maxItems - allCodes.length))
    if (lineResult.error) {
      return { items: [], truncated: false, totalMatched: 0, error: lineResult.error }
    }
    totalMatched += lineResult.totalMatched
    allCodes.push(...lineResult.codes)
  }

  const now = Date.now()
  const items: BatchItem[] = allCodes.map((code, index) => ({
    id: `seq-${now}-${index}`,
    code,
    label: '',
    verifyStatus: 'idle',
  }))

  return {
    items,
    truncated: totalMatched > maxItems,
    totalMatched,
  }
}

function expandSinglePatternLine(
  trimmed: string,
  remainingLimit: number,
): { codes: string[]; totalMatched: number; error?: string } {
  const tokenRegex = /\{([^{}]+)\}/g
  const parts: Array<string | string[]> = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = tokenRegex.exec(trimmed)) !== null) {
    if (match.index > lastIndex) {
      parts.push(trimmed.slice(lastIndex, match.index))
    }

    const expr = match[1].trim()
    const expanded = expandToken(expr)
    if (typeof expanded === 'string') {
      return { codes: [], totalMatched: 0, error: expanded }
    }
    parts.push(expanded)
    lastIndex = tokenRegex.lastIndex
  }

  if (lastIndex < trimmed.length) {
    parts.push(trimmed.slice(lastIndex))
  }

  // Compute total cartesian size first to prevent OOM
  let totalMatched = 1
  for (const part of parts) {
    if (Array.isArray(part)) {
      totalMatched *= part.length
    }
  }

  const results: string[] = []
  const build = (idx: number, prefix: string) => {
    if (results.length >= remainingLimit) return
    if (idx >= parts.length) {
      results.push(prefix)
      return
    }
    const part = parts[idx]
    if (typeof part === 'string') {
      build(idx + 1, prefix + part)
    } else {
      for (const value of part) {
        if (results.length >= remainingLimit) return
        build(idx + 1, prefix + value)
      }
    }
  }

  if (remainingLimit > 0) {
    build(0, '')
  }

  return {
    codes: results,
    totalMatched,
  }
}

function expandToken(expr: string): string[] | string {
  // Range syntax: start..end or start..end:step
  if (expr.includes('..')) {
    const [rangePart, stepPart] = expr.split(':')
    const [rawStart, rawEnd] = rangePart.split('..').map((s) => s.trim())
    if (!rawStart || !rawEnd) {
      return `无效区间语法：{${expr}}`
    }

    const step = stepPart ? Number.parseInt(stepPart.trim(), 10) : 1
    if (!Number.isFinite(step) || step <= 0) {
      return `步长必须为正整数：{${expr}}`
    }

    // Numeric range
    if (/^-?\d+$/.test(rawStart) && /^-?\d+$/.test(rawEnd)) {
      const start = Number.parseInt(rawStart, 10)
      const end = Number.parseInt(rawEnd, 10)
      const padLen =
        rawStart.startsWith('0') && rawStart.length > 1
          ? rawStart.length
          : rawEnd.startsWith('0') && rawEnd.length > 1
            ? rawEnd.length
            : 0

      const values: string[] = []
      if (start <= end) {
        for (let n = start; n <= end && values.length <= MAX_SEQUENCE_ITEMS; n += step) {
          values.push(formatNumber(n, padLen))
        }
      } else {
        for (let n = start; n >= end && values.length <= MAX_SEQUENCE_ITEMS; n -= step) {
          values.push(formatNumber(n, padLen))
        }
      }
      return values
    }

    // Single ASCII letter range: A..Z or a..z
    if (/^[A-Za-z]$/.test(rawStart) && /^[A-Za-z]$/.test(rawEnd)) {
      const startCode = rawStart.charCodeAt(0)
      const endCode = rawEnd.charCodeAt(0)
      const values: string[] = []
      if (startCode <= endCode) {
        for (let c = startCode; c <= endCode; c += step) {
          values.push(String.fromCharCode(c))
        }
      } else {
        for (let c = startCode; c >= endCode; c -= step) {
          values.push(String.fromCharCode(c))
        }
      }
      return values
    }

    return `不支持的区间类型：{${expr}}，请使用数字（如 01..10）或字母（如 A..F）`
  }

  // Enumeration syntax: {A,B,C}
  if (expr.includes(',')) {
    const list = expr
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (list.length === 0) return `枚举列表为空：{${expr}}`
    return list
  }

  return [expr]
}

function formatNumber(n: number, padLen: number): string {
  if (padLen <= 0) return String(n)
  if (n < 0) {
    return '-' + String(Math.abs(n)).padStart(padLen, '0')
  }
  return String(n).padStart(padLen, '0')
}

/**
 * Parse multiline text / CSV / Excel-pasted TSV lines.
 * Supports 1 to 3 columns:
 *   A-01-05
 *   https://example.com/a1,A-01-05
 *   A-01-05,A-01-05,电子料区
 *   A-01-05,,电子料区
 */
export function parseBatchText(rawText: string): BatchItem[] {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')

  const now = Date.now()
  const items: BatchItem[] = []

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim()
    if (!line) return

    let code = line
    let label = ''
    let subtitle = ''

    if (line.includes('\t')) {
      const cols = line.split('\t').map(unquoteCsvCell)
      code = cols[0] || ''
      label = cols[1] || ''
      subtitle = cols.slice(2).join(' ').trim()
    } else if (line.includes(',')) {
      const cols = splitCsvRow(line)
      code = cols[0] || ''
      label = cols[1] || ''
      subtitle = cols.slice(2).join(',').trim()
    }

    if (!code) return

    items.push({
      id: `txt-${now}-${idx}`,
      code,
      label: label === code ? '' : label,
      subtitle: subtitle || undefined,
      verifyStatus: 'idle',
    })
  })

  return items
}

function unquoteCsvCell(cell: string): string {
  const trimmed = cell.trim()
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return trimmed.slice(1, -1).replace(/""/g, '"').trim()
  }
  return trimmed
}

function splitCsvRow(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  result.push(current.trim())
  return result
}
