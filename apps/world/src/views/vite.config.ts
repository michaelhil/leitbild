import { svelte } from '@sveltejs/vite-plugin-svelte'
import { readdirSync, existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { notoSansSubset } from '../ui/embed/noto-sans-font.ts'
import { openBridgeLicenceNotice, type OpenBridgePackage } from '../ui/embed/openbridge-notice.ts'

const here = fileURLToPath(new URL('.', import.meta.url))
/** Each folder with a page of its own is a view, found by its name: no list says which there are. */
const pages = readdirSync(here, { withFileTypes: true }).filter(entry => entry.isDirectory() && existsSync(`${here}${entry.name}/index.html`)).map(entry => entry.name)
/** The packages of symbols that the page of a display draws with, at the versions installed: every file with code of theirs says their licence. */
const symbols = ['@oicl/openbridge-webcomponents', '@oicl/connector-diagram'].map((name): OpenBridgePackage => {
  const { version } = JSON.parse(readFileSync(new URL(`../../node_modules/${name}/package.json`, import.meta.url), 'utf8')) as { readonly version: string }
  return { name, version }
})

export default defineConfig({
  root: here,
  // The files of a page are named from where the page lies, so it can be served under any address.
  base: './',
  plugins: [svelte(), notoSansSubset(), openBridgeLicenceNotice(symbols)],
  build: { outDir: 'dist', emptyOutDir: true, rollupOptions: { input: Object.fromEntries(pages.map(name => [name, `${here}${name}/index.html`])) } },
})
