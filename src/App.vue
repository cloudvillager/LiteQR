<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Bookmark, Layers, Loader2 } from 'lucide-vue-next'
import TopBar from '@/components/TopBar.vue'
import TemplateSidebar from '@/components/TemplateSidebar.vue'
import PreviewCanvas from '@/components/PreviewCanvas.vue'
import PropertiesPanel from '@/components/PropertiesPanel.vue'
import BatchPanel from '@/components/BatchPanel.vue'
import SaveTemplateModal from '@/components/SaveTemplateModal.vue'
import DedupeConfirmModal, { type DuplicateGroup } from '@/components/DedupeConfirmModal.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import LoginView from '@/components/LoginView.vue'
import { MAX_CUSTOM_TEMPLATES, useTemplates } from '@/composables/useTemplates'
import { fetchAuthStatus, loginWithPassword, logoutSession } from '@/core/cloudApi'
import { renderLabelSvg } from '@/core/svgRenderer'
import { verifyLabelSvg } from '@/core/verifier'
import {
  copyPngToClipboard,
  downloadJpg,
  downloadPng,
  exportBatchZip,
  triggerBlobDownload,
  type ExportFormat,
} from '@/core/exporter'
import { expandSequencePattern } from '@/core/sequence'
import { loadWorkspaceState, saveWorkspaceState } from '@/core/workspaceStorage'
import type { BatchItem, LabelTemplate, VerifyResult } from '@/types/template'

// Auth gate state (Mode A: full-site gate when Cloudflare Worker API is active)
const authChecking = ref(true)
const authMode = ref<'cloud' | 'local'>('local')
const authConfigured = ref(true)
const authConfigWarning = ref<string | undefined>(undefined)
const isAuthenticated = ref(false)
const loginSubmitting = ref(false)
const loginError = ref('')

const {
  allTemplates,
  builtinTemplates,
  hiddenBuiltinCount,
  customTemplates,
  activeTemplateId,
  activeTemplate,
  defaultTemplateId,
  currentConfig,
  hasUnsavedChanges,
  syncStatus,
  syncError,
  enableCloudSync,
  disableCloudSync,
  retryCloudSync,
  selectTemplate,
  resetToActiveTemplate,
  saveAsNewTemplate,
  updateActiveCustomTemplate,
  renameTemplate,
  duplicateTemplate,
  deleteTemplate,
  restoreBuiltinTemplates,
  setAsDefaultTemplate,
  exportTemplatesJson,
  importTemplatesJson,
} = useTemplates({
  onAuthExpired: () => {
    isAuthenticated.value = false
    loginError.value = '登录已过期，请重新输入密码'
  },
})

// Restore last workspace UI state across page refreshes
const savedWorkspace = loadWorkspaceState()

// Mode & Sidebar tabs
const mode = ref<'single' | 'batch'>(savedWorkspace.mode === 'batch' ? 'batch' : 'single')
const batchLeftTab = ref<'batch' | 'templates'>(
  savedWorkspace.batchLeftTab === 'templates' ? 'templates' : 'batch',
)
const leftSidebarWidth = ref(
  typeof savedWorkspace.leftSidebarWidth === 'number'
    ? Math.min(560, Math.max(240, savedWorkspace.leftSidebarWidth))
    : 288,
)
const isResizingSidebar = ref(false)

function startSidebarResize(event: MouseEvent) {
  event.preventDefault()
  isResizingSidebar.value = true
  const startX = event.clientX
  const startWidth = leftSidebarWidth.value

  const handleMouseMove = (moveEvent: MouseEvent) => {
    const nextWidth = Math.min(560, Math.max(240, startWidth + (moveEvent.clientX - startX)))
    leftSidebarWidth.value = nextWidth
  }

  const handleMouseUp = () => {
    isResizingSidebar.value = false
    window.removeEventListener('mousemove', handleMouseMove)
    window.removeEventListener('mouseup', handleMouseUp)
  }

  window.addEventListener('mousemove', handleMouseMove)
  window.addEventListener('mouseup', handleMouseUp)
}

