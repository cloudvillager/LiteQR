<script setup lang="ts">
import { AlertTriangle, Trash2, X } from 'lucide-vue-next'

defineProps<{
  open: boolean
  title: string
  message: string
  confirmText?: string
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
      <div class="w-full max-w-sm rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div class="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div class="flex items-center gap-2.5">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <AlertTriangle class="h-4 w-4" />
            </div>
            <h3 class="text-sm font-semibold text-slate-900">{{ title }}</h3>
          </div>
          <button
            type="button"
            class="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            @click="emit('close')"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="px-5 py-4 text-xs leading-relaxed text-slate-600">
          {{ message }}
        </div>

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
            <span>{{ confirmText || '确认删除' }}</span>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
