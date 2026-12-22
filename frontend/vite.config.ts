import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { rollupOptions: { input: ['index.html', 'workspace.html', 'auth.html', 'landing.html', 'verified.html'] } },
})