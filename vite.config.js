import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fakeWorkerPlugin } from './dev/fake-worker.js'

export default defineConfig({
  plugins: [react(), fakeWorkerPlugin()],
  base: '/insta-builder/',
  test: { include: ['tests/unit/**/*.test.js'] },
})