// Single mode state
const singleCode = ref(savedWorkspace.singleCode ?? 'A-01-05')
const useSeparateLabel = ref(savedWorkspace.useSeparateLabel ?? false)
const singleDisplayText = ref(savedWorkspace.singleDisplayText ?? '')

// Batch mode state (restore last list if present, otherwise pre-populate with sample)
const initialBatch = Array.isArray(savedWorkspace.batchItems)
  ? savedWorkspace.batchItems
  : expandSequencePattern('A-01-{01..05}').items
const batchItems = ref<BatchItem[]>(initialBatch)
const selectedBatchId = ref<string | null>(
  savedWorkspace.selectedBatchId && initialBatch.some((i) => i.id === savedWorkspace.selectedBatchId)
    ? savedWorkspace.selectedBatchId
    : (initialBatch[0]?.id ?? null),
)
const batchExportFormat = ref<ExportFormat>(
  savedWorkspace.batchExportFormat === 'jpg' ? 'jpg' : 'png',
)
const isExportingZip = ref(false)
const exportProgress = ref({ completed: 0, total: 0 })
let exportAbortController: AbortController | null = null

// Batch verification state
const isBatchVerifying = ref(false)
const batchVerifyProgress = ref({ completed: 0, total: 0 })
let batchVerifyRunSeq = 0

function cancelActiveBatchVerify() {
  batchVerifyRunSeq++
  isBatchVerifying.value = false
}

// Single / active item live verification
const autoVerify = ref(savedWorkspace.autoVerify ?? true)
const isVerifying = ref(false)
const verifyResult = ref<VerifyResult | null>(null)
let verifyTimer: ReturnType<typeof setTimeout> | null = null
let verifyRunSeq = 0

// Modal & feedback toast
const saveModalOpen = ref(false)
const pendingDeleteTemplate = ref<LabelTemplate | null>(null)
const clearBatchConfirmOpen = ref(false)
const dedupeModalOpen = ref(false)
const dedupeGroups = ref<DuplicateGroup[]>([])
const dedupeTotalRemoveCount = computed(() =>
  dedupeGroups.value.reduce((sum, g) => sum + g.removeCount, 0),
)
const copiedFeedback = ref(false)
const toast = ref<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null

function showToast(message: string, type: 'success' | 'error' | 'info' = 'success') {
  toast.value = { message, type }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 3200)
}

const activeBatchItem = computed<BatchItem | undefined>(() => {
  if (!batchItems.value.length) return undefined
  return batchItems.value.find((i) => i.id === selectedBatchId.value) || batchItems.value[0]
})

const effectiveCode = computed(() => {
  if (mode.value === 'batch') {
    return activeBatchItem.value?.code || ''
  }
  return singleCode.value
})

const effectiveDisplayText = computed(() => {
  if (mode.value === 'batch') {
    const item = activeBatchItem.value
    if (!item) return ''
    return item.label || item.code
  }
  if (useSeparateLabel.value && singleDisplayText.value.trim()) {
    return singleDisplayText.value
  }
  return singleCode.value
})

const effectiveSubtitle = computed(() => {
  if (mode.value === 'batch') {
    return activeBatchItem.value?.subtitle || ''
  }
  return ''
})

const renderResult = computed(() =>
  renderLabelSvg(
    effectiveCode.value,
    effectiveDisplayText.value,
    currentConfig.value,
    effectiveSubtitle.value,
  ),
)

