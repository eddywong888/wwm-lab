import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/apps/voyage-1540/',
  build: { outDir: '../../dist/apps/voyage-1540', emptyOutDir: true },
})
