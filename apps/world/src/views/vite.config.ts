import { svelte } from '@sveltejs/vite-plugin-svelte'
import { readdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const here = fileURLToPath(new URL('.', import.meta.url))
/** Each folder with a page of its own is a view, found by its name: no list says which there are. */
const pages = readdirSync(here, { withFileTypes: true }).filter(entry => entry.isDirectory() && existsSync(`${here}${entry.name}/index.html`)).map(entry => entry.name)

export default defineConfig({
  root: here,
  // The files of a page are named from where the page lies, so it can be served under any address.
  base: './',
  plugins: [svelte()],
  build: { outDir: 'dist', emptyOutDir: true, rollupOptions: { input: Object.fromEntries(pages.map(name => [name, `${here}${name}/index.html`])) } },
})
