<script setup lang="ts">
import { AlertCircle, Trash2, X } from 'lucide-vue-next'

export interface DuplicateGroup {
  key: string
  code: string
  label: string
  subtitle?: string
  rows: number[] // 1-based row indices
  removeCount: number
}

defineProps<{
  open: boolean
  groups: DuplicateGroup[]
  totalRemoveCount: number
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'confirm'): void
}>()
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      @click.self="emit('close')"
    >
      <div class="flex max-h-[80vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <!-- Header -->
        <div class="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div class="flex items-center gap-2.5">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <AlertCircle class="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 class="text-sm font-semibold text-slate-900">确认去除重复编码</h3>
              <p class="text-[11px] text-slate-500">
                共发现 <span class="font-semibold text-slate-800">{{ groups.length }}</span> 组重复，确认后将移除
                <span class="font-semibold text-rose-600">{{ totalRemoveCount }}</span> 条重复项（每组保留第 1 条）
              </p>
            </div>
          </div>
          <button
            type="button"
            class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            @click="emit('close')"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- Duplicate Groups List -->
        <div class="flex-1 space-y-2 overflow-y-auto p-4">
          <div
            v-for="group in groups"
            :key="group.key"
            class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <span class="truncate font-mono text-xs font-semibold text-slate-900">
                  {{ group.code }}
                </span>
                <span
                  v-if="group.label && group.label !== group.code"
                  class="truncate rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] text-slate-600"
                >
                  显示: {{ group.label }}
                </span>
                <span
                  v-if="group.subtitle"
                  class="truncate rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] text-indigo-700"
                >
                  副标题: {{ group.subtitle }}
                </span>
              </div>
              <p class="mt-1 text-[11px] text-slate-500">
                出现位置：第
                <span class="font-mono font-medium text-emerald-700">{{ group.rows[0] }}</span>
                行（保留）、第
                <span class="font-mono font-medium text-rose-600">
                  {{ group.rows.slice(1).join('、') }}
                </span>
                行（将移除）
              </p>
            </div>

            <span class="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
              重复 {{ group.rows.length }} 次
            </span>
          </div>
        </div>

        <!-- Footer -->
        <div class="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3.5">
          <button
            type="button"
            class="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
            @click="emit('close')"
          >
            取消
          </button>
          <button
            type="button"
            class="flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-rose-700"
            @click="emit('confirm')"
          >
            <Trash2 class="h-3.5 w-3.5" />
            <span>确认去重（移除 {{ totalRemoveCount }} 条）</span>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
