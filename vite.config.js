import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',                       // build radi iz bilo kog foldera / hostinga
  plugins: [tailwindcss()],
  server: { host: true, port: 5173 },   // host:true -> dostupno i sa telefona na istoj wifi mreži
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
