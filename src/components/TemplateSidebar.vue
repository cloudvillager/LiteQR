<script setup lang="ts">
import { ref } from 'vue'
import {
  Copy,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  Upload,
  Check,
  X,
} from 'lucide-vue-next'
import { renderLabelSvg } from '@/core/svgRenderer'
import type { LabelTemplate } from '@/types/template'

defineProps<{
  builtinTemplates: LabelTemplate[]
  hiddenBuiltinCount: number
  customTemplates: LabelTemplate[]
  activeTemplateId: string
  defaultTemplateId: string
}>()

const emit = defineEmits<{
  (e: 'select', id: string): void
  (e: 'save-new'): void
  (e: 'duplicate', id: string): void
  (e: 'rename', id: string, name: string): void
  (e: 'delete', id: string): void
  (e: 'restore-builtins'): void
  (e: 'set-default', id: string): void
  (e: 'export-json'): void
  (e: 'import-json', fileText: string): void
}>()

const editingId = ref<string | null>(null)
const editingName = ref('')
const fileInputRef = ref<HTMLInputElement | null>(null)

function getPreviewSvg(tpl: LabelTemplate): string {
  const res = renderLabelSvg(tpl.sampleCode || 'A-01-05', tpl.sampleCode || 'A-01-05', tpl.config)
  if (!res.svg) return ''
  // Make SVG responsive inside thumbnail container
  return res.svg.replace(
    /<svg([^>]*)>/,
    '<svg$1 style="max-width:100%;max-height:100%;width:auto;height:auto;display:block;">',
  )
}

function startRename(tpl: LabelTemplate) {
  editingId.value = tpl.id
  editingName.value = tpl.name
}

function confirmRename(id: string) {
  if (editingName.value.trim()) {
    emit('rename', id, editingName.value.trim())
  }
  editingId.value = null
}

function triggerImport() {
  fileInputRef.value?.click()
}

function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      emit('import-json', reader.result)
    }
  }
  reader.readAsText(file)
  input.value = ''
}
</script>

