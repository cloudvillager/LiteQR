import type { ExportFormat } from '@/core/exporter'
import type { BatchItem } from '@/types/template'

const WORKSPACE_STORAGE_KEY = 'liteqr.workspaceState.v1'

export interface WorkspaceState {
  mode: 'single' | 'batch'
  batchLeftTab: 'batch' | 'templates'
  leftSidebarWidth: number
  singleCode: string
  useSeparateLabel: boolean
  singleDisplayText: string
  batchItems: BatchItem[] | null // null means never saved -> use initial sample
  selectedBatchId: string | null
  batchExportFormat: ExportFormat
  autoVerify: boolean
  batchInputTab: 'sequence' | 'text' | 'file'
  sequencePattern: string
  rawBatchText: string
  batchViewMode: 'detail' | 'grid'
  previewZoom: number
  showCheckerboard: boolean
}

export function loadWorkspaceState(): Partial<WorkspaceState> {
  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed
  } catch {
    return {}
  }
}

export function saveWorkspaceState(patch: Partial<WorkspaceState>): void {
  try {
    const current = loadWorkspaceState()
    const next: Partial<WorkspaceState> = { ...current, ...patch }
    // Strip transient verification status before persisting batch items
    if (Array.isArray(next.batchItems)) {
      next.batchItems = next.batchItems.slice(0, 2000).map((item) => ({
        id: item.id,
        code: item.code,
        label: item.label,
        subtitle: item.subtitle,
        verifyStatus: 'idle',
      }))
    }
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage quota or private mode errors
  }
}