// Persist workspace UI state so refreshing restores the exact previous screen
watch(
  [
    mode,
    batchLeftTab,
    leftSidebarWidth,
    singleCode,
    useSeparateLabel,
    singleDisplayText,
    batchItems,
    selectedBatchId,
    batchExportFormat,
    autoVerify,
  ],
  () => {
    saveWorkspaceState({
      mode: mode.value,
      batchLeftTab: batchLeftTab.value,
      leftSidebarWidth: leftSidebarWidth.value,
      singleCode: singleCode.value,
      useSeparateLabel: useSeparateLabel.value,
      singleDisplayText: singleDisplayText.value,
      batchItems: batchItems.value,
      selectedBatchId: selectedBatchId.value,
      batchExportFormat: batchExportFormat.value,
      autoVerify: autoVerify.value,
    })
  },
  { deep: true },
)

// Switch left tab naturally when switching top-level mode
watch(mode, (newMode) => {
  if (newMode === 'batch') {
    batchLeftTab.value = 'batch'
    if (!selectedBatchId.value && batchItems.value.length > 0) {
      selectedBatchId.value = batchItems.value[0].id
    }
  }
})

// Reset batch verify badges when style changes
watch(
  currentConfig,
  () => {
    if (batchItems.value.some((i) => i.verifyStatus && i.verifyStatus !== 'idle')) {
      batchItems.value.forEach((item) => {
        item.verifyStatus = 'idle'
        item.verifyError = undefined
      })
    }
  },
  { deep: true },
)

async function runVerification() {
  const res = renderResult.value
  const code = effectiveCode.value.trim()
  if (!res.svg || res.error || !code) {
    verifyResult.value = null
    isVerifying.value = false
    return
  }

  const runId = ++verifyRunSeq
  isVerifying.value = true

  const result = await verifyLabelSvg(
    res.svg,
    res.width,
    res.height,
    code,
    currentConfig.value.codeType,
    currentConfig.value.barcodeFormat,
  )

  if (runId !== verifyRunSeq) return
  verifyResult.value = result
  isVerifying.value = false

  if (mode.value === 'batch' && activeBatchItem.value) {
    activeBatchItem.value.verifyStatus = result.status
    activeBatchItem.value.verifiedText = result.decodedText
    activeBatchItem.value.verifyError = result.status === 'pass' ? undefined : result.message
  }
}

watch(
  [renderResult, autoVerify],
  () => {
    if (verifyTimer) clearTimeout(verifyTimer)
    if (!autoVerify.value) {
      verifyResult.value = null
      isVerifying.value = false
      return
    }
    if (!renderResult.value.svg || renderResult.value.error) {
      verifyResult.value = null
      isVerifying.value = false
      return
    }
    verifyTimer = setTimeout(() => {
      void runVerification()
    }, 280)
  },
  { immediate: true },
)

onMounted(async () => {
  const status = await fetchAuthStatus()
  authMode.value = status.mode
  authConfigured.value = status.configured
  authConfigWarning.value = status.error
  isAuthenticated.value = status.authenticated
  authChecking.value = false

  if (status.mode === 'cloud' && status.authenticated) {
    const { migratedLocal } = await enableCloudSync()
    if (migratedLocal > 0) {
      showToast(`已自动将本地 ${migratedLocal} 个模板同步到云端`, 'info')
    }
  }
})

async function handleLoginSubmit(password: string) {
  loginSubmitting.value = true
  loginError.value = ''
  try {
    const res = await loginWithPassword(password)
    if (!res.ok) {
      loginError.value = res.error || '密码不正确，请重试'
      return
    }
    isAuthenticated.value = true
    const { migratedLocal } = await enableCloudSync()
    if (migratedLocal > 0) {
      showToast(`登录成功，已导入 ${migratedLocal} 个模板`)
    } else {
      showToast('登录成功')
    }
  } catch {
    loginError.value = '网络异常，请稍后重试'
  } finally {
    loginSubmitting.value = false
  }
}

async function handleLogout() {
  disableCloudSync()
  await logoutSession()
  isAuthenticated.value = false
  loginError.value = ''
}

