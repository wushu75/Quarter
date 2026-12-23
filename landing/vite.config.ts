import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import { APP_URL, SITE_URL } from './src/config.ts';

/** Lets index.html, robots.txt and sitemap.xml take their URLs from src/config.ts. */
const siteUrl: Plugin = {
  name: 'site-url',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replaceAll('__SITE_URL__', SITE_URL).replaceAll('__APP_URL__', APP_URL),
  },
  generateBundle() {
    if (this.environment.name !== 'client') return;
    this.emitFile({
      type: 'asset',
      fileName: 'robots.txt',
      source: `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`,
    });
    this.emitFile({
      type: 'asset',
      fileName: 'sitemap.xml',
      source: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE_URL}/</loc></url>
</urlset>
`,
    });
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), siteUrl],
  // The demos run the game's own code, one folder up.
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2022' },
});
