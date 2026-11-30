import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:3300',
      '/ws': {
        target: 'ws://127.0.0.1:3300',
        ws: true,
      },
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 5173,
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
  },
});
