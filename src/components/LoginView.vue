<script setup lang="ts">
import { ref } from 'vue'
import { AlertTriangle, ArrowRight, Eye, EyeOff, Loader2, Lock, QrCode } from 'lucide-vue-next'

const props = defineProps<{
  configured: boolean
  configWarning?: string
  submitting: boolean
  errorMessage: string
}>()

const emit = defineEmits<{
  (e: 'submit', password: string): void
}>()

const password = ref('')
const showPassword = ref(false)

function handleSubmit() {
  if (!password.value || props.submitting || !props.configured) return
  emit('submit', password.value)
}
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-slate-100 p-4">
    <div class="w-full max-w-sm">
      <!-- Card -->
      <div class="rounded-2xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-200/70">
        <!-- Brand Header -->
        <div class="mb-6 flex flex-col items-center text-center">
          <div class="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-md">
            <QrCode class="h-6 w-6" />
          </div>
          <h1 class="text-lg font-bold tracking-tight text-slate-900">LiteQR</h1>
        </div>

        <!-- Missing Secret Warning -->
        <div
          v-if="!configured"
          class="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900"
        >
          <div class="mb-1 flex items-center gap-1.5 font-semibold">
            <AlertTriangle class="h-4 w-4 shrink-0 text-amber-600" />
            <span>尚未配置访问密码</span>
          </div>
          <p class="text-[11px] text-amber-800">
            {{ configWarning || '请在 Cloudflare Workers 环境变量（或本地 .dev.vars）中设置 ACCESS_PASSWORD 后刷新页面。' }}
          </p>
        </div>

        <!-- Login Form -->
        <form class="space-y-4" @submit.prevent="handleSubmit">
          <div>
            <label class="mb-1.5 block text-xs font-medium text-slate-700">访问密码</label>
            <div class="relative">
              <Lock class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                :disabled="!configured || submitting"
                autocomplete="current-password"
                placeholder="请输入访问密码"
                autofocus
                class="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-10 pl-9 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 disabled:bg-slate-50 disabled:text-slate-400"
              />
              <button
                type="button"
                tabindex="-1"
                class="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
          </div>

          <p
            v-if="errorMessage"
            class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {{ errorMessage }}
          </p>

          <button
            type="submit"
            :disabled="!configured || !password || submitting"
            class="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
            <template v-else>
              <span>登录进入工作台</span>
              <ArrowRight class="h-4 w-4" />
            </template>
          </button>
        </form>
      </div>
    </div>
  </div>
</template>
