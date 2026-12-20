import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createAgentPackDescriptor,
  parsePackManifest,
  readManifest,
} from './manifest.ts'

const validManifest = (overrides: Record<string, unknown> = {}) => ({
  descriptor: createAgentPackDescriptor({
    id: 'atc',
    version: '1.2.3',
    name: 'ATC Pack',
    description: 'Air traffic control bundle',
    contributions: [{ kind: 'tool' }],
  }),
  wikis: [],
  uiExtensions: [],
  ...overrides,
})

describe('Agent Pack manifest', () => {
  let dir: string

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'packs-manifest-'))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('requires pack.json', async () => {
    await expect(readManifest(dir)).rejects.toMatchObject({ name: 'PackManifestError' })
  })

  it('parses the shared descriptor envelope and application metadata', async () => {
    const manifest = validManifest()
    await writeFile(join(dir, 'pack.json'), JSON.stringify(manifest))
    expect(await readManifest(dir)).toEqual(manifest)
  })

  it('rejects invalid JSON, unknown fields, and partial descriptors', async () => {
    await writeFile(join(dir, 'pack.json'), '{not json')
    await expect(readManifest(dir)).rejects.toThrow('invalid JSON')

    expect(() => parsePackManifest({ ...validManifest(), legacyName: 'atc' })).toThrow('Unrecognized key')
    expect(() => parsePackManifest({ descriptor: { id: 'atc' } })).toThrow()
    const base = validManifest()
    const { description: _description, ...withoutDescription } = base.descriptor
    expect(() => parsePackManifest({ ...base, descriptor: withoutDescription })).toThrow('require a discovery description')
  })

  it('rejects Packs for other Modules and incompatible contract versions', () => {
    const base = validManifest()
    expect(() => parsePackManifest({
      ...base,
      descriptor: { ...base.descriptor, moduleId: 'world' },
    })).toThrow('moduleId is agents')
    expect(() => parsePackManifest({
      ...base,
      descriptor: { ...base.descriptor, platformVersionRange: '^2.0.0' },
    })).toThrow('unsupported platform version range')
  })

  it('validates wiki metadata as an atomic contribution', () => {
    const descriptor = createAgentPackDescriptor({
      id: 'procedures',
      version: '1.0.0',
      name: 'Procedures',
      description: 'Procedure tools and references.',
      contributions: [{ kind: 'wiki' }],
    })
    const manifest = parsePackManifest({
      descriptor,
      wikis: [{ name: 'Procedures', url: 'https://example.com/wiki' }],
      uiExtensions: [],
    })
    expect(manifest.wikis[0]?.name).toBe('Procedures')
    expect(() => parsePackManifest({ descriptor, uiExtensions: [], wikis: [
      { name: 'First', url: 'https://example.com/wiki' }, { name: 'Second', url: 'https://example.com/wiki' },
    ] })).toThrow('duplicate wiki URL')
    expect(() => parsePackManifest({ descriptor, wikis: [], uiExtensions: [] })).toThrow('both be present')
    expect(() => parsePackManifest({
      descriptor,
      wikis: [{ name: 'Unsafe', url: 'file:///etc/passwd' }],
      uiExtensions: [],
    })).toThrow('must use http or https')
  })

  it('requires UI extension metadata and contribution ids to match exactly', () => {
    const descriptor = createAgentPackDescriptor({
      id: 'field-notes',
      version: '1.0.0',
      name: 'Field notes',
      description: 'Notes taken in the field.',
      contributions: [{ kind: 'ui-extension', id: 'field-notes' }],
    })
    expect(parsePackManifest({ descriptor, uiExtensions: ['field-notes'], wikis: [] }).uiExtensions).toEqual(['field-notes'])
    expect(() => parsePackManifest({ descriptor, uiExtensions: [], wikis: [] })).toThrow('exactly match')
  })
})
