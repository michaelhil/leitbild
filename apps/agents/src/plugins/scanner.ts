// Scanner — list every installed plugin under a root directory. Each immediate
// subdirectory is treated as a plugin; hidden and underscore-prefixed names are
// skipped (matches skill-loader convention). Missing root resolves to [].

import type { Plugin } from './types.ts'
import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { readManifest } from './manifest.ts'

// scanPlugins feeds the deployment Agent plugin Catalog during boot and plugin
// lifecycle changes, plus contribution loaders such as geodata. Without
// dedup, an orphan .prev sibling would emit
// the warning once per call — flooding logs after a single crashed update.
// Module-level Set lives for the process lifetime; bounded by operator's
// failed updates.
const warnedOrphanPaths = new Set<string>()
// Test seam — clear between tests so warn-once assertions don't leak.
export const __resetScannerWarnings = (): void => { warnedOrphanPaths.clear() }

export const scanPlugins = async (rootDir: string): Promise<ReadonlyArray<Plugin>> => {
  try {
    const s = await stat(rootDir)
    if (!s.isDirectory()) return []
  } catch {
    return []
  }

  const entries = (await readdir(rootDir)).sort((left, right) => left.localeCompare(right))
  const plugins: Plugin[] = []

  for (const entry of entries) {
    // Orphan rollback snapshots from a crashed update_plugin. Scanner skips
    // them (they're not plugins) but surfaces a warning so the operator can
    // inspect + remove. update_plugin also refuses to run when one exists.
    // Warn-once per path so subsequent scans don't flood the logs.
    if (entry.endsWith('.prev')) {
      const fullPath = join(rootDir, entry)
      if (!warnedOrphanPaths.has(fullPath)) {
        warnedOrphanPaths.add(fullPath)
        console.warn(`[plugins] orphan rollback snapshot: ${fullPath} — a previous update_plugin crashed before cleanup. Inspect and remove manually.`)
      }
      continue
    }
    if (entry.startsWith('.') || entry.startsWith('_')) continue
    const dirPath = join(rootDir, entry)
    try {
      const s = await stat(dirPath)
      if (!s.isDirectory()) continue
    } catch { continue }

    const manifest = await readManifest(dirPath)
    const id = manifest.descriptor.id
    if (entry !== id) {
      throw new Error(`${join(dirPath, 'plugin.json')}: descriptor.id ${id} must match plugin directory name ${entry}`)
    }
    plugins.push({ id, dirPath, manifest })
  }

  return plugins
}

// Helper for sub-system loaders that want a flat list of plugin subdirs of a
// given kind (scripts/, geodata/, wikis/). Returns one entry per existing
// subdir — plugins that don't ship that subdir are silently omitted.
export const scanPluginSubdirs = async (
  rootDir: string,
  subdir: 'scripts' | 'geodata' | 'wikis',
): Promise<ReadonlyArray<{ readonly plugin: string; readonly dir: string }>> => {
  const plugins = await scanPlugins(rootDir)
  const out: Array<{ plugin: string; dir: string }> = []
  for (const p of plugins) {
    const candidate = join(p.dirPath, subdir)
    try {
      const s = await stat(candidate)
      if (s.isDirectory()) out.push({ plugin: p.id, dir: candidate })
    } catch { /* no such subdir — fine, plugins choose what to ship */ }
  }
  return out
}
