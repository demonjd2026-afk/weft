import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const root = import.meta.dirname;

export default defineConfig({
  root,
  plugins: [react()],
  server: { middlewareMode: true },
  build: { outDir: path.resolve(root, './dist'), emptyOutDir: true, chunkSizeWarningLimit: 1_000 },
});
