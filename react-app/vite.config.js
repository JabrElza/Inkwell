import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // relative base so built asset URLs work when deployed under any subpath
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    // Forward backend/*.php calls from `npm run dev` to the PHP backend running in Docker.
    proxy: {
      '/backend': 'http://localhost:8080',
      '/uploads': 'http://localhost:8080',
    },
  },
})
