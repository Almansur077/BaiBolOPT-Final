import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react({
    jsxRuntime: 'automatic',
  })],
  resolve: {
    dedupe: ['react', 'react-dom', 'react-router-dom'],
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
    include: ['react', 'react-dom', 'react-router-dom'],
    esbuildOptions: {
      define: {
        global: 'globalThis',
      },
    },
    commonjsOptions: {
      include: [/jsbarcode/, /node_modules/],
      transformMixedEsModules: true,
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // В продакшене всегда относительные URL для API (иначе на сервере будет "Not allowed to request resource" из-за localhost)
    define: mode === 'production' ? { 'import.meta.env.VITE_API_URL': JSON.stringify('') } : undefined,
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'excel-vendor': ['exceljs'],
          'icons-vendor': ['lucide-react'],
        },
      },
    },
    chunkSizeWarningLimit: 1000,
    minify: 'esbuild',
    copyPublicDir: true,
  },
  publicDir: 'public-frontend', // Static files for frontend (templates, images, etc.)
  server: {
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    },
    hmr: {
      overlay: true,
    },
  },
}));
