import { defineConfig } from 'vite';
// Relative paths, so the build works from any folder or static host.
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 900 }, server: { host: true, proxy: { '/api': { target: 'http://localhost:8787', ws: true } } } });
