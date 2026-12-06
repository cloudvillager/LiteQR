<script setup lang="ts">
import { ref, watch } from 'vue'
import { X, Save } from 'lucide-vue-next'

const props = defineProps<{
  open: boolean
  suggestedName?: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'confirm', payload: { name: string; description: string; setAsDefault: boolean }): void
}>()

const name = ref('')
const description = ref('')
const setAsDefault = ref(false)

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      name.value = props.suggestedName || ''
      description.value = ''
      setAsDefault.value = false
    }
  },
)

function handleSubmit() {
  const trimmed = name.value.trim()
  if (!trimmed) return
  emit('confirm', {
    name: trimmed,
    description: description.value.trim(),
    setAsDefault: setAsDefault.value,
  })
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      @click.self="emit('close')"
    >
      <div class="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div class="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div class="flex items-center gap-2">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Save class="h-4 w-4" />
            </div>
            <h3 class="text-base font-semibold text-slate-900">保存为新模板</h3>
          </div>
          <button
            type="button"
            class="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            @click="emit('close')"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <form class="space-y-4 p-5" @submit.prevent="handleSubmit">
          <div>
            <label class="mb-1.5 block text-xs font-medium text-slate-700">
              模板名称 <span class="text-rose-500">*</span>
            </label>
            <input
              v-model="name"
              type="text"
              required
              maxlength="40"
              placeholder="例如：仓库货架标签 A区"
              class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
              autofocus
            />
          </div>

          <div>
            <label class="mb-1.5 block text-xs font-medium text-slate-700">备注说明（可选）</label>
            <input
              v-model="description"
              type="text"
              maxlength="80"
              placeholder="例如：右侧编码、圆角黑框、适用于60×30贴纸"
              class="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
            />
          </div>

          <label class="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
            <input
              v-model="setAsDefault"
              type="checkbox"
              class="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>同时设为打开页面时的默认模板</span>
          </label>

          <div class="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              class="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
              @click="emit('close')"
            >
              取消
            </button>
            <button
              type="submit"
              :disabled="!name.trim()"
              class="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              确认保存
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>
