<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  FilePenLine,
  FileSpreadsheet,
  FolderArchive,
  HelpCircle,
  ListPlus,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-vue-next'
import { expandSequencePattern, parseBatchText } from '@/core/sequence'
import { loadWorkspaceState, saveWorkspaceState } from '@/core/workspaceStorage'
import type { ExportFormat } from '@/core/exporter'
import type { BatchItem } from '@/types/template'

const props = defineProps<{
  items: BatchItem[]
  selectedId: string | null
  exportFormat: ExportFormat
  isExporting: boolean
  exportProgress: { completed: number; total: number }
  isBatchVerifying: boolean
  batchVerifyProgress: { completed: number; total: number }
}>()

const emit = defineEmits<{
  (e: 'replace-items', items: BatchItem[]): void
  (e: 'append-items', items: BatchItem[]): void
  (e: 'select-item', id: string): void
  (e: 'remove-item', id: string): void
  (e: 'clear-items'): void
  (e: 'dedupe-items'): void
  (e: 'update:exportFormat', format: ExportFormat): void
  (e: 'start-export'): void
  (e: 'cancel-export'): void
  (e: 'start-batch-verify'): void
}>()

const savedBatchUi = loadWorkspaceState()
const inputTab = ref<'sequence' | 'text' | 'file'>(savedBatchUi.batchInputTab || 'sequence')
const sequencePattern = ref(savedBatchUi.sequencePattern ?? 'A-{01..03}-{01..05}')
const rawText = ref(savedBatchUi.rawBatchText ?? 'A-01-01\nA-01-02\nA-01-03\nA-01-04\nA-01-05')
const fileInputRef = ref<HTMLInputElement | null>(null)
const showSequencePreview = ref(true)
const showAllSequencePreview = ref(false)
const copiedSequence = ref(false)

watch(sequencePattern, () => {
  showAllSequencePreview.value = false
})

watch([inputTab, sequencePattern, rawText], ([tab, pattern, text]) => {
  saveWorkspaceState({
    batchInputTab: tab,
    sequencePattern: pattern,
    rawBatchText: text,
  })
})

const sequencePreview = computed(() => expandSequencePattern(sequencePattern.value))

const visibleSequencePreviewItems = computed(() => {
  const list = sequencePreview.value.items
  if (showAllSequencePreview.value || list.length <= 200) return list
  return list.slice(0, 200)
})

async function copySequenceCodes() {
  const list = sequencePreview.value.items
  if (list.length === 0) return
  const text = list.map((i) => i.code).join('\n')
  try {
    await navigator.clipboard.writeText(text)
    copiedSequence.value = true
    setTimeout(() => {
      copiedSequence.value = false
    }, 1600)
  } catch {
    // Fallback: move to text tab so user can select/copy manually
    rawText.value = text
    inputTab.value = 'text'
  }
}

function sendSequenceToTextEditor() {
  const list = sequencePreview.value.items
  if (list.length === 0) return
  rawText.value = list.map((i) => i.code).join('\n')
  inputTab.value = 'text'
}

const verifyStats = computed(() => {
  let pass = 0
  let fail = 0
  for (const item of props.items) {
    if (item.verifyStatus === 'pass') pass++
    else if (item.verifyStatus === 'fail' || item.verifyStatus === 'mismatch') fail++
  }
  return { pass, fail }
})

function insertToken(token: string) {
  sequencePattern.value += token
}

function applySequence(mode: 'replace' | 'append') {
  const res = sequencePreview.value
  if (res.error || res.items.length === 0) return
  if (mode === 'replace') emit('replace-items', res.items)
  else emit('append-items', res.items)
}

function applyRawText(mode: 'replace' | 'append') {
  const parsed = parseBatchText(rawText.value)
  if (parsed.length === 0) return
  if (mode === 'replace') emit('replace-items', parsed)
  else emit('append-items', parsed)
}

function triggerFileImport() {
  fileInputRef.value?.click()
}

