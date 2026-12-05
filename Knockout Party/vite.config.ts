import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative paths so the build works from Games/Knockout Party/dist/
  server: { open: true },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2022',
    chunkSizeWarningLimit: 6000,
  },
});
