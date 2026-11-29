import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: '/apps/last-card/',
  build: {
    outDir: '../../dist/apps/last-card',
    emptyOutDir: true,
  },
})
