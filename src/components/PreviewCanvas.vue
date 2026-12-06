<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Grid,
  Loader2,
  Maximize2,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-vue-next'
import { renderLabelSvg } from '@/core/svgRenderer'
import { loadWorkspaceState, saveWorkspaceState } from '@/core/workspaceStorage'
import type { BatchItem, LabelStyleConfig, RenderResult, VerifyResult } from '@/types/template'

const props = defineProps<{
  mode: 'single' | 'batch'
  renderResult: RenderResult
  config: LabelStyleConfig
  currentCode: string
  currentDisplayText: string
  autoVerify: boolean
  isVerifying: boolean
  verifyResult: VerifyResult | null
  batchItems: BatchItem[]
  selectedBatchId: string | null
  copiedFeedback: boolean
}>()

const emit = defineEmits<{
  (e: 'update:autoVerify', val: boolean): void
  (e: 'manual-verify'): void
  (e: 'copy-png'): void
  (e: 'download-png'): void
  (e: 'download-jpg'): void
  (e: 'select-batch-item', id: string): void
}>()

const savedPreviewUi = loadWorkspaceState()
const zoom = ref(
  typeof savedPreviewUi.previewZoom === 'number' && savedPreviewUi.previewZoom >= 0.4 && savedPreviewUi.previewZoom <= 2.5
    ? savedPreviewUi.previewZoom
    : 1,
)
const showCheckerboard = ref(savedPreviewUi.showCheckerboard ?? true)
const batchViewMode = ref<'detail' | 'grid'>(savedPreviewUi.batchViewMode || 'detail')

watch([zoom, showCheckerboard, batchViewMode], ([z, checker, viewMode]) => {
  saveWorkspaceState({
    previewZoom: z,
    showCheckerboard: checker,
    batchViewMode: viewMode,
  })
})

const scaledExportWidth = computed(() => Math.round(props.renderResult.width * props.config.exportScale))
const scaledExportHeight = computed(() => Math.round(props.renderResult.height * props.config.exportScale))

const GRID_PAGE_SIZE = 60
const gridPage = ref(1)
const gridContainerRef = ref<HTMLElement | null>(null)

const totalGridPages = computed(() =>
  Math.max(1, Math.ceil(props.batchItems.length / GRID_PAGE_SIZE)),
)

watch(
  () => props.batchItems.length,
  () => {
    if (gridPage.value > totalGridPages.value) {
      gridPage.value = totalGridPages.value
    }
  },
)

const gridRangeStart = computed(() =>
  props.batchItems.length === 0 ? 0 : (gridPage.value - 1) * GRID_PAGE_SIZE + 1,
)
const gridRangeEnd = computed(() =>
  Math.min(props.batchItems.length, gridPage.value * GRID_PAGE_SIZE),
)

const visibleGridItems = computed(() => {
  const start = (gridPage.value - 1) * GRID_PAGE_SIZE
  return props.batchItems.slice(start, start + GRID_PAGE_SIZE)
})

function setGridPage(nextPage: number) {
  const clamped = Math.min(totalGridPages.value, Math.max(1, nextPage))
  gridPage.value = clamped
  gridContainerRef.value?.scrollTo({ top: 0, behavior: 'smooth' })
}

function zoomIn() {
  zoom.value = Math.min(2.5, Number((zoom.value + 0.15).toFixed(2)))
}

function zoomOut() {
  zoom.value = Math.max(0.4, Number((zoom.value - 0.15).toFixed(2)))
}

function resetZoom() {
  zoom.value = 1
}

function renderGridThumbnail(item: BatchItem): string {
  const res = renderLabelSvg(item.code, item.label || item.code, props.config, item.subtitle || '')
  if (!res.svg) return ''
  return res.svg.replace(
    /<svg([^>]*)>/,
    '<svg$1 style="max-width:100%;max-height:100%;width:auto;height:auto;display:block;">',
  )
}
</script>

