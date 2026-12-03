import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://127.0.0.1:3001' } },
  build: {
    rollupOptions: {
      input: Object.fromEntries(['index', 'search', 'property', 'services', 'about', 'manage', 'properties', 'enquiries', 'requirements', 'service-requests', 'add-property'].map(name => [name, fileURLToPath(new URL(`./${name}.html`, import.meta.url))]))
    }
  }
});
