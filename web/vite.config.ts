import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const API = process.env.ONWARD_API ?? 'http://localhost:8790'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },
  server: {
    proxy: {
      '/api': { target: API, changeOrigin: true },
      '/ws': { target: API.replace(/^http/, 'ws'), ws: true },
    },
  },
})