<template>
  <main class="flex min-w-0 flex-1 flex-col bg-slate-100/80">
    <!-- Top Canvas Toolbar -->
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white/90 px-4 py-2 backdrop-blur-xs">
      <!-- Left: Zoom & Backdrop -->
      <div class="flex items-center gap-2">
        <div
          v-if="mode === 'batch'"
          class="flex items-center rounded-lg bg-slate-100 p-0.5 text-xs"
        >
          <button
            type="button"
            class="flex items-center gap-1 rounded-md px-2 py-1 font-medium transition"
            :class="batchViewMode === 'detail' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'"
            @click="batchViewMode = 'detail'"
          >
            <Maximize2 class="h-3 w-3" />
            <span>单条预览</span>
          </button>
          <button
            type="button"
            class="flex items-center gap-1 rounded-md px-2 py-1 font-medium transition"
            :class="batchViewMode === 'grid' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'"
            @click="batchViewMode = 'grid'"
          >
            <Grid class="h-3 w-3" />
            <span>网格总览</span>
          </button>
        </div>

        <template v-if="mode === 'single' || batchViewMode === 'detail'">
          <div class="flex items-center rounded-lg border border-slate-200 bg-white">
            <button
              type="button"
              title="缩小"
              class="p-1.5 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
              @click="zoomOut"
            >
              <ZoomOut class="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="重置 100%"
              class="min-w-[48px] border-x border-slate-200 px-1.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              @click="resetZoom"
            >
              {{ Math.round(zoom * 100) }}%
            </button>
            <button
              type="button"
              title="放大"
              class="p-1.5 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
              @click="zoomIn"
            >
              <ZoomIn class="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            class="rounded-lg border px-2 py-1 text-[11px] font-medium transition"
            :class="
              showCheckerboard
                ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            "
            @click="showCheckerboard = !showCheckerboard"
          >
            透明网格
          </button>
        </template>

        <div
          v-if="renderResult.width > 0"
          class="hidden items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 text-[11px] text-slate-600 xl:flex"
        >
          <span>画布 {{ renderResult.width }} × {{ renderResult.height }}</span>
          <span class="text-slate-300">|</span>
          <span>导出 ({{ config.exportScale }}x): {{ scaledExportWidth }} × {{ scaledExportHeight }} px</span>
        </div>
      </div>

      <!-- Right: Scan Verification Controls -->
      <div class="flex items-center gap-2">
        <label class="flex cursor-pointer items-center gap-1.5 text-xs text-slate-600 select-none">
          <input
            :checked="autoVerify"
            type="checkbox"
            class="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            @change="emit('update:autoVerify', ($event.target as HTMLInputElement).checked)"
          />
          <ShieldCheck class="h-3.5 w-3.5 text-slate-500" />
          <span>自动扫码校验</span>
        </label>

        <button
          type="button"
          title="立即重新扫码校验"
          :disabled="!renderResult.svg || isVerifying"
          class="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
          @click="emit('manual-verify')"
        >
          <RefreshCw class="h-3 w-3" :class="{ 'animate-spin': isVerifying }" />
          <span>校验</span>
        </button>
      </div>
    </div>

    <!-- Batch Grid Overview Mode -->
    <div
      v-if="mode === 'batch' && batchViewMode === 'grid'"
      ref="gridContainerRef"
      class="flex-1 overflow-y-auto p-5"
    >
      <div
        v-if="batchItems.length === 0"
        class="flex h-full flex-col items-center justify-center text-center text-slate-400"
      >
        <ScanLine class="mb-3 h-10 w-10 text-slate-300" />
        <p class="text-sm font-medium text-slate-500">批量列表为空</p>
        <p class="mt-1 text-xs">请在左侧使用「规则生成」「文本粘贴」或「导入文件」添加编码</p>
      </div>

      <template v-else>
        <!-- Top Pagination Strip (when multiple pages) -->
        <div
          v-if="totalGridPages > 1"
          class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-600 shadow-xs"
        >
          <span>
            当前展示第 <span class="font-semibold text-slate-900">{{ gridRangeStart }}–{{ gridRangeEnd }}</span> 条（共
            <span class="font-semibold text-slate-900">{{ batchItems.length }}</span> 条，导出 ZIP 将包含全部）
          </span>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              :disabled="gridPage <= 1"
              class="flex items-center gap-0.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              @click="setGridPage(gridPage - 1)"
            >
              <ChevronLeft class="h-3.5 w-3.5" />
              <span>上一页</span>
            </button>
            <span class="min-w-[60px] text-center font-mono text-xs text-slate-700">
              {{ gridPage }} / {{ totalGridPages }}
            </span>
            <button
              type="button"
              :disabled="gridPage >= totalGridPages"
              class="flex items-center gap-0.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              @click="setGridPage(gridPage + 1)"
            >
              <span>下一页</span>
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div
            v-for="item in visibleGridItems"
            :key="item.id"
            class="group cursor-pointer rounded-xl border bg-white p-3 shadow-xs transition hover:shadow-md"
            :class="
              item.id === selectedBatchId
                ? 'border-indigo-500 ring-2 ring-indigo-500/15'
                : 'border-slate-200 hover:border-slate-300'
            "
            @click="emit('select-batch-item', item.id); batchViewMode = 'detail'"
          >
            <div
              class="flex h-28 items-center justify-center overflow-hidden rounded-lg border border-slate-100 p-2"
              :class="showCheckerboard ? 'bg-checkerboard' : 'bg-white'"
              v-html="renderGridThumbnail(item)"
            />
            <div class="mt-2.5 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="truncate text-xs font-semibold text-slate-800">{{ item.label || item.code }}</p>
                <p v-if="item.label && item.label !== item.code" class="truncate text-[10px] text-slate-400">
                  扫码值: {{ item.code }}
                </p>
              </div>
              <span
                v-if="item.verifyStatus === 'pass'"
                class="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700"
              >
                可识别
              </span>
              <span
                v-else-if="item.verifyStatus === 'fail' || item.verifyStatus === 'mismatch'"
                class="shrink-0 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700"
              >
                校验异常
              </span>
            </div>
          </div>
        </div>

        <!-- Bottom Pagination Strip (when multiple pages) -->
        <div
          v-if="totalGridPages > 1"
          class="mt-5 flex items-center justify-center gap-2"
        >
          <button
            type="button"
            :disabled="gridPage <= 1"
            class="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            @click="setGridPage(gridPage - 1)"
          >
            <ChevronLeft class="h-3.5 w-3.5" />
            <span>上一页</span>
          </button>
          <span class="px-2 font-mono text-xs text-slate-600">
            第 {{ gridPage }} / {{ totalGridPages }} 页
          </span>
          <button
            type="button"
            :disabled="gridPage >= totalGridPages"
            class="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            @click="setGridPage(gridPage + 1)"
          >
            <span>下一页</span>
            <ChevronRight class="h-3.5 w-3.5" />
          </button>
        </div>
      </template>
    </div>

    <!-- Single / Detail Preview Stage -->
    <div v-else class="relative flex flex-1 flex-col items-center justify-center overflow-auto p-8">
      <!-- Scan Verification Banner -->
      <div class="mb-5 flex min-h-[32px] items-center justify-center">
        <div
          v-if="isVerifying"
          class="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-600 shadow-xs"
        >
          <Loader2 class="h-3.5 w-3.5 animate-spin text-indigo-600" />
          <span>正在本地反向解码校验...</span>
        </div>

        <div
          v-else-if="verifyResult && verifyResult.status === 'pass'"
          class="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 shadow-xs"
        >
          <CheckCircle2 class="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          <span class="max-w-[420px] truncate">{{ verifyResult.message }}</span>
          <span class="text-[10px] text-emerald-600/80">{{ verifyResult.durationMs }}ms</span>
        </div>

        <div
          v-else-if="verifyResult && verifyResult.status === 'mismatch'"
          class="flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 shadow-xs"
        >
          <AlertTriangle class="h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>{{ verifyResult.message }}</span>
        </div>

        <div
          v-else-if="verifyResult && verifyResult.status === 'fail'"
          class="flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-800 shadow-xs"
        >
          <XCircle class="h-3.5 w-3.5 shrink-0 text-rose-600" />
          <span>{{ verifyResult.message }}</span>
        </div>
      </div>

      <!-- Preview Box -->
      <div
        v-if="renderResult.error"
        class="flex max-w-md flex-col items-center rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm"
      >
        <div class="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-500">
          <AlertTriangle class="h-5 w-5" />
        </div>
        <p class="text-sm font-semibold text-slate-800">无法生成预览</p>
        <p class="mt-1.5 text-xs leading-relaxed text-slate-500">{{ renderResult.error }}</p>
      </div>

      <div
        v-else
        class="flex items-center justify-center rounded-2xl border border-slate-200/90 p-5 shadow-lg shadow-slate-200/60 transition"
        :class="showCheckerboard ? 'bg-checkerboard' : 'bg-white'"
      >
        <div
          class="origin-center transition-transform duration-150"
          :style="{ transform: `scale(${zoom})` }"
          v-html="renderResult.svg"
        />
      </div>

      <!-- Current content summary + Quick export strip -->
      <div
        v-if="!renderResult.error"
        class="mt-6 flex flex-wrap items-center justify-center gap-2"
      >
        <button
          type="button"
          class="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
          @click="emit('copy-png')"
        >
          <Check v-if="copiedFeedback" class="h-3.5 w-3.5 text-emerald-600" />
          <Copy v-else class="h-3.5 w-3.5" />
          <span>{{ copiedFeedback ? '已复制图片' : '复制 PNG' }}</span>
        </button>

        <button
          type="button"
          class="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-slate-800"
          @click="emit('download-png')"
        >
          <Download class="h-3.5 w-3.5" />
          <span>下载 PNG ({{ config.exportScale }}x)</span>
        </button>

        <button
          type="button"
          class="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50"
          @click="emit('download-jpg')"
        >
          <Download class="h-3.5 w-3.5" />
          <span>下载 JPG ({{ config.exportScale }}x)</span>
        </button>
      </div>

      <p
        v-if="currentCode && currentDisplayText && currentCode !== currentDisplayText"
        class="mt-3 text-[11px] text-slate-400"
      >
        扫码值：<span class="font-mono text-slate-600">{{ currentCode }}</span>
        <span class="mx-1.5">·</span>
        显示文字：<span class="font-mono text-slate-600">{{ currentDisplayText }}</span>
      </p>
    </div>
  </main>
</template>