async function handleRetrySync() {
  const ok = await retryCloudSync()
  if (ok) {
    showToast('云端模板已同步')
  } else {
    showToast(syncError.value || '云端同步失败', 'error')
  }
}

onBeforeUnmount(() => {
  if (verifyTimer) clearTimeout(verifyTimer)
  if (toastTimer) clearTimeout(toastTimer)
  exportAbortController?.abort()
})

// Template handlers
function handleSelectTemplate(id: string) {
  const tpl = selectTemplate(id)
  if (tpl) {
    showToast(`已切换模板「${tpl.name}」`, 'info')
  }
}

function handleConfirmSaveTemplate(payload: {
  name: string
  description: string
  setAsDefault: boolean
}) {
  const saved = saveAsNewTemplate(payload.name, effectiveCode.value || 'A-01-05', payload.description)
  if (!saved) {
    showToast(`自定义模板已达上限（最多 ${MAX_CUSTOM_TEMPLATES} 个）`, 'error')
    return
  }
  if (payload.setAsDefault) {
    setAsDefaultTemplate(saved.id)
  }
  saveModalOpen.value = false
  showToast(`模板「${saved.name}」已保存`)
}

function handleUpdateActiveTemplate() {
  if (updateActiveCustomTemplate(effectiveCode.value || 'A-01-05')) {
    showToast(`模板「${activeTemplate.value?.name}」已更新`)
  }
}

function handleResetTemplate() {
  resetToActiveTemplate()
  showToast('已还原为当前模板默认参数', 'info')
}

function handleDuplicateTemplate(id: string) {
  const copy = duplicateTemplate(id)
  if (copy) {
    showToast(`已复制为「${copy.name}」`)
  } else if (customTemplates.value.length >= MAX_CUSTOM_TEMPLATES) {
    showToast(`自定义模板已达上限（最多 ${MAX_CUSTOM_TEMPLATES} 个）`, 'error')
  }
}

function handleRenameTemplate(id: string, newName: string) {
  if (renameTemplate(id, newName)) {
    showToast(`已重命名为「${newName}」`)
  }
}

function handleRequestDeleteTemplate(id: string) {
  const found = allTemplates.value.find((t) => t.id === id)
  if (!found) return
  pendingDeleteTemplate.value = found
}

function handleConfirmDeleteTemplate() {
  const target = pendingDeleteTemplate.value
  pendingDeleteTemplate.value = null
  if (!target) return
  if (deleteTemplate(target.id)) {
    showToast(`已删除模板「${target.name}」`, 'info')
  }
}

function handleRestoreBuiltinTemplates() {
  restoreBuiltinTemplates()
  showToast('已恢复全部内置预设模板')
}

function handleSetDefaultTemplate(id: string) {
  setAsDefaultTemplate(id)
  showToast('已设为启动默认模板')
}

function handleExportTemplatesJson() {
  const onlyCustom = customTemplates.value.length > 0
  const json = exportTemplatesJson(onlyCustom)
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
  const stamp = new Date().toISOString().slice(0, 10)
  triggerBlobDownload(blob, `LiteQR_templates_${stamp}.json`)
  showToast(onlyCustom ? `已导出 ${customTemplates.value.length} 个自定义模板` : '已导出全部内置模板')
}

function handleImportTemplatesJson(fileText: string) {
  const res = importTemplatesJson(fileText)
  if (res.error) {
    showToast(res.error, 'error')
  } else if (res.truncatedCount && res.truncatedCount > 0) {
    showToast(
      `已导入 ${res.importedCount} 个模板（超出上限 ${MAX_CUSTOM_TEMPLATES}，已忽略 ${res.truncatedCount} 个）`,
      'info',
    )
  } else {
    showToast(`成功导入 ${res.importedCount} 个模板`)
  }
}