<template>
  <div class="flex h-full flex-col">
    <!-- Top action bar -->
    <div class="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5">
      <button
        type="button"
        class="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
        @click="emit('save-new')"
      >
        <Plus class="h-3.5 w-3.5" />
        <span>保存当前样式</span>
      </button>
      <button
        type="button"
        title="导出自定义模板 (JSON)"
        class="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
        @click="emit('export-json')"
      >
        <Download class="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="导入模板文件 (JSON)"
        class="rounded-lg border border-slate-200 p-1.5 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
        @click="triggerImport"
      >
        <Upload class="h-3.5 w-3.5" />
      </button>
      <input
        ref="fileInputRef"
        type="file"
        accept=".json,application/json"
        class="hidden"
        @change="handleFileChange"
      />
    </div>

    <!-- Scrollable template lists -->
    <div class="flex-1 space-y-5 overflow-y-auto p-3">
      <!-- Custom Templates -->
      <section>
        <div class="mb-2 flex items-center justify-between px-0.5">
          <h3 class="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            我的模板 ({{ customTemplates.length }})
          </h3>
        </div>

        <div
          v-if="customTemplates.length === 0"
          class="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-4 text-center text-xs text-slate-400"
        >
          暂无自定义模板<br />
          调整样式后点击上方「保存当前样式」
        </div>

        <div v-else class="space-y-2.5">
          <div
            v-for="tpl in customTemplates"
            :key="tpl.id"
            class="group relative cursor-pointer rounded-xl border p-2.5 transition"
            :class="
              tpl.id === activeTemplateId
                ? 'border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-500/15'
                : 'border-slate-200 bg-white hover:border-slate-300'
            "
            @click="emit('select', tpl.id)"
          >
            <!-- Mini preview -->
            <div
              class="mb-2 flex h-16 items-center justify-center overflow-hidden rounded-lg border border-slate-100 bg-white p-2"
              v-html="getPreviewSvg(tpl)"
            />

            <!-- Name / Rename inline -->
            <div v-if="editingId === tpl.id" class="flex items-center gap-1" @click.stop>
              <input
                v-model="editingName"
                type="text"
                class="min-w-0 flex-1 rounded border border-indigo-400 bg-white px-1.5 py-0.5 text-xs outline-none"
                @keyup.enter="confirmRename(tpl.id)"
                @keyup.esc="editingId = null"
              />
              <button
                type="button"
                class="rounded p-1 text-emerald-600 hover:bg-emerald-50"
                @click="confirmRename(tpl.id)"
              >
                <Check class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                class="rounded p-1 text-slate-400 hover:bg-slate-100"
                @click="editingId = null"
              >
                <X class="h-3.5 w-3.5" />
              </button>
            </div>

            <div v-else class="flex items-start justify-between gap-1.5">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1">
                  <span class="truncate text-xs font-semibold text-slate-800">{{ tpl.name }}</span>
                  <span
                    v-if="tpl.id === defaultTemplateId"
                    class="shrink-0 rounded bg-amber-100 px-1 py-0.2 text-[10px] font-medium text-amber-700"
                  >
                    默认
                  </span>
                </div>
                <p v-if="tpl.description" class="mt-0.5 truncate text-[11px] text-slate-400">
                  {{ tpl.description }}
                </p>
              </div>
              <span
                class="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                :class="
                  tpl.config.codeType === 'qr'
                    ? 'bg-slate-100 text-slate-600'
                    : 'bg-sky-50 text-sky-700'
                "
              >
                {{ tpl.config.codeType === 'qr' ? 'QR' : '条码' }}
              </span>
            </div>

            <!-- Action icons -->
            <div
              class="mt-2 flex items-center justify-end gap-1 border-t border-slate-100 pt-1.5 opacity-80 transition group-hover:opacity-100"
              @click.stop
            >
              <button
                type="button"
                :title="tpl.id === defaultTemplateId ? '已是默认模板' : '设为打开时默认模板'"
                class="rounded p-1 transition hover:bg-slate-100"
                :class="tpl.id === defaultTemplateId ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'"
                @click="emit('set-default', tpl.id)"
              >
                <Star class="h-3.5 w-3.5" :class="{ 'fill-amber-400': tpl.id === defaultTemplateId }" />
              </button>
              <button
                type="button"
                title="重命名"
                class="rounded p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                @click="startRename(tpl)"
              >
                <Pencil class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="复制模板"
                class="rounded p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                @click="emit('duplicate', tpl.id)"
              >
                <Copy class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="删除模板"
                class="rounded p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                @click="emit('delete', tpl.id)"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Built-in Templates -->
      <section v-if="builtinTemplates.length > 0 || hiddenBuiltinCount > 0">
        <div class="mb-2 flex items-center justify-between px-0.5">
          <h3 class="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            内置预设 ({{ builtinTemplates.length }})
          </h3>
          <button
            v-if="hiddenBuiltinCount > 0"
            type="button"
            class="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 transition hover:bg-indigo-50"
            @click="emit('restore-builtins')"
          >
            <RotateCcw class="h-3 w-3" />
            <span>恢复已删 ({{ hiddenBuiltinCount }})</span>
          </button>
        </div>

        <div v-if="builtinTemplates.length > 0" class="space-y-2.5">
          <div
            v-for="tpl in builtinTemplates"
            :key="tpl.id"
            class="group cursor-pointer rounded-xl border p-2.5 transition"
            :class="
              tpl.id === activeTemplateId
                ? 'border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-500/15'
                : 'border-slate-200 bg-white hover:border-slate-300'
            "
            @click="emit('select', tpl.id)"
          >
            <div
              class="mb-2 flex h-16 items-center justify-center overflow-hidden rounded-lg border border-slate-100 bg-white p-2"
              v-html="getPreviewSvg(tpl)"
            />

            <div class="flex items-start justify-between gap-1.5">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1">
                  <span class="truncate text-xs font-semibold text-slate-800">{{ tpl.name }}</span>
                  <span
                    v-if="tpl.id === defaultTemplateId"
                    class="shrink-0 rounded bg-amber-100 px-1 py-0.2 text-[10px] font-medium text-amber-700"
                  >
                    默认
                  </span>
                </div>
                <p v-if="tpl.description" class="mt-0.5 line-clamp-2 text-[11px] text-slate-400">
                  {{ tpl.description }}
                </p>
              </div>
              <span
                class="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                :class="
                  tpl.config.codeType === 'qr'
                    ? 'bg-slate-100 text-slate-600'
                    : 'bg-sky-50 text-sky-700'
                "
              >
                {{ tpl.config.codeType === 'qr' ? 'QR' : '条码' }}
              </span>
            </div>

            <div
              class="mt-2 flex items-center justify-end gap-1 border-t border-slate-100 pt-1.5 opacity-80 transition group-hover:opacity-100"
              @click.stop
            >
              <button
                type="button"
                :title="tpl.id === defaultTemplateId ? '已是默认模板' : '设为打开时默认模板'"
                class="rounded p-1 transition hover:bg-slate-100"
                :class="tpl.id === defaultTemplateId ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'"
                @click="emit('set-default', tpl.id)"
              >
                <Star class="h-3.5 w-3.5" :class="{ 'fill-amber-400': tpl.id === defaultTemplateId }" />
              </button>
              <button
                type="button"
                title="复制为我的模板"
                class="rounded p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                @click="emit('duplicate', tpl.id)"
              >
                <Copy class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="删除此预设模板"
                class="rounded p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                @click="emit('delete', tpl.id)"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
