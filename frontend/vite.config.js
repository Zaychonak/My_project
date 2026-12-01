import { defineConfig } from 'vite';
export default defineConfig({
  base: '/static/registration/',
  server: { proxy: { '/chat/': 'http://127.0.0.1:8000', '/profile': 'http://127.0.0.1:8000', '/register/': 'http://127.0.0.1:8000' } },
  build: {
    outDir: '../accounts/static/registration',
    emptyOutDir: true,
    rollupOptions: { input: 'src/main.tsx', output: { entryFileNames: 'app.js', assetFileNames: a => a.name?.endsWith('.css') ? 'app.css' : 'assets/[name]-[hash][extname]' } }
  }
});
