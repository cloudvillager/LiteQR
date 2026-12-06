<script setup lang="ts">
import {
  CloudAlert,
  Download,
  FolderArchive,
  Layers,
  LogOut,
  QrCode,
  RotateCcw,
  Save,
  SaveAll,
} from 'lucide-vue-next'
import type { SyncStatus } from '@/composables/useTemplates'
import type { LabelTemplate } from '@/types/template'

defineProps<{
  mode: 'single' | 'batch'
  batchCount: number
  activeTemplate?: LabelTemplate
  hasUnsavedChanges: boolean
  canExport: boolean
  isExportingZip: boolean
  cloudMode: boolean
  syncStatus: SyncStatus
  syncError: string | null
}>()

const emit = defineEmits<{
  (e: 'update:mode', mode: 'single' | 'batch'): void
  (e: 'save-new-template'): void
  (e: 'update-template'): void
  (e: 'reset-template'): void
  (e: 'export-png'): void
  (e: 'export-jpg'): void
  (e: 'export-batch-zip'): void
  (e: 'retry-sync'): void
  (e: 'logout'): void
}>()
</script>

<template>
  <header class="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4">
    <!-- Left: Brand + Mode Switcher -->
    <div class="flex items-center gap-4">
      <div class="flex items-center gap-2.5">
        <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white shadow-sm">
          <QrCode class="h-4.5 w-4.5" />
        </div>
        <div class="leading-tight">
          <div class="flex items-center gap-1.5">
            <span class="text-sm font-bold tracking-tight text-slate-900">LiteQR</span>
          </div>
          <p class="hidden text-[11px] text-slate-400 sm:block">二维码 / 条形码标签生成器</p>
        </div>
      </div>

      <div class="h-5 w-px bg-slate-200" />

      <div class="flex items-center rounded-lg bg-slate-100 p-0.5">
        <button
          type="button"
          class="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition"
          :class="
            mode === 'single'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          "
          @click="emit('update:mode', 'single')"
        >
          <QrCode class="h-3.5 w-3.5" />
          <span>单张生成</span>
        </button>
        <button
          type="button"
          class="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition"
          :class="
            mode === 'batch'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          "
          @click="emit('update:mode', 'batch')"
        >
          <Layers class="h-3.5 w-3.5" />
          <span>批量生成</span>
          <span
            v-if="batchCount > 0"
            class="rounded-full bg-indigo-100 px-1.5 py-0.2 text-[10px] font-semibold text-indigo-700"
          >
            {{ batchCount }}
          </span>
        </button>
      </div>
    </div>

    <!-- Center/Right: Template status + Export actions -->
    <div class="flex items-center gap-2">
      <!-- Template indicator -->
      <div
        v-if="activeTemplate"
        class="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1 text-xs text-slate-600 lg:flex"
      >
        <span class="max-w-[160px] truncate font-medium text-slate-800">
          {{ activeTemplate.name }}
        </span>
        <span
          v-if="hasUnsavedChanges"
          class="h-1.5 w-1.5 rounded-full bg-amber-500"
          title="当前参数有未保存修改"
        />
      </div>

      <!-- Reset changes -->
      <button
        v-if="hasUnsavedChanges"
        type="button"
        title="恢复为当前模板默认参数"
        class="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
        @click="emit('reset-template')"
      >
        <RotateCcw class="h-3.5 w-3.5" />
        <span class="hidden md:inline">还原</span>
      </button>

      <!-- Save overwrite (only for custom templates with changes) -->
      <button
        v-if="activeTemplate && !activeTemplate.builtin && hasUnsavedChanges"
        type="button"
        class="flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100"
        @click="emit('update-template')"
      >
        <Save class="h-3.5 w-3.5" />
        <span>更新模板</span>
      </button>

      <!-- Save as new template -->
      <button
        type="button"
        class="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
        @click="emit('save-new-template')"
      >
        <SaveAll class="h-3.5 w-3.5" />
        <span class="hidden sm:inline">存为模板</span>
      </button>

      <div class="h-5 w-px bg-slate-200" />

      <!-- Primary Export Actions -->
      <template v-if="mode === 'single'">
        <button
          type="button"
          :disabled="!canExport"
          class="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          @click="emit('export-jpg')"
        >
          <Download class="h-3.5 w-3.5" />
          <span>下载 JPG</span>
        </button>
        <button
          type="button"
          :disabled="!canExport"
          class="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          @click="emit('export-png')"
        >
          <Download class="h-3.5 w-3.5" />
          <span>下载 PNG</span>
        </button>
      </template>

      <template v-else>
        <button
          type="button"
          :disabled="batchCount === 0 || isExportingZip"
          class="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          @click="emit('export-batch-zip')"
        >
          <FolderArchive class="h-3.5 w-3.5" />
          <span>{{ isExportingZip ? '打包中...' : '导出 ZIP' }}</span>
        </button>
      </template>

      <!-- Logout & Error Retry -->
      <template v-if="cloudMode">
        <div class="h-5 w-px bg-slate-200" />

        <button
          v-if="syncStatus === 'error'"
          type="button"
          :title="syncError || '模板保存失败，点击重试'"
          class="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11px] font-medium text-rose-700 transition hover:bg-rose-100"
          @click="emit('retry-sync')"
        >
          <CloudAlert class="h-3.5 w-3.5" />
          <span class="hidden xl:inline">重试保存</span>
        </button>

        <button
          type="button"
          title="退出登录"
          class="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          @click="emit('logout')"
        >
          <LogOut class="h-3.5 w-3.5" />
          <span class="hidden md:inline">退出</span>
        </button>
      </template>
    </div>
  </header>
</template>
