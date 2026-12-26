import { afterEach, expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPlanningServer } from './server.ts'

const folders: string[] = []
afterEach(async () => { for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true }) })

test('the built page\'s files are served, on Windows too, and nothing beside them', async () => {
  const dist = await mkdtemp(join(tmpdir(), 'planning-ui-'))
  folders.push(dist)
  await mkdir(join(dist, 'assets', 'planning'), { recursive: true })
  await Bun.write(join(dist, 'assets', 'planning', 'index.js'), 'export {}')
  await Bun.write(join(dist, 'assets', 'secret.js'), 'no')
  // Only the static files are asked for here: neither the operations nor the store is reached.
  const unused = {} as never
  const server = createPlanningServer({ operations: unused, definitions: unused, store: unused, port: 0, uiDistPath: dist })
  try {
    const file = await fetch(new URL('/assets/planning/index.js', server.url))
    expect(file.status).toBe(200)
    expect(file.headers.get('content-type')).toContain('application/javascript')
    expect(await file.text()).toBe('export {}')
    expect((await fetch(new URL('/assets/planning/missing.js', server.url))).status).toBe(404)
    // An encoded backslash is no way out of the folder.
    expect((await fetch(new URL('/assets/planning/..%5csecret.js', server.url))).status).not.toBe(200)
  } finally { await server.stop(true) }
})
