import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // relative base so built asset URLs work when deployed under any subpath (e.g. /CSE442/2026-Fall/cse-442e/)
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    // `npm run dev` sends backend/*.php calls to the deployed aptitude backend (and therefore its database).
    proxy: {
      '/backend': {
        target: 'https://aptitude.cse.buffalo.edu',
        changeOrigin: true,
        rewrite: (path) => `/CSE442/2026-Fall/cse-442e${path}`,
        cookieDomainRewrite: '',
        cookiePathRewrite: '/',
      },
    },
  },
  server: {
    // Forward backend/*.php calls from `npm run dev` to the PHP backend (and its database) on aptitude.
    proxy: {
      '/backend': {
        target: 'https://aptitude.cse.buffalo.edu',
        changeOrigin: true,
        secure: true,
        rewrite: (path) => `/CSE442/2026-Fall/cse-442e${path}`,
        cookieDomainRewrite: 'localhost',
        cookiePathRewrite: '/',
      },
    },
  },
})

