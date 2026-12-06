<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    label: string
    modelValue: number
    min: number
    max: number
    step?: number
    unit?: string
  }>(),
  {
    step: 1,
    unit: '',
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: number): void
}>()

function clamp(val: number): number {
  return Math.min(props.max, Math.max(props.min, val))
}

function handleNumberInput(event: Event) {
  const raw = (event.target as HTMLInputElement).value
  if (raw === '' || raw === '-') return
  const num = Number(raw)
  if (Number.isFinite(num)) {
    emit('update:modelValue', clamp(num))
  }
}

function handleNumberBlur(event: Event) {
  const input = event.target as HTMLInputElement
  const num = Number(input.value)
  const clamped = Number.isFinite(num) ? clamp(num) : props.modelValue
  emit('update:modelValue', clamped)
  input.value = String(clamped)
}

function handleRangeInput(event: Event) {
  const num = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(num)) {
    emit('update:modelValue', num)
  }
}
</script>

<template>
  <div>
    <div class="mb-1 flex items-center justify-between gap-2 text-[11px]">
      <span class="truncate font-medium text-slate-600">{{ label }}</span>
      <div class="flex shrink-0 items-center gap-0.5">
        <input
          :value="modelValue"
          type="number"
          :min="min"
          :max="max"
          :step="step"
          class="w-13 rounded border border-transparent bg-slate-100/80 px-1.5 py-0.5 text-right font-mono text-[11px] text-slate-700 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:bg-white focus:ring-1 focus:ring-indigo-500/20"
          @input="handleNumberInput"
          @blur="handleNumberBlur"
        />
        <span v-if="unit" class="text-[10px] text-slate-400">{{ unit }}</span>
      </div>
    </div>
    <input
      :value="modelValue"
      type="range"
      :min="min"
      :max="max"
      :step="step"
      class="w-full accent-slate-900"
      @input="handleRangeInput"
    />
  </div>
</template>