// Single Export handlers
async function handleExportPng() {
  const res = renderResult.value
  if (!res.svg || res.error) return
  try {
    await downloadPng(
      res.svg,
      res.width,
      res.height,
      currentConfig.value.exportScale,
      effectiveDisplayText.value || effectiveCode.value || 'liteqr',
    )
    showToast(`已下载 PNG (${currentConfig.value.exportScale}x)`)
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'PNG 导出失败', 'error')
  }
}

async function handleExportJpg() {
  const res = renderResult.value
  if (!res.svg || res.error) return
  try {
    const jpgBg = currentConfig.value.transparentBg ? '#ffffff' : currentConfig.value.bgColor
    await downloadJpg(
      res.svg,
      res.width,
      res.height,
      currentConfig.value.exportScale,
      effectiveDisplayText.value || effectiveCode.value || 'liteqr',
      jpgBg,
    )
    showToast(`已下载 JPG (${currentConfig.value.exportScale}x)`)
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'JPG 导出失败', 'error')
  }
}

async function handleCopyPng() {
  const res = renderResult.value
  if (!res.svg || res.error) return
  try {
    await copyPngToClipboard(res.svg, res.width, res.height, currentConfig.value.exportScale)
    copiedFeedback.value = true
    showToast('已复制高清 PNG 到剪贴板')
    setTimeout(() => {
      copiedFeedback.value = false
    }, 1800)
  } catch (err) {
    showToast(err instanceof Error ? err.message : '复制失败', 'error')
  }
}

// Batch handlers
function handleReplaceBatchItems(items: BatchItem[]) {
  cancelActiveBatchVerify()
  batchItems.value = items
  selectedBatchId.value = items[0]?.id ?? null
  showToast(`已生成 ${items.length} 条编码`)
}

function handleAppendBatchItems(items: BatchItem[]) {
  cancelActiveBatchVerify()
  batchItems.value = [...batchItems.value, ...items]
  if (!selectedBatchId.value && batchItems.value.length > 0) {
    selectedBatchId.value = batchItems.value[0].id
  }
  showToast(`已追加 ${items.length} 条编码`)
}

function handleRemoveBatchItem(id: string) {
  cancelActiveBatchVerify()
  const idx = batchItems.value.findIndex((i) => i.id === id)
  if (idx === -1) return
  batchItems.value.splice(idx, 1)
  if (selectedBatchId.value === id) {
    selectedBatchId.value = batchItems.value[idx]?.id ?? batchItems.value[idx - 1]?.id ?? null
  }
}

function getBatchDedupeKey(item: BatchItem): string {
  return `${item.code}\0${item.label}\0${item.subtitle || ''}`
}

function handleDedupeBatchItems() {
  const groupMap = new Map<string, DuplicateGroup>()

  batchItems.value.forEach((item, index) => {
    const key = getBatchDedupeKey(item)
    const existing = groupMap.get(key)
    if (existing) {
      existing.rows.push(index + 1)
      existing.removeCount++
    } else {
      groupMap.set(key, {
        key,
        code: item.code,
        label: item.label,
        subtitle: item.subtitle,
        rows: [index + 1],
        removeCount: 0,
      })
    }
  })

  const duplicates = Array.from(groupMap.values()).filter((g) => g.removeCount > 0)
  if (duplicates.length === 0) {
    showToast('列表中没有重复编码', 'info')
    return
  }

  dedupeGroups.value = duplicates
  dedupeModalOpen.value = true
}

