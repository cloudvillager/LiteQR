<script setup lang="ts">
import { computed, reactive } from 'vue'
import {
  Barcode,
  ChevronDown,
  Frame,
  Maximize,
  QrCode,
  RotateCcw,
  Type,
} from 'lucide-vue-next'
import { BARCODE_FORMAT_OPTIONS, FONT_OPTIONS } from '@/data/presets'
import type {
  BarcodeFormat,
  FontWeight,
  LabelStyleConfig,
  QrErrorCorrection,
  TextAlign,
  TextPosition,
} from '@/types/template'

const props = defineProps<{
  mode: 'single' | 'batch'
  config: LabelStyleConfig
  singleCode: string
  useSeparateLabel: boolean
  singleDisplayText: string
}>()

const emit = defineEmits<{
  (e: 'update:singleCode', val: string): void
  (e: 'update:useSeparateLabel', val: boolean): void
  (e: 'update:singleDisplayText', val: string): void
}>()

const sections = reactive({
  code: true,
  layout: true,
  frame: true,
  canvas: false,
})

const isHorizontalLayout = computed(
  () => props.config.textPosition === 'left' || props.config.textPosition === 'right',
)

const textPositions: Array<{ value: TextPosition; label: string }> = [
  { value: 'right', label: '右侧' },
  { value: 'bottom', label: '下方' },
  { value: 'left', label: '左侧' },
  { value: 'top', label: '上方' },
  { value: 'none', label: '隐藏' },
]

const alignOptions = computed<Array<{ value: TextAlign; label: string }>>(() =>
  isHorizontalLayout.value
    ? [
        { value: 'start', label: '顶对齐' },
        { value: 'center', label: '居中' },
        { value: 'end', label: '底对齐' },
      ]
    : [
        { value: 'start', label: '左对齐' },
        { value: 'center', label: '居中' },
        { value: 'end', label: '右对齐' },
      ],
)

const qrLevels: QrErrorCorrection[] = ['L', 'M', 'Q', 'H']
const fontWeights: Array<{ value: FontWeight; label: string }> = [
  { value: 400, label: '常规 (400)' },
  { value: 500, label: '中等 (500)' },
  { value: 600, label: '半粗 (600)' },
  { value: 700, label: '粗体 (700)' },
  { value: 800, label: '特粗 (800)' },
]
const exportScales = [1, 2, 3, 4]

function resetOffsets() {
  props.config.textOffsetX = 0
  props.config.textOffsetY = 0
}

function handleBarcodeFormatChange(format: BarcodeFormat) {
  props.config.barcodeFormat = format
  if (props.mode === 'single') {
    const info = BARCODE_FORMAT_OPTIONS.find((o) => o.value === format)
    // If switching to a strict numeric format while current singleCode has letters, offer sample
    if (info && ['EAN13', 'EAN8', 'UPC', 'ITF14'].includes(format) && !/^\d+$/.test(props.singleCode.trim())) {
      emit('update:singleCode', info.sample)
    }
  }
}
</script>

