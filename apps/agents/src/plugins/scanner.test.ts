import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createAgentPluginDescriptor } from './manifest.ts'
import { __resetScannerWarnings, scanPlugins } from './scanner.ts'

const writePlugin = async (root: string, id: string): Promise<void> => {
  const dir = join(root, id)
  await mkdir(dir)
  await writeFile(join(dir, 'plugin.json'), JSON.stringify({
    descriptor: createAgentPluginDescriptor({
      id,
      version: '1.0.0',
      name: id,
      description: `Test plugin ${id}`,
      contributions: [{ kind: 'tool' }],
    }),
    wikis: [],
    uiExtensions: [],
  }))
}

describe('scanPlugins', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'plugins-scanner-'))
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('returns [] when root is missing or empty', async () => {
    expect(await scanPlugins(join(root, 'nope'))).toEqual([])
    expect(await scanPlugins(root)).toEqual([])
  })

  it('finds only plugins with strict manifests and canonical directory ids', async () => {
    await writePlugin(root, 'atc')
    await writePlugin(root, 'driving')

    const plugins = await scanPlugins(root)
    expect(plugins.map(plugin => plugin.id)).toEqual(['atc', 'driving'])
    expect(plugins[0]?.manifest.descriptor.name).toBe('atc')
  })

  it('skips hidden directories and files at the root', async () => {
    await mkdir(join(root, '.git'))
    await mkdir(join(root, '_scratch'))
    await writeFile(join(root, 'not-a-plugin.txt'), 'x')
    await writePlugin(root, 'real')

    expect((await scanPlugins(root)).map(plugin => plugin.id)).toEqual(['real'])
  })

  it('fails visibly for a missing manifest or a directory/id mismatch', async () => {
    await mkdir(join(root, 'missing'))
    await expect(scanPlugins(root)).rejects.toThrow('required plugin manifest')
    await rm(join(root, 'missing'), { recursive: true, force: true })

    const wrongDir = join(root, 'wrong')
    await mkdir(wrongDir)
    await writeFile(join(wrongDir, 'plugin.json'), JSON.stringify({
      descriptor: createAgentPluginDescriptor({
        id: 'actual', version: '1.0.0', name: 'Actual', description: 'Test plugin actual', contributions: [{ kind: 'tool' }],
      }),
      wikis: [],
      uiExtensions: [],
    }))
    await expect(scanPlugins(root)).rejects.toThrow('must match plugin directory name')
  })

  it('orphan .prev warning fires once per path across many scans', async () => {
    __resetScannerWarnings()
    await mkdir(join(root, 'site-survey.prev'))
    await writePlugin(root, 'site-survey')

    let warnings = 0
    const origWarn = console.warn
    console.warn = (msg: unknown) => {
      if (typeof msg === 'string' && msg.includes('orphan rollback snapshot')) warnings++
    }
    try {
      await scanPlugins(root)
      await scanPlugins(root)
      await scanPlugins(root)
      expect(warnings).toBe(1)
    } finally {
      console.warn = origWarn
      __resetScannerWarnings()
    }
  })
})
