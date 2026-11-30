import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { seoPages } from './scripts/seo-pages.ts';
import { testTiles } from './tests/browser/test-tiles/plugin.ts';

// Solo el build de pruebas (`--mode browser`, a `dist-browser/`) publica la tesela local (D-T13 (002)).
// Solo el build de producción escribe las páginas estáticas de la documentación y `sitemap.xml` (`scripts/seo-pages.ts`).
export default defineConfig(({ mode }) => ({
  plugins: mode === 'browser' ? [react(), testTiles()] : mode === 'production' ? [react(), seoPages()] : [react()],
}));
