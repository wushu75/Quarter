import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import { SITE_URL } from './src/config.ts';

/** Lets index.html take its canonical and social URLs from src/config.ts. */
const siteUrl: Plugin = {
  name: 'site-url',
  transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('__SITE_URL__', SITE_URL) },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), siteUrl],
  // The demos run the game's own code, one folder up.
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2022' },
});
