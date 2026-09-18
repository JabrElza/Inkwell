import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // relative base so built asset URLs work when deployed under any subpath (e.g. /CSE442/2026-Fall/cse-442e/)
  base: './',
  plugins: [react()],
})