function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      const parsed = parseBatchText(reader.result)
      if (parsed.length > 0) {
        emit('replace-items', parsed)
      }
    }
  }
  reader.readAsText(file)
  input.value = ''
}
</script>

<template>
  <div class="flex h-full flex-col">
    <!-- Input Method Tabs -->
    <div class="border-b border-slate-100 p-3">
      <div class="mb-2.5 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-0.5 text-[11px]">
        <button
          type="button"
          class="flex items-center justify-center gap-1 rounded-md py-1.5 font-medium transition"
          :class="inputTab === 'sequence' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'"
          @click="inputTab = 'sequence'"
        >
          <Sparkles class="h-3 w-3" />
          <span>规则生成</span>
        </button>
        <button
          type="button"
          class="flex items-center justify-center gap-1 rounded-md py-1.5 font-medium transition"
          :class="inputTab === 'text' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'"
          @click="inputTab = 'text'"
        >
          <ListPlus class="h-3 w-3" />
          <span>文本粘贴</span>
        </button>
        <button
          type="button"
          class="flex items-center justify-center gap-1 rounded-md py-1.5 font-medium transition"
          :class="inputTab === 'file' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'"
          @click="inputTab = 'file'"
        >
          <FileSpreadsheet class="h-3 w-3" />
          <span>导入文件</span>
        </button>
      </div>

      <!-- Sequence Generator Tab -->
      <div v-if="inputTab === 'sequence'" class="space-y-2">
        <textarea
          v-model="sequencePattern"
          rows="2"
          placeholder="例如 A-{01..05}-{01..10}（支持多行规则，每行一条）"
          class="min-h-[42px] max-h-64 w-full resize-y rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
        />

        <div class="flex flex-wrap gap-1">
          <button
            v-for="snippet in ['{01..10}', '{A..C}', '{01..20:2}', '{左,中,右}']"
            :key="snippet"
            type="button"
            class="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-700"
            @click="insertToken(snippet)"
          >
            + {{ snippet }}
          </button>
        </div>

        <div class="flex items-center justify-between gap-2">
          <p v-if="sequencePreview.error" class="min-w-0 flex-1 text-[11px] text-rose-600">
            {{ sequencePreview.error }}
          </p>
          <p v-else class="text-[11px] text-slate-500">
            将生成 <span class="font-semibold text-slate-800">{{ sequencePreview.items.length }}</span> 条
            <span v-if="sequencePreview.truncated" class="text-amber-600">
              （最多 2000 条）
            </span>
          </p>

          <!-- Hover Tooltip for Sequence Syntax -->
          <div class="group relative shrink-0">
            <span
              class="flex cursor-help items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium text-indigo-600 transition group-hover:bg-indigo-50"
            >
              <HelpCircle class="h-3.5 w-3.5" />
              <span>语法说明</span>
            </span>

            <div
              class="pointer-events-none invisible absolute top-0 left-full z-50 ml-3 w-80 -translate-x-1 rounded-xl border border-slate-700/80 bg-slate-900/95 p-3.5 text-[11px] leading-relaxed text-slate-200 opacity-0 shadow-2xl transition-all duration-150 group-hover:visible group-hover:translate-x-0 group-hover:opacity-100"
            >
              <p class="mb-2 text-xs font-semibold text-white">序列规则语法说明</p>
              <p class="mb-2.5 text-[10px] text-slate-400">
                固定字符直接写，变化部分用英文大括号 <code class="font-mono text-sky-300">{}</code> 包裹：
              </p>

              <div class="space-y-2">
                <div>
                  <p class="font-medium text-white">1. 数字区间 <code class="font-mono text-sky-300">{起..止}</code></p>
                  <p class="text-[10px] text-slate-300">示例：<code class="font-mono text-emerald-300">A-{01..05}</code> → A-01, A-02 ... A-05</p>
                  <p class="text-[10px] text-slate-400">带前导 0 自动按位数补零（如 <code class="font-mono">{001..005}</code>），不带 0 则不补零；支持倒序 <code class="font-mono">{05..01}</code>。</p>
                </div>

                <div>
                  <p class="font-medium text-white">2. 带步长递增 <code class="font-mono text-sky-300">{起..止:步长}</code></p>
                  <p class="text-[10px] text-slate-300">示例：<code class="font-mono text-emerald-300">A-{01..09:2}</code> → A-01, A-03, A-05, A-07, A-09</p>
                  <p class="text-[10px] text-slate-400">冒号后为递增间隔，适合单号/双号货架编号。</p>
                </div>

                <div>
                  <p class="font-medium text-white">3. 字母区间 <code class="font-mono text-sky-300">{A..Z}</code></p>
                  <p class="text-[10px] text-slate-300">示例：<code class="font-mono text-emerald-300">{A..C}-01</code> → A-01, B-01, C-01</p>
                  <p class="text-[10px] text-slate-400">支持大小写（<code class="font-mono">{a..c}</code>）、倒序及步长（<code class="font-mono">{A..E:2}</code>）。</p>
                </div>

                <div>
                  <p class="font-medium text-white">4. 自定义枚举 <code class="font-mono text-sky-300">{项1,项2,项3}</code></p>
                  <p class="text-[10px] text-slate-300">示例：<code class="font-mono text-emerald-300">A-01-{左,中,右}</code> → A-01-左, A-01-中, A-01-右</p>
                  <p class="text-[10px] text-slate-400">使用英文逗号分隔任意固定文字、字母或数字。</p>
                </div>

                <div class="border-t border-slate-700/80 pt-2">
                  <p class="font-medium text-white">5. 多段组合 &amp; 多行规则</p>
                  <p class="text-[10px] text-slate-300">
                    多段组合：<code class="font-mono text-emerald-300">{A..B}-{01..02}-{01..03}</code> → 自动全排列 12 条
                  </p>
                  <p class="text-[10px] text-slate-400">
                    支持换行同时写多条规则，按行顺序合并生成（单次最多 2000 条）。
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Live Expanded Sequence Preview -->
        <div
          v-if="!sequencePreview.error && sequencePreview.items.length > 0"
          class="rounded-lg border border-slate-200 bg-slate-50/70"
        >
          <div class="flex items-center justify-between gap-1 border-b border-slate-200/70 px-2 py-1.5">
            <button
              type="button"
              class="flex items-center gap-1 text-[11px] font-medium text-slate-600 transition hover:text-slate-900"
              @click="showSequencePreview = !showSequencePreview"
            >
              <ChevronDown
                class="h-3.5 w-3.5 text-slate-400 transition-transform"
                :class="{ '-rotate-90': !showSequencePreview }"
              />
              <span>预览展开结果</span>
            </button>

            <div class="flex items-center gap-1">
              <button
                type="button"
                title="复制全部展开后的编码"
                class="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-600 transition hover:bg-white hover:text-slate-900"
                @click="copySequenceCodes"
              >
                <Check v-if="copiedSequence" class="h-3 w-3 text-emerald-600" />
                <Copy v-else class="h-3 w-3" />
                <span>{{ copiedSequence ? '已复制' : '复制' }}</span>
              </button>
              <button
                type="button"
                title="展开到文本粘贴框中逐条编辑"
                class="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 transition hover:bg-indigo-50"
                @click="sendSequenceToTextEditor"
              >
                <FilePenLine class="h-3 w-3" />
                <span>转文本编辑</span>
              </button>
            </div>
          </div>

          <div
            v-if="showSequencePreview"
            class="max-h-36 overflow-y-auto px-2 py-1.5 font-mono text-[11px] leading-relaxed text-slate-700"
          >
            <div
              v-for="(item, idx) in visibleSequencePreviewItems"
              :key="item.id"
              class="flex items-baseline gap-2 rounded px-1 hover:bg-white/80"
            >
              <span class="w-5 shrink-0 text-right text-[10px] text-slate-400">{{ idx + 1 }}</span>
              <span class="break-all">{{ item.code }}</span>
            </div>

            <button
              v-if="!showAllSequencePreview && sequencePreview.items.length > 200"
              type="button"
              class="mt-1.5 w-full rounded bg-white py-1 text-center font-sans text-[10px] font-medium text-indigo-600 transition hover:bg-indigo-50"
              @click="showAllSequencePreview = true"
            >
              显示全部 {{ sequencePreview.items.length }} 条
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            :disabled="!!sequencePreview.error || sequencePreview.items.length === 0"
            class="rounded-lg bg-slate-900 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-40"
            @click="applySequence('replace')"
          >
            替换列表
          </button>
          <button
            type="button"
            :disabled="!!sequencePreview.error || sequencePreview.items.length === 0"
            class="rounded-lg border border-slate-200 bg-white py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            @click="applySequence('append')"
          >
            追加到列表
          </button>
        </div>
      </div>

      <!-- Raw Text Paste Tab -->
      <div v-else-if="inputTab === 'text'" class="space-y-2">
        <textarea
          v-model="rawText"
          rows="4"
          placeholder="每行一个编码，或使用「扫码内容,显示文字,副标题」最多三列格式（支持从 Excel 复制粘贴）"
          class="min-h-[84px] max-h-80 w-full resize-y rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
        />
        <div class="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            class="rounded-lg bg-slate-900 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
            @click="applyRawText('replace')"
          >
            替换列表
          </button>
          <button
            type="button"
            class="rounded-lg border border-slate-200 bg-white py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            @click="applyRawText('append')"
          >
            追加到列表
          </button>
        </div>
      </div>

      <!-- File Import Tab -->
      <div v-else class="space-y-2">
        <button
          type="button"
          class="flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-3 py-5 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30"
          @click="triggerFileImport"
        >
          <Upload class="mb-1.5 h-5 w-5 text-slate-400" />
          <span class="text-xs font-medium text-slate-700">点击选择 CSV / TXT 文件</span>
          <span class="mt-0.5 text-[10px] text-slate-400">支持「编码」或「扫码值,显示文字,副标题」最多三列</span>
        </button>
        <input
          ref="fileInputRef"
          type="file"
          accept=".csv,.txt,text/plain,text/csv"
          class="hidden"
          @change="handleFileChange"
        />
      </div>
    </div>

    <!-- Batch List Header & Actions -->
    <div class="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-3 py-2">
      <div class="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
        <span>待生成 ({{ items.length }})</span>
        <span v-if="verifyStats.pass > 0" class="text-emerald-600">✅{{ verifyStats.pass }}</span>
        <span v-if="verifyStats.fail > 0" class="text-rose-600">⚠️{{ verifyStats.fail }}</span>
      </div>
      <div class="flex items-center gap-1">
        <button
          type="button"
          title="批量扫码校验全部条目"
          :disabled="items.length === 0 || isBatchVerifying"
          class="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-indigo-600 transition hover:bg-indigo-50 disabled:opacity-40"
          @click="emit('start-batch-verify')"
        >
          <Loader2 v-if="isBatchVerifying" class="h-3 w-3 animate-spin" />
          <ShieldCheck v-else class="h-3 w-3" />
          <span>{{ isBatchVerifying ? `${batchVerifyProgress.completed}/${batchVerifyProgress.total}` : '批量校验' }}</span>
        </button>
        <button
          type="button"
          :disabled="items.length < 2"
          class="rounded px-1.5 py-0.5 text-[11px] text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-40"
          @click="emit('dedupe-items')"
        >
          去重
        </button>
        <button
          type="button"
          :disabled="items.length === 0"
          class="rounded px-1.5 py-0.5 text-[11px] text-rose-500 transition hover:bg-rose-50 disabled:opacity-40"
          @click="emit('clear-items')"
        >
          清空
        </button>
      </div>
    </div>

    <!-- Scrollable Batch Items -->
    <div class="flex-1 overflow-y-auto p-2">
      <div
        v-if="items.length === 0"
        class="py-10 text-center text-xs text-slate-400"
      >
        暂无待生成编码
      </div>

      <div v-else class="space-y-1">
        <div
          v-for="(item, index) in items"
          :key="item.id"
          class="group flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition"
          :class="
            item.id === selectedId
              ? 'border-indigo-400 bg-indigo-50/50 text-indigo-950'
              : 'border-transparent hover:bg-slate-50'
          "
          @click="emit('select-item', item.id)"
        >
          <div class="flex min-w-0 items-center gap-2">
            <span class="w-5 shrink-0 font-mono text-[10px] text-slate-400">{{ index + 1 }}</span>
            <div class="min-w-0">
              <p class="truncate font-mono text-xs font-medium text-slate-800">
                {{ item.code }}
              </p>
              <p v-if="item.label && item.label !== item.code" class="truncate text-[10px] text-slate-400">
                显示: {{ item.label }}
              </p>
              <p v-if="item.subtitle" class="truncate text-[10px] text-indigo-500/80">
                副标题: {{ item.subtitle }}
              </p>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-1">
            <Loader2
              v-if="item.verifyStatus === 'checking'"
              class="h-3.5 w-3.5 animate-spin text-indigo-500"
            />
            <CheckCircle2
              v-else-if="item.verifyStatus === 'pass'"
              class="h-3.5 w-3.5 text-emerald-500"
              title="扫码校验通过"
            />
            <AlertTriangle
              v-else-if="item.verifyStatus === 'mismatch'"
              class="h-3.5 w-3.5 text-amber-500"
              :title="item.verifyError || '内容不一致'"
            />
            <XCircle
              v-else-if="item.verifyStatus === 'fail'"
              class="h-3.5 w-3.5 text-rose-500"
              :title="item.verifyError || '无法识别'"
            />

            <button
              type="button"
              title="删除此条"
              class="rounded p-0.5 text-slate-300 opacity-0 transition group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-500"
              @click.stop="emit('remove-item', item.id)"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Bottom Export Controls -->
    <div class="space-y-2 border-t border-slate-200 bg-white p-3">
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-medium text-slate-600">打包格式</span>
        <div class="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5 text-[11px]">
          <button
            type="button"
            class="rounded px-2.5 py-0.5 font-medium transition"
            :class="exportFormat === 'png' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'"
            @click="emit('update:exportFormat', 'png')"
          >
            PNG
          </button>
          <button
            type="button"
            class="rounded px-2.5 py-0.5 font-medium transition"
            :class="exportFormat === 'jpg' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'"
            @click="emit('update:exportFormat', 'jpg')"
          >
            JPG
          </button>
        </div>
      </div>

      <div v-if="isExporting" class="space-y-1.5">
        <div class="flex items-center justify-between text-[11px] text-slate-600">
          <span>正在生成 {{ exportProgress.completed }} / {{ exportProgress.total }}</span>
          <button
            type="button"
            class="flex items-center gap-0.5 text-rose-600 hover:text-rose-700"
            @click="emit('cancel-export')"
          >
            <X class="h-3 w-3" />
            <span>取消</span>
          </button>
        </div>
        <div class="h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div
            class="h-full bg-indigo-600 transition-all duration-150"
            :style="{
              width: `${exportProgress.total ? Math.round((exportProgress.completed / exportProgress.total) * 100) : 0}%`,
            }"
          />
        </div>
      </div>

      <button
        v-else
        type="button"
        :disabled="items.length === 0"
        class="flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 py-2 text-xs font-medium text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
        @click="emit('start-export')"
      >
        <FolderArchive class="h-3.5 w-3.5" />
        <span>打包下载 ZIP ({{ items.length }} 张 {{ exportFormat.toUpperCase() }})</span>
      </button>
    </div>
  </div>
</template>
