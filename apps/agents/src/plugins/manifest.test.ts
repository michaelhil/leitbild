import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createAgentPluginDescriptor,
  parsePluginManifest,
  readManifest,
} from './manifest.ts'

const validManifest = (overrides: Record<string, unknown> = {}) => ({
  descriptor: createAgentPluginDescriptor({
    id: 'atc',
    version: '1.2.3',
    name: 'ATC plugin',
    description: 'Air traffic control bundle',
    contributions: [{ kind: 'tool' }],
  }),
  wikis: [],
  uiExtensions: [],
  ...overrides,
})

describe('Agent plugin manifest', () => {
  let dir: string

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'plugins-manifest-'))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('requires plugin.json', async () => {
    await expect(readManifest(dir)).rejects.toMatchObject({ name: 'PluginManifestError' })
  })

  it('parses the shared descriptor envelope and application metadata', async () => {
    const manifest = validManifest()
    await writeFile(join(dir, 'plugin.json'), JSON.stringify(manifest))
    expect(await readManifest(dir)).toEqual(manifest)
  })

  it('rejects invalid JSON, unknown fields, and partial descriptors', async () => {
    await writeFile(join(dir, 'plugin.json'), '{not json')
    await expect(readManifest(dir)).rejects.toThrow('invalid JSON')

    expect(() => parsePluginManifest({ ...validManifest(), legacyName: 'atc' })).toThrow('Unrecognized key')
    expect(() => parsePluginManifest({ descriptor: { id: 'atc' } })).toThrow()
    const base = validManifest()
    const { description: _description, ...withoutDescription } = base.descriptor
    expect(() => parsePluginManifest({ ...base, descriptor: withoutDescription })).toThrow('require a discovery description')
  })

  it('rejects plugins for other Modules and incompatible contract versions', () => {
    const base = validManifest()
    expect(() => parsePluginManifest({
      ...base,
      descriptor: { ...base.descriptor, moduleId: 'world' },
    })).toThrow('moduleId is agents')
    expect(() => parsePluginManifest({
      ...base,
      descriptor: { ...base.descriptor, platformVersionRange: '^2.0.0' },
    })).toThrow('unsupported platform version range')
  })

  it('validates wiki metadata as an atomic contribution', () => {
    const descriptor = createAgentPluginDescriptor({
      id: 'procedures',
      version: '1.0.0',
      name: 'Procedures',
      description: 'Procedure tools and references.',
      contributions: [{ kind: 'wiki' }],
    })
    const manifest = parsePluginManifest({
      descriptor,
      wikis: [{ name: 'Procedures', url: 'https://example.com/wiki' }],
      uiExtensions: [],
    })
    expect(manifest.wikis[0]?.name).toBe('Procedures')
    expect(() => parsePluginManifest({ descriptor, uiExtensions: [], wikis: [
      { name: 'First', url: 'https://example.com/wiki' }, { name: 'Second', url: 'https://example.com/wiki' },
    ] })).toThrow('duplicate wiki URL')
    expect(() => parsePluginManifest({ descriptor, wikis: [], uiExtensions: [] })).toThrow('both be present')
    expect(() => parsePluginManifest({
      descriptor,
      wikis: [{ name: 'Unsafe', url: 'file:///etc/passwd' }],
      uiExtensions: [],
    })).toThrow('must use http or https')
  })

  it('requires UI extension metadata and contribution ids to match exactly', () => {
    const descriptor = createAgentPluginDescriptor({
      id: 'field-notes',
      version: '1.0.0',
      name: 'Field notes',
      description: 'Notes taken in the field.',
      contributions: [{ kind: 'ui-extension', id: 'field-notes' }],
    })
    expect(parsePluginManifest({ descriptor, uiExtensions: ['field-notes'], wikis: [] }).uiExtensions).toEqual(['field-notes'])
    expect(() => parsePluginManifest({ descriptor, uiExtensions: [], wikis: [] })).toThrow('exactly match')
  })
})
