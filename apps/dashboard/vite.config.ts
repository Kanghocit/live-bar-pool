import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command }) => ({
  plugins: [react()],
  base: command === 'build' ? '/dashboard/' : '/',
  server: {
    host: '127.0.0.1',
    port: 5174,
    proxy: {
      '/api': 'http://127.0.0.1:3300',
      '/adapter': {
        target: 'http://127.0.0.1:3101',
        rewrite: (p) => p.replace(/^\/adapter/, ''),
      },
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 5174,
  },
}));
