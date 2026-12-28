import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',  // build works from any folder / host
  plugins: [tailwindcss()],
  server: { host: true, port: 5173 },  // host: true -> reachable from a phone on the same wifi
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
