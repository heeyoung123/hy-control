import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // 로컬 개발: api 를 SSH 터널(localhost:9000)로 붙이거나 로컬에서 띄운 api 로
  server: { proxy: { '/api': 'http://127.0.0.1:9000' } },
});
