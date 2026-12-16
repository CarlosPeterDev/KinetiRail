import { defineConfig } from 'vite';

// Relative base so the same build works on GitHub Pages sub-paths,
// any static host, and inside a Capacitor WebView.
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