<template>
  <aside class="flex h-full w-80 shrink-0 flex-col border-l border-slate-200 bg-white">
    <div class="flex-1 divide-y divide-slate-100 overflow-y-auto">
      <!-- Section 1: Code Type & Content -->
      <div>
        <button
          type="button"
          class="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-slate-50/70"
          @click="sections.code = !sections.code"
        >
          <span class="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <QrCode v-if="config.codeType === 'qr'" class="h-3.5 w-3.5 text-indigo-600" />
            <Barcode v-else class="h-3.5 w-3.5 text-indigo-600" />
            <span>码制与内容</span>
          </span>
          <ChevronDown
            class="h-4 w-4 text-slate-400 transition-transform"
            :class="{ '-rotate-90': !sections.code }"
          />
        </button>

        <div v-show="sections.code" class="space-y-3.5 px-4 pb-4">
          <!-- Code Type Switcher -->
          <div class="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              class="flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition"
              :class="
                config.codeType === 'qr'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              "
              @click="config.codeType = 'qr'"
            >
              <QrCode class="h-3.5 w-3.5" />
              <span>二维码</span>
            </button>
            <button
              type="button"
              class="flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition"
              :class="
                config.codeType === 'barcode'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              "
              @click="config.codeType = 'barcode'"
            >
              <Barcode class="h-3.5 w-3.5" />
              <span>条形码</span>
            </button>
          </div>

          <!-- Single Mode Content Inputs -->
          <template v-if="mode === 'single'">
            <div>
              <label class="mb-1 block text-[11px] font-medium text-slate-600">编码内容（扫码结果）</label>
              <input
                :value="singleCode"
                type="text"
                placeholder="输入编码，例如 A-01-05"
                class="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                @input="emit('update:singleCode', ($event.target as HTMLInputElement).value)"
              />
            </div>

            <label class="flex cursor-pointer items-center justify-between text-[11px] text-slate-600">
              <span>独立设置标签显示文字</span>
              <input
                :checked="useSeparateLabel"
                type="checkbox"
                class="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                @change="emit('update:useSeparateLabel', ($event.target as HTMLInputElement).checked)"
              />
            </label>

            <div v-if="useSeparateLabel">
              <label class="mb-1 block text-[11px] font-medium text-slate-600">显示文字（仅展示在旁边）</label>
              <input
                :value="singleDisplayText"
                type="text"
                placeholder="留空则默认与编码内容一致"
                class="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                @input="emit('update:singleDisplayText', ($event.target as HTMLInputElement).value)"
              />
            </div>
          </template>

          <!-- QR Specific Controls -->
          <template v-if="config.codeType === 'qr'">
            <div>
              <div class="mb-1 flex items-center justify-between text-[11px]">
                <span class="font-medium text-slate-600">二维码尺寸</span>
                <span class="font-mono text-slate-500">{{ config.qrSize }} px</span>
              </div>
              <input
                v-model.number="config.qrSize"
                type="range"
                min="64"
                max="360"
                step="2"
                class="w-full accent-slate-900"
              />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="mb-1 block text-[11px] font-medium text-slate-600">容错等级</label>
                <div class="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-0.5">
                  <button
                    v-for="lv in qrLevels"
                    :key="lv"
                    type="button"
                    class="rounded py-1 text-[11px] font-semibold transition"
                    :class="
                      config.qrErrorCorrection === lv
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    "
                    @click="config.qrErrorCorrection = lv"
                  >
                    {{ lv }}
                  </button>
                </div>
              </div>

              <div>
                <div class="mb-1 flex items-center justify-between text-[11px]">
                  <span class="font-medium text-slate-600">静区留白</span>
                  <span class="font-mono text-slate-500">{{ config.qrQuietZone }} 格</span>
                </div>
                <input
                  v-model.number="config.qrQuietZone"
                  type="range"
                  min="0"
                  max="6"
                  step="1"
                  class="mt-1.5 w-full accent-slate-900"
                />
              </div>
            </div>
          </template>

          <!-- Barcode Specific Controls -->
          <template v-else>
            <div>
              <label class="mb-1 block text-[11px] font-medium text-slate-600">条码码制</label>
              <select
                :value="config.barcodeFormat"
                class="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500"
                @change="handleBarcodeFormatChange(($event.target as HTMLSelectElement).value as BarcodeFormat)"
              >
                <option v-for="opt in BARCODE_FORMAT_OPTIONS" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </option>
              </select>
            </div>

            <div>
              <div class="mb-1 flex items-center justify-between text-[11px]">
                <span class="font-medium text-slate-600">单条线宽</span>
                <span class="font-mono text-slate-500">{{ config.barcodeWidth.toFixed(1) }} px</span>
              </div>
              <input
                v-model.number="config.barcodeWidth"
                type="range"
                min="1"
                max="5"
                step="0.2"
                class="w-full accent-slate-900"
              />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <div class="mb-1 flex items-center justify-between text-[11px]">
                  <span class="font-medium text-slate-600">条码高度</span>
                  <span class="font-mono text-slate-500">{{ config.barcodeHeight }}</span>
                </div>
                <input
                  v-model.number="config.barcodeHeight"
                  type="range"
                  min="32"
                  max="200"
                  step="2"
                  class="w-full accent-slate-900"
                />
              </div>

              <div>
                <div class="mb-1 flex items-center justify-between text-[11px]">
                  <span class="font-medium text-slate-600">左右静区</span>
                  <span class="font-mono text-slate-500">{{ config.barcodeQuietZone }}</span>
                </div>
                <input
                  v-model.number="config.barcodeQuietZone"
                  type="range"
                  min="0"
                  max="32"
                  step="1"
                  class="w-full accent-slate-900"
                />
              </div>
            </div>
          </template>

          <!-- Colors -->
          <div class="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label class="mb-1 block text-[11px] font-medium text-slate-600">码前景色</label>
              <div class="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1">
                <input
                  v-model="config.fgColor"
                  type="color"
                  class="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <input
                  v-model="config.fgColor"
                  type="text"
                  class="min-w-0 flex-1 font-mono text-[11px] text-slate-700 outline-none"
                />
              </div>
            </div>

            <div>
              <div class="mb-1 flex items-center justify-between text-[11px]">
                <span class="font-medium text-slate-600">背景色</span>
                <label class="flex cursor-pointer items-center gap-1 text-[10px] text-slate-500">
                  <input v-model="config.transparentBg" type="checkbox" class="h-3 w-3 accent-indigo-600" />
                  <span>透明</span>
                </label>
              </div>
              <div
                class="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1"
                :class="{ 'opacity-45': config.transparentBg }"
              >
                <input
                  v-model="config.bgColor"
                  type="color"
                  :disabled="config.transparentBg"
                  class="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <input
                  v-model="config.bgColor"
                  type="text"
                  :disabled="config.transparentBg"
                  class="min-w-0 flex-1 font-mono text-[11px] text-slate-700 outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Section 2: Layout & Typography -->
      <div>
        <button
          type="button"
          class="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-slate-50/70"
          @click="sections.layout = !sections.layout"
        >
          <span class="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <Type class="h-3.5 w-3.5 text-indigo-600" />
            <span>文字位置与排版</span>
          </span>
          <ChevronDown
            class="h-4 w-4 text-slate-400 transition-transform"
            :class="{ '-rotate-90': !sections.layout }"
          />
        </button>

        <div v-show="sections.layout" class="space-y-3.5 px-4 pb-4">
          <!-- Position -->
          <div>
            <label class="mb-1.5 block text-[11px] font-medium text-slate-600">文字摆放位置</label>
            <div class="grid grid-cols-5 gap-1 rounded-lg bg-slate-100 p-0.5">
              <button
                v-for="pos in textPositions"
                :key="pos.value"
                type="button"
                class="rounded py-1 text-[11px] font-medium transition"
                :class="
                  config.textPosition === pos.value
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                "
                @click="config.textPosition = pos.value"
              >
                {{ pos.label }}
              </button>
            </div>
          </div>

          <template v-if="config.textPosition !== 'none'">
            <!-- Alignment -->
            <div>
              <label class="mb-1.5 block text-[11px] font-medium text-slate-600">
                {{ isHorizontalLayout ? '垂直对齐方式' : '水平对齐方式' }}
              </label>
              <div class="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-0.5">
                <button
                  v-for="opt in alignOptions"
                  :key="opt.value"
                  type="button"
                  class="rounded py-1 text-[11px] font-medium transition"
                  :class="
                    config.textAlign === opt.value
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  "
                  @click="config.textAlign = opt.value"
                >
                  {{ opt.label }}
                </button>
              </div>
            </div>

            <!-- Gap -->
            <div>
              <div class="mb-1 flex items-center justify-between text-[11px]">
                <span class="font-medium text-slate-600">码与文字间距</span>
                <span class="font-mono text-slate-500">{{ config.textGap }} px</span>
              </div>
              <input
                v-model.number="config.textGap"
                type="range"
                min="0"
                max="120"
                step="1"
                class="w-full accent-slate-900"
              />
            </div>

            <!-- Fine Offset X / Y -->
            <div class="rounded-lg bg-slate-50 p-2.5">
              <div class="mb-2 flex items-center justify-between">
                <span class="text-[11px] font-medium text-slate-600">位置微调 (X / Y 偏移)</span>
                <button
                  v-if="config.textOffsetX !== 0 || config.textOffsetY !== 0"
                  type="button"
                  class="flex items-center gap-0.5 text-[10px] font-medium text-indigo-600 hover:text-indigo-800"
                  @click="resetOffsets"
                >
                  <RotateCcw class="h-2.5 w-2.5" />
                  <span>归零</span>
                </button>
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <div class="mb-0.5 flex justify-between text-[10px] text-slate-500">
                    <span>水平 X</span>
                    <span class="font-mono">{{ config.textOffsetX }}</span>
                  </div>
                  <input
                    v-model.number="config.textOffsetX"
                    type="range"
                    min="-80"
                    max="80"
                    step="1"
                    class="w-full accent-slate-900"
                  />
                </div>
                <div>
                  <div class="mb-0.5 flex justify-between text-[10px] text-slate-500">
                    <span>垂直 Y</span>
                    <span class="font-mono">{{ config.textOffsetY }}</span>
                  </div>
                  <input
                    v-model.number="config.textOffsetY"
                    type="range"
                    min="-80"
                    max="80"
                    step="1"
                    class="w-full accent-slate-900"
                  />
                </div>
              </div>
            </div>

            <!-- Font Family -->
            <div>
              <label class="mb-1 block text-[11px] font-medium text-slate-600">字体</label>
              <select
                v-model="config.fontFamily"
                class="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500"
              >
                <option v-for="font in FONT_OPTIONS" :key="font.value" :value="font.value">
                  {{ font.label }}
                </option>
              </select>
            </div>

            <!-- Font Size -->
            <div>
              <div class="mb-1 flex items-center justify-between text-[11px]">
                <span class="font-medium text-slate-600">文字字号</span>
                <span class="font-mono text-slate-500">{{ config.fontSize }} px</span>
              </div>
              <input
                v-model.number="config.fontSize"
                type="range"
                min="12"
                max="160"
                step="1"
                class="w-full accent-slate-900"
              />
            </div>

            <!-- Font Weight & Letter Spacing -->
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="mb-1 block text-[11px] font-medium text-slate-600">字重</label>
                <select
                  v-model.number="config.fontWeight"
                  class="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500"
                >
                  <option v-for="w in fontWeights" :key="w.value" :value="w.value">
                    {{ w.label }}
                  </option>
                </select>
              </div>

              <div>
                <div class="mb-1 flex items-center justify-between text-[11px]">
                  <span class="font-medium text-slate-600">字间距</span>
                  <span class="font-mono text-slate-500">{{ config.letterSpacing }}</span>
                </div>
                <input
                  v-model.number="config.letterSpacing"
                  type="range"
                  min="-4"
                  max="20"
                  step="0.5"
                  class="mt-1.5 w-full accent-slate-900"
                />
              </div>
            </div>

            <!-- Text Color -->
            <div>
              <label class="mb-1 block text-[11px] font-medium text-slate-600">文字颜色</label>
              <div class="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1">
                <input
                  v-model="config.textColor"
                  type="color"
                  class="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <input
                  v-model="config.textColor"
                  type="text"
                  class="min-w-0 flex-1 font-mono text-[11px] text-slate-700 outline-none"
                />
              </div>
            </div>
          </template>
        </div>
      </div>

      <!-- Section 3: Outer Frame -->
      <div>
        <button
          type="button"
          class="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-slate-50/70"
          @click="sections.frame = !sections.frame"
        >
          <span class="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <Frame class="h-3.5 w-3.5 text-indigo-600" />
            <span>外框样式</span>
          </span>
          <ChevronDown
            class="h-4 w-4 text-slate-400 transition-transform"
            :class="{ '-rotate-90': !sections.frame }"
          />
        </button>

        <div v-show="sections.frame" class="space-y-3 px-4 pb-4">
          <label class="flex cursor-pointer items-center justify-between text-xs text-slate-700">
            <span>启用圆角外框</span>
            <input
              v-model="config.frameEnabled"
              type="checkbox"
              class="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
          </label>

          <template v-if="config.frameEnabled">
            <div class="grid grid-cols-2 gap-3">
              <div>
                <div class="mb-1 flex justify-between text-[11px]">
                  <span class="font-medium text-slate-600">线宽</span>
                  <span class="font-mono text-slate-500">{{ config.frameWidth }} px</span>
                </div>
                <input
                  v-model.number="config.frameWidth"
                  type="range"
                  min="1"
                  max="12"
                  step="0.5"
                  class="w-full accent-slate-900"
                />
              </div>
              <div>
                <div class="mb-1 flex justify-between text-[11px]">
                  <span class="font-medium text-slate-600">圆角半径</span>
                  <span class="font-mono text-slate-500">{{ config.frameRadius }} px</span>
                </div>
                <input
                  v-model.number="config.frameRadius"
                  type="range"
                  min="0"
                  max="40"
                  step="1"
                  class="w-full accent-slate-900"
                />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <div class="mb-1 flex justify-between text-[11px]">
                  <span class="font-medium text-slate-600">框内边距</span>
                  <span class="font-mono text-slate-500">{{ config.framePadding }} px</span>
                </div>
                <input
                  v-model.number="config.framePadding"
                  type="range"
                  min="0"
                  max="36"
                  step="1"
                  class="w-full accent-slate-900"
                />
              </div>

              <div>
                <label class="mb-1 block text-[11px] font-medium text-slate-600">边框颜色</label>
                <div class="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1">
                  <input
                    v-model="config.frameColor"
                    type="color"
                    class="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                  <input
                    v-model="config.frameColor"
                    type="text"
                    class="min-w-0 flex-1 font-mono text-[11px] text-slate-700 outline-none"
                  />
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>

      <!-- Section 4: Canvas & Export -->
      <div>
        <button
          type="button"
          class="flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-slate-50/70"
          @click="sections.canvas = !sections.canvas"
        >
          <span class="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <Maximize class="h-3.5 w-3.5 text-indigo-600" />
            <span>画布与导出倍率</span>
          </span>
          <ChevronDown
            class="h-4 w-4 text-slate-400 transition-transform"
            :class="{ '-rotate-90': !sections.canvas }"
          />
        </button>

        <div v-show="sections.canvas" class="space-y-3 px-4 pb-4">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <div class="mb-1 flex justify-between text-[11px]">
                <span class="font-medium text-slate-600">左右留白</span>
                <span class="font-mono text-slate-500">{{ config.canvasPaddingX }}</span>
              </div>
              <input
                v-model.number="config.canvasPaddingX"
                type="range"
                min="0"
                max="80"
                step="1"
                class="w-full accent-slate-900"
              />
            </div>
            <div>
              <div class="mb-1 flex justify-between text-[11px]">
                <span class="font-medium text-slate-600">上下留白</span>
                <span class="font-mono text-slate-500">{{ config.canvasPaddingY }}</span>
              </div>
              <input
                v-model.number="config.canvasPaddingY"
                type="range"
                min="0"
                max="80"
                step="1"
                class="w-full accent-slate-900"
              />
            </div>
          </div>

          <label class="flex cursor-pointer items-center justify-between text-xs text-slate-700">
            <span>锁定固定画布尺寸</span>
            <input
              v-model="config.fixedCanvasEnabled"
              type="checkbox"
              class="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
          </label>

          <div v-if="config.fixedCanvasEnabled" class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="mb-1 block text-[11px] text-slate-500">宽 (px)</label>
              <input
                v-model.number="config.fixedCanvasWidth"
                type="number"
                min="60"
                max="3000"
                class="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-xs outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label class="mb-1 block text-[11px] text-slate-500">高 (px)</label>
              <input
                v-model.number="config.fixedCanvasHeight"
                type="number"
                min="60"
                max="3000"
                class="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-xs outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label class="mb-1.5 block text-[11px] font-medium text-slate-600">PNG / JPG 导出清晰度倍率</label>
            <div class="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-0.5">
              <button
                v-for="s in exportScales"
                :key="s"
                type="button"
                class="rounded py-1 text-[11px] font-semibold transition"
                :class="
                  config.exportScale === s
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                "
                @click="config.exportScale = s"
              >
                {{ s }}x
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </aside>
</template>
