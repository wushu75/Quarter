/** Writes the rendered page into dist/index.html, so it paints before any JavaScript runs. */
import { readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('../dist/index.html', import.meta.url));
const ssr = new URL('../.ssr/', import.meta.url);
const { render } = await import(new URL('prerender.js', ssr).href);

const slot = '<div id="root"></div>';
const html = await readFile(file, 'utf8');
if (!html.includes(slot)) throw new Error(`${slot} not found in dist/index.html`);
await writeFile(file, html.replace(slot, () => `<div id="root">${render()}</div>`));
await rm(ssr, { recursive: true });
console.log('Prerendered dist/index.html');
