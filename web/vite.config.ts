import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The dev server proxies /api to the Go backend, so the browser only ever talks
// to one origin (http://localhost:5173). No CORS, no absolute URLs in the app,
// and the same code works in production where Go serves the built files.
export default defineConfig({
  // GitHub Pages serves a project site from /<repo>/, so the hosted build needs
  // a base path. Local dev and the Go binary both stay at "/".
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    // Any hostname is accepted so a sandbox/preview URL works as well as
    // localhost. In production this dev server is not used at all.
    allowedHosts: true,
    proxy: {
      '/api': {
        target: process.env.VITE_API_TARGET ?? 'http://127.0.0.1:8787',
        changeOrigin: false,
        secure: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
})
