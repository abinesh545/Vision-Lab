import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';

// BASE_PATH lets the same build run at '/', '/<repo>/' (GitHub Pages) or any sub-path.
// The app uses hash routing, so a relative base ('./') also works from any folder.
const base = process.env.BASE_PATH ?? './';

export default defineConfig(({ mode }) => {
  // `npm run build:standalone` → one self-contained HTML file that opens by double-click (file://).
  const standalone = mode === 'standalone';
  return {
  base: standalone ? './' : base,
  define: { 'import.meta.env.VITE_STANDALONE': JSON.stringify(standalone) },
  plugins: [
    react(),
    tailwindcss(),
    ...(standalone ? [viteSingleFile({ removeViteModuleLoader: true })] : []),
    VitePWA({
      disable: standalone,
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'VisionLab — Machine Vision Engineering',
        short_name: 'VisionLab',
        description: 'From photons to pixels, intelligence and industrial integration.',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,woff,ttf}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    }),
  ],
  build: standalone
    ? { outDir: 'standalone', assetsInlineLimit: 100_000_000, cssCodeSplit: false, chunkSizeWarningLimit: 10_000 }
    : {
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules/katex')) return 'katex';
          if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-')) return 'charts';
          if (id.includes('/src/content/chapters/')) return 'content';
          if (id.includes('node_modules/react-markdown') || id.includes('node_modules/micromark') || id.includes('node_modules/mdast') || id.includes('node_modules/remark') || id.includes('node_modules/rehype') || id.includes('node_modules/hast') || id.includes('node_modules/unified')) return 'markdown';
          return undefined;
        },
      },
    },
  },
  worker: { format: 'es' },
  };
});
