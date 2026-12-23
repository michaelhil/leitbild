import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const uiRoot = join(import.meta.dir, '..', 'src', 'ui')
// Another folder may be named: the test of this build must not take away the bundle others read meanwhile.
const outdir = process.argv[2] ? resolve(process.argv[2]) : join(uiRoot, 'dist')

await rm(outdir, { recursive: true, force: true })
await mkdir(outdir, { recursive: true })

const result = await Bun.build({
  entrypoints: [join(uiRoot, 'modules', 'app.ts'), join(uiRoot, 'modules', 'engineering.ts')],
  outdir,
  target: 'browser',
  format: 'esm',
  minify: true,
  // Bun 1.4.0 on Windows overlooks a package's list of files with side effects and drops them: d3-transition lost the methods it adds,
  // which Mermaid calls. So no such list is read, on any machine: the diagram parts grow by 60 KB packed, the page's start by nothing.
  ignoreDCEAnnotations: true,
  splitting: true,
  naming: { entry: '[name].js', chunk: 'chunk-[hash].js', asset: 'asset-[name]-[hash].[ext]' },
})

if (!result.success) {
  for (const log of result.logs) console.error(log)
  process.exit(1)
}

for (const name of ['app.js', 'engineering.js']) {
  if (!result.outputs.some(output => output.kind === 'entry-point' && output.path === join(outdir, name))) throw new Error(`Agents UI build did not produce ${name}`)
}

const sourceHtml = await readFile(join(uiRoot, 'index.html'), 'utf8')
await writeFile(join(outdir, 'index.html'), sourceHtml)
for (const name of ['engineering.html', 'engineering.css']) await writeFile(join(outdir, name), await readFile(join(uiRoot, name), 'utf8'))