function handleConfirmDedupe() {
  cancelActiveBatchVerify()
  const seen = new Set<string>()
  const before = batchItems.value.length
  batchItems.value = batchItems.value.filter((item) => {
    const key = getBatchDedupeKey(item)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  if (
    selectedBatchId.value &&
    !batchItems.value.some((item) => item.id === selectedBatchId.value)
  ) {
    selectedBatchId.value = batchItems.value[0]?.id ?? null
  }
  const removed = before - batchItems.value.length
  dedupeModalOpen.value = false
  dedupeGroups.value = []
  showToast(`已去除 ${removed} 条重复编码`)
}

function handleRequestClearBatchItems() {
  if (batchItems.value.length === 0) return
  clearBatchConfirmOpen.value = true
}

function handleConfirmClearBatchItems() {
  cancelActiveBatchVerify()
  clearBatchConfirmOpen.value = false
  batchItems.value = []
  selectedBatchId.value = null
  showToast('已清空批量列表', 'info')
}

async function handleBatchVerify() {
  if (isBatchVerifying.value || batchItems.value.length === 0) return
  const runId = ++batchVerifyRunSeq
  isBatchVerifying.value = true
  const snapshot = [...batchItems.value]
  const total = snapshot.length
  batchVerifyProgress.value = { completed: 0, total }

  let passCount = 0
  let failCount = 0

  for (let i = 0; i < snapshot.length; i++) {
    if (runId !== batchVerifyRunSeq) return

    const item = snapshot[i]
    item.verifyStatus = 'checking'

    const rendered = renderLabelSvg(
      item.code,
      item.label || item.code,
      currentConfig.value,
      item.subtitle || '',
    )
    if (rendered.error || !rendered.svg) {
      if (runId !== batchVerifyRunSeq) return
      item.verifyStatus = 'fail'
      item.verifyError = rendered.error || '渲染失败'
      failCount++
    } else {
      const result = await verifyLabelSvg(
        rendered.svg,
        rendered.width,
        rendered.height,
        item.code,
        currentConfig.value.codeType,
        currentConfig.value.barcodeFormat,
      )
      if (runId !== batchVerifyRunSeq) return
      item.verifyStatus = result.status
      item.verifiedText = result.decodedText
      item.verifyError = result.status === 'pass' ? undefined : result.message
      if (result.status === 'pass') passCount++
      else failCount++
    }

    batchVerifyProgress.value = { completed: i + 1, total }
    if (i % 4 === 3) {
      await new Promise((r) => setTimeout(r, 0))
    }
  }

  if (runId !== batchVerifyRunSeq) return
  isBatchVerifying.value = false
  if (failCount === 0) {
    showToast(`批量校验完成：全部 ${passCount} 条可准确识别`)
  } else {
    showToast(`批量校验完成：通过 ${passCount} 条，异常 ${failCount} 条`, 'error')
  }
}

async function handleStartBatchExport() {
  if (isExportingZip.value || batchItems.value.length === 0) return
  isExportingZip.value = true
  exportProgress.value = { completed: 0, total: batchItems.value.length }
  exportAbortController = new AbortController()

  try {
    const summary = await exportBatchZip({
      items: batchItems.value,
      config: currentConfig.value,
      format: batchExportFormat.value,
      scale: currentConfig.value.exportScale,
      signal: exportAbortController.signal,
      onProgress: (completed, total) => {
        exportProgress.value = { completed, total }
      },
    })

    if (summary.failedItems.length > 0) {
      showToast(
        `已导出 ${summary.exportedCount} 张，跳过 ${summary.failedItems.length} 条无效编码`,
        'info',
      )
    } else {
      showToast(`批量导出完成：共 ${summary.exportedCount} 张已打包为 ZIP`)
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : '批量导出失败', 'error')
  } finally {
    isExportingZip.value = false
    exportAbortController = null
  }
}

function handleCancelBatchExport() {
  exportAbortController?.abort()
}
</script>

<template>
  <!-- Initial auth check splash -->
  <div
    v-if="authChecking"
    class="flex h-screen flex-col items-center justify-center gap-3 bg-slate-100 text-slate-500"
  >
    <Loader2 class="h-6 w-6 animate-spin text-slate-700" />
    <p class="text-xs font-medium">正在连接 LiteQR...</p>
  </div>

  <!-- Mode A: Full-site Login Screen -->
  <LoginView
    v-else-if="authMode === 'cloud' && !isAuthenticated"
    :configured="authConfigured"
    :config-warning="authConfigWarning"
    :submitting="loginSubmitting"
    :error-message="loginError"
    @submit="handleLoginSubmit"
  />

  <!-- Main Authenticated Workspace -->
  <div v-else class="flex h-screen flex-col overflow-hidden bg-slate-50">
    <!-- Top Toolbar -->
    <TopBar
      v-model:mode="mode"
      :batch-count="batchItems.length"
      :active-template="activeTemplate"
      :has-unsaved-changes="hasUnsavedChanges"
      :is-exporting-zip="isExportingZip"
      :cloud-mode="authMode === 'cloud'"
      :sync-status="syncStatus"
      :sync-error="syncError"
      @save-new-template="saveModalOpen = true"
      @update-template="handleUpdateActiveTemplate"
      @reset-template="handleResetTemplate"
      @export-batch-zip="handleStartBatchExport"
      @retry-sync="handleRetrySync"
      @logout="handleLogout"
    />

    <!-- Main 3-column Workspace -->
    <div class="flex min-h-0 flex-1 overflow-hidden">
      <!-- Left Panel: Templates (single mode) OR Batch / Templates switcher (batch mode) -->
      <aside
        class="relative flex h-full shrink-0 flex-col border-r border-slate-200 bg-white"
        :style="{ width: `${leftSidebarWidth}px` }"
      >
        <!-- Drag handle to resize sidebar width -->
        <div
          title="左右拖动调整面板宽度"
          class="absolute top-0 -right-1 z-20 h-full w-2 cursor-col-resize transition hover:bg-indigo-400/40"
          :class="{ 'bg-indigo-500/50': isResizingSidebar }"
          @mousedown="startSidebarResize"
        />
        <div
          v-if="mode === 'batch'"
          class="grid grid-cols-2 border-b border-slate-200 bg-slate-50/70 p-1.5"
        >
          <button
            type="button"
            class="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition"
            :class="
              batchLeftTab === 'batch'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            "
            @click="batchLeftTab = 'batch'"
          >
            <Layers class="h-3.5 w-3.5" />
            <span>批量列表</span>
          </button>
          <button
            type="button"
            class="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition"
            :class="
              batchLeftTab === 'templates'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            "
            @click="batchLeftTab = 'templates'"
          >
            <Bookmark class="h-3.5 w-3.5" />
            <span>模板库</span>
          </button>
        </div>

        <div
          v-else
          class="flex items-center gap-1.5 border-b border-slate-100 px-3.5 py-2.5 text-xs font-semibold text-slate-700"
        >
          <Bookmark class="h-3.5 w-3.5 text-indigo-600" />
          <span>模板库</span>
        </div>

        <div class="min-h-0 flex-1">
          <BatchPanel
            v-if="mode === 'batch' && batchLeftTab === 'batch'"
            v-model:export-format="batchExportFormat"
            :items="batchItems"
            :selected-id="selectedBatchId"
            :is-exporting="isExportingZip"
            :export-progress="exportProgress"
            :is-batch-verifying="isBatchVerifying"
            :batch-verify-progress="batchVerifyProgress"
            @replace-items="handleReplaceBatchItems"
            @append-items="handleAppendBatchItems"
            @select-item="selectedBatchId = $event"
            @remove-item="handleRemoveBatchItem"
            @clear-items="handleRequestClearBatchItems"
            @dedupe-items="handleDedupeBatchItems"
            @start-export="handleStartBatchExport"
            @cancel-export="handleCancelBatchExport"
            @start-batch-verify="handleBatchVerify"
          />

          <TemplateSidebar
            v-else
            :builtin-templates="builtinTemplates"
            :hidden-builtin-count="hiddenBuiltinCount"
            :custom-templates="customTemplates"
            :active-template-id="activeTemplateId"
            :default-template-id="defaultTemplateId"
            @select="handleSelectTemplate"
            @save-new="saveModalOpen = true"
            @duplicate="handleDuplicateTemplate"
            @rename="handleRenameTemplate"
            @delete="handleRequestDeleteTemplate"
            @restore-builtins="handleRestoreBuiltinTemplates"
            @set-default="handleSetDefaultTemplate"
            @export-json="handleExportTemplatesJson"
            @import-json="handleImportTemplatesJson"
          />
        </div>
      </aside>

      <!-- Center Live Preview Stage -->
      <PreviewCanvas
        v-model:auto-verify="autoVerify"
        :mode="mode"
        :render-result="renderResult"
        :config="currentConfig"
        :current-code="effectiveCode"
        :current-display-text="effectiveDisplayText"
        :is-verifying="isVerifying"
        :verify-result="verifyResult"
        :batch-items="batchItems"
        :selected-batch-id="selectedBatchId"
        :copied-feedback="copiedFeedback"
        @manual-verify="runVerification"
        @copy-png="handleCopyPng"
        @download-png="handleExportPng"
        @download-jpg="handleExportJpg"
        @select-batch-item="selectedBatchId = $event"
      />

      <!-- Right Properties Inspector -->
      <PropertiesPanel
        v-model:single-code="singleCode"
        v-model:use-separate-label="useSeparateLabel"
        v-model:single-display-text="singleDisplayText"
        :mode="mode"
        :config="currentConfig"
      />
    </div>

    <!-- Save Template Modal -->
    <SaveTemplateModal
      :open="saveModalOpen"
      :suggested-name="activeTemplate ? `${activeTemplate.name} - 自定义` : ''"
      @close="saveModalOpen = false"
      @confirm="handleConfirmSaveTemplate"
    />

    <!-- Delete Template Confirm Modal -->
    <ConfirmDialog
      :open="Boolean(pendingDeleteTemplate)"
      :title="pendingDeleteTemplate?.builtin ? '确认删除预设模板' : '确认删除模板'"
      :message="
        pendingDeleteTemplate?.builtin
          ? `确定要删除内置预设「${pendingDeleteTemplate.name}」吗？后续可随时点击「恢复已删」找回。`
          : `确定要删除自定义模板「${pendingDeleteTemplate?.name || ''}」吗？删除后将无法恢复。`
      "
      confirm-text="确认删除"
      @close="pendingDeleteTemplate = null"
      @confirm="handleConfirmDeleteTemplate"
    />

    <!-- Clear Batch Confirm Modal -->
    <ConfirmDialog
      :open="clearBatchConfirmOpen"
      title="确认清空批量列表"
      :message="`确定要清空当前全部 ${batchItems.length} 条待生成编码吗？清空后需要重新生成或导入。`"
      confirm-text="确认清空"
      @close="clearBatchConfirmOpen = false"
      @confirm="handleConfirmClearBatchItems"
    />

    <!-- Dedupe Confirm Modal -->
    <DedupeConfirmModal
      :open="dedupeModalOpen"
      :groups="dedupeGroups"
      :total-remove-count="dedupeTotalRemoveCount"
      @close="dedupeModalOpen = false"
      @confirm="handleConfirmDedupe"
    />

    <!-- Toast Notification (Top-Center) -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="-translate-y-2 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="-translate-y-1 opacity-0"
    >
      <div
        v-if="toast"
        class="pointer-events-none fixed top-16 left-1/2 z-50 -translate-x-1/2 rounded-xl border px-4 py-2 text-xs font-medium shadow-lg"
        :class="{
          'border-emerald-200 bg-emerald-50 text-emerald-900': toast.type === 'success',
          'border-rose-200 bg-rose-50 text-rose-900': toast.type === 'error',
          'border-slate-200 bg-slate-900 text-white': toast.type === 'info',
        }"
      >
        {{ toast.message }}
      </div>
    </Transition>
  </div>
</template>
