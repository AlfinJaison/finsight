import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In Docker, nginx serves the build and proxies /api and /ai.
// For `npm run dev`, Vite proxies to services running on localhost.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': process.env.VITE_API_PROXY ?? 'http://localhost:4000',
      '/ai': process.env.VITE_AI_PROXY ?? 'http://localhost:5000',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    css: false,
  },
});
