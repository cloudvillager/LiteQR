import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vue-vendor': ['vue', 'lucide-vue-next'],
          'code-vendor': ['qrcode', 'jsbarcode'],
          'verify-vendor': ['jsqr', '@zxing/library'],
          'zip-vendor': ['jszip'],
        },
      },
    },
  },
})
