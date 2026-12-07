import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// `--mode preview` swaps @forge/bridge for an in-browser mock that runs the real
// service code against fake Jira data, so the UI can be reviewed without a site.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react()],
  resolve: mode === 'preview' ? { alias: { '@forge/bridge': fileURLToPath(new URL('./preview/mockBridge.js', import.meta.url)) } } : {},
  build: { outDir: 'dist', assetsInlineLimit: 0 },
}));
