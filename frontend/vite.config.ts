import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // The UI calls the API on its own origin under /api and the dev server
    // forwards it to the backend, so no CORS setup or second origin is
    // needed in development.
    proxy: {
      '/api': {
        target: process.env.LOOPIFY_API_URL ?? 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
