// ============================================================================
// Agent plugin Manager — install / update / uninstall plugins from GitHub.
//
// A plugin is a git-cloned directory under ~/.leitbild/plugins/<pluginId>/ with a
// required strict plugin.json plus declared contribution directories. descriptor.id
// is canonical and must match the directory; it prefixes registered tools and
// skills to eliminate cross-plugin name collisions.
//
// Canonical plugin id resolution has one source of truth: plugin.json descriptor.id.
//
// install_plugin source forms:
//   - bare name `X`     → resolved against the registry (see registry.ts).
//                         No more "default org" guess — if X isn't in the
//                         registry, the call errors out.
//   - "user/repo"       → github.com/user/repo.git
//   - full URL          → cloned as-is (https://, ssh, file://, ...)
//
// Install flow: clone to a temp dir, read the manifest, resolve the canonical
// pluginId, then move the temp dir to the final path. This means the FINAL
// directory name always matches the canonical pluginId — so scanner-derived
// basename == registered tool/skill prefix == registry name. One source of
// truth, no prefix-stripping shims downstream.
//
// All shell-outs go through `Bun.$` tagged-template form so arguments are
// quoted correctly — never string-concatenated.
// ============================================================================

import type { ToolRegistry } from '../core/types/tool.ts'
import type { SkillStore } from '../skills/loader.ts'
import { loadPlugin } from './loader.ts'
import { readManifest } from './manifest.ts'
import { scanPlugins } from './scanner.ts'
import { resolvePluginLoadOrder } from './catalog.ts'
import { invalidateRegistryCache } from './registry.ts'
import { formatShellError } from '../core/redact.ts'
import { getBundledPlugin } from './bundled.ts'
import { createSerialiseChain, type SerialiseChain } from '../core/serialise-chain.ts'
import { stat, mkdtemp, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { $ } from 'bun'
import type { PluginManifest } from './types.ts'
import type { AgentPluginCatalog } from './agent-plugin-catalog.ts'

// Plugin ids are directory names and use the same safe token grammar.
const VALID_PLUGIN_ID = /^[a-zA-Z0-9_-]+$/
const stripPluginPrefix = (value: string): string => value.replace(/^leitbild-plugin-/, '')

// B2: per-plugin serialisation. Concurrent install/update/uninstall on
// the SAME pluginId would otherwise race on `<ns>.prev`, the rename slot,
// and the registry teardown order. Different plugins install in
// parallel — chains are independent.
//
// Map cleanup happens on successful uninstall (delete the entry once the
// plugin is gone). Without that, every install/uninstall cycle leaks an
// entry. Test-seam reset clears the map.
const pluginChains = new Map<string, SerialiseChain>()
const chainFor = (ns: string): SerialiseChain => {
  let c = pluginChains.get(ns)
  if (!c) { c = createSerialiseChain(); pluginChains.set(ns, c) }
  return c
}
export const __resetPluginChains = (): void => { pluginChains.clear() }

type RefreshAllFn = () => Promise<void>

// Callback the host wires up to broadcast a system note to every
// room with AI agents whenever a plugin's tools change. Without this, an
// agent that previously logged "tool unavailable" before a fix went in keeps
// its polluted chat history and pattern-matches against it on next turn,
// even though the tool now exists. The system note in-history breaks the
// pattern.
export type NotifyPluginsChanged = (info: {
  readonly action: 'installed' | 'updated' | 'uninstalled'
  readonly pluginId: string
  readonly tools: ReadonlyArray<string>
  readonly skills: ReadonlyArray<string>
}) => void

export interface PluginManagerResult {
  readonly success: boolean
  readonly data?: unknown
  readonly error?: string
}

export interface PluginManager {
  readonly install: (source: string) => Promise<PluginManagerResult>
  readonly update: (pluginId: string) => Promise<PluginManagerResult>
  readonly uninstall: (pluginId: string) => Promise<PluginManagerResult>
  readonly list: () => Promise<PluginManagerResult>
  readonly listAvailable: () => Promise<PluginManagerResult>
}

export interface PluginManagerDeps {
  readonly mutationsEnabled: boolean
  readonly pluginsDir: string
  readonly toolRegistry: ToolRegistry
  readonly skillStore: SkillStore
  readonly catalog: AgentPluginCatalog
  readonly refreshAllAgentTools: RefreshAllFn
  readonly notifyPluginsChanged: NotifyPluginsChanged
  // Removes the plugin from the plugins of open Rooms and queues the same mutation
  // for unloaded Workspace snapshots before runtime contributions disappear.
  readonly scrubActivePlugins: (pluginId: string) =>
    Promise<ReadonlyArray<{ roomId: string; activePlugins: ReadonlyArray<string> }>>
    | ReadonlyArray<{ roomId: string; activePlugins: ReadonlyArray<string> }>
  // Re-scan <plugin>/geodata/*.geojson after lifecycle changes.
  readonly refreshPluginGeodata: () => Promise<void>
  // Shared Script catalog refresh. Plugin scripts are Deployment
  // contributions, while active Script runs remain per Workspace.
  readonly refreshPluginScripts: () => Promise<void>
}

const refreshPluginCatalogs = async (deps: PluginManagerDeps): Promise<void> => {
  const refreshers = [deps.refreshPluginGeodata, deps.refreshPluginScripts]
  const results = await Promise.allSettled(refreshers.map(refresh => refresh()))
  const failures = results.flatMap(result => result.status === 'rejected' ? [result.reason] : [])
  if (failures.length > 0) {
    throw new AggregateError(failures, 'One or more plugin contribution catalogs failed to refresh')
  }
}

// --- URL resolution ---
//
// resolveSource handles URL + user/repo forms. Bare names are resolved
// separately via the registry — see resolveBareName below. Splitting the two
// keeps URL parsing synchronous (no I/O) and forces the bare-name path to
// surface a clear error when the registry has no match.

interface ResolvedUrl {
  readonly url: string
  readonly sourceLabel: string   // basename used as the install fallback
}

const basenameFromUrl = (url: string): string => {
  const withoutGit = url.replace(/\.git\/?$/, '').replace(/\/+$/, '')
  const parts = withoutGit.split('/').filter(Boolean)
  return parts[parts.length - 1] ?? ''
}

const resolveSource = (source: string): ResolvedUrl | { error: string } => {
  const s = source.trim()
  if (!s) return { error: 'source is required' }

  // Full URL (anything with a scheme or @ for ssh).
  if (/^(https?:|ssh:|git:|file:)/i.test(s) || s.includes('@')) {
    const base = basenameFromUrl(s)
    if (!base) return { error: `Cannot derive a name from URL "${s}" — pass an explicit \`name\`` }
    return { url: s, sourceLabel: base }
  }

  // user/repo shorthand.
  if (s.includes('/')) {
    const parts = s.split('/')
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      return { error: `Invalid shorthand "${s}" — expected "user/repo"` }
    }
    return { url: `https://github.com/${parts[0]}/${parts[1]}.git`, sourceLabel: parts[1] }
  }

  // Bare names are not handled here — see resolveBareName.
  return { error: `Bare-name resolution requires the registry; got "${s}". Use \`user/repo\` or a full URL, or call list_available_plugins to see what's available.` }
}

// Look up a bare name in the configured registry. Match by canonical name
// (registry already strips `leitbild-plugin-` from repo names, see registry.ts)
// OR by the full repo basename — both forms are accepted so an agent that
// remembers either spelling resolves the same plugin.
const resolveBareName = async (catalog: AgentPluginCatalog, bareName: string): Promise<ResolvedUrl | { error: string }> => {
  if (!VALID_PLUGIN_ID.test(bareName)) {
    return { error: `Invalid plugin name "${bareName}" — use letters, digits, underscores, hyphens` }
  }
  let available
  try {
    available = await catalog.listAvailable()
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err)
    return { error: `Could not consult plugin registry: ${reason}` }
  }
  const match = available.find(
    p => p.name === bareName || stripPluginPrefix(p.name) === bareName,
  )
  if (!match) {
    return { error: `No plugin named "${bareName}" in the registry. Configured sources: LEITBILD_PLUGIN_SOURCES env. Use \`user/repo\` or a full URL to install from elsewhere.` }
  }
  return { url: `${match.repoUrl}.git`, sourceLabel: stripPluginPrefix(match.name) }
}

const installPlugin = (deps: PluginManagerDeps) => async (rawSource: string): Promise<PluginManagerResult> => {
    if (!deps.mutationsEnabled) return { success: false, error: 'Plugin mutations are disabled for this deployment' }
    const source = rawSource.trim()
    if (!source) return { success: false, error: 'source is required' }

    // `core` is reserved for built-in functionality; leitbild-core is a
    // read-only audit mirror, not an installable plugin.
    if (/(^|[/:])leitbild-core(\.git)?\/?$/i.test(source)) {
      return {
        success: false,
        error: '"core" is reserved for built-in functionality and cannot be installed as a plugin. The leitbild-core mirror exists for audit only.',
      }
    }

    const isBareName =
      !source.includes('/') &&
      !/^(https?:|ssh:|git:|file:)/i.test(source) &&
      !source.includes('@')
    if (isBareName && source === 'core') {
      return {
        success: false,
        error: '"core" is reserved for built-in functionality and cannot be installed as a plugin.',
      }
    }
    const resolved = isBareName ? await resolveBareName(deps.catalog, source) : resolveSource(source)
    if ('error' in resolved) return { success: false, error: resolved.error }

    // Ensure parent exists, then clone into a *temp* dir under pluginsDir so
    // we can read the manifest BEFORE picking the final destination.
    await $`mkdir -p ${deps.pluginsDir}`.quiet().nothrow()
    let tempDir: string
    try {
      tempDir = await mkdtemp(join(deps.pluginsDir, '.tmp-install-'))
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err)
      return { success: false, error: `Could not create temp dir for install: ${reason}` }
    }

    // C2: log cleanup failures rather than swallow. tempDirs that fail to rm
    // accumulate under pluginsDir as `.tmp-install-XXXXXX` (scanPlugins skips
    // dotfiles, so they don't load as plugins but waste disk). Surface so an
    // operator notices.
    const cleanup = async () => {
      try { await rm(tempDir, { recursive: true, force: true }) }
      catch (err) { console.warn(`[plugins] failed to clean tempDir ${tempDir}:`, err) }
    }

    const clone = await $`git clone --config core.autocrlf=false --depth 1 ${resolved.url} ${tempDir}`.quiet().nothrow()
    if (clone.exitCode !== 0) {
      await cleanup()
      return { success: false, error: `git clone failed: ${formatShellError(clone, 'git clone')}` }
    }

    let manifest: PluginManifest
    try {
      manifest = await readManifest(tempDir)
    } catch (error) {
      await cleanup()
      return { success: false, error: error instanceof Error ? error.message : String(error) }
    }
    const pluginId = manifest.descriptor.id
    if (pluginId === 'core' || getBundledPlugin(pluginId) !== undefined) {
      await cleanup()
      return { success: false, error: `"${pluginId}" is reserved for built-in functionality and cannot be installed as a plugin` }
    }

    // B2: serialise the post-pluginId-resolution work for this pluginId.
    // Two concurrent installs of the same plugin can't interleave the
    // stat/rename/loadPlugin sequence; the second waits for the first to
    // complete and then either sees "already installed" or proceeds cleanly
    // if the first rolled back.
    const finalPath = join(deps.pluginsDir, pluginId)
    return chainFor(pluginId).run(async () => {
      try {
        const s = await stat(finalPath)
        if (s.isDirectory()) {
          await cleanup()
          return { success: false, error: `Plugin "${pluginId}" is already installed — use update_plugin to refresh or uninstall_plugin first` }
        }
      } catch { /* not present — proceed */ }

      try {
        await rename(tempDir, finalPath)
      } catch (err) {
        await cleanup()
        const reason = err instanceof Error ? err.message : String(err)
        return { success: false, error: `Could not move installed plugin into place: ${reason}` }
      }

      try {
        resolvePluginLoadOrder(await scanPlugins(deps.pluginsDir))
      } catch (error) {
        try { await rm(finalPath, { recursive: true, force: true }) } catch { /* cleanup failure is surfaced by the original error */ }
        return { success: false, error: error instanceof Error ? error.message : String(error) }
      }

      const result = await loadPlugin(
        { id: pluginId, dirPath: finalPath, manifest },
        deps.toolRegistry,
        deps.skillStore,
      )

    // Transactional contract: if ANY tool or skill failed to load, roll back
    // everything (unregister anything that did register, remove the plugin
    // directory) and return a typed failure. The agent must not be able to
    // see `success: true` while only half the plugin's capabilities exist —
    // that is exactly the inconsistent-state bug that left agents claiming
    // plugin tools they didn't have.
    if (result.errors.length > 0) {
      deps.toolRegistry.unregisterByPlugin(pluginId)
      deps.skillStore.removeByPlugin(pluginId)
      try { await rm(finalPath, { recursive: true, force: true }) } catch { /* best-effort */ }
      return {
        success: false,
        error: `Plugin "${pluginId}" failed to install cleanly — rolled back. ${result.errors.length} error(s):\n  • ${result.errors.join('\n  • ')}`,
      }
    }

    try { await deps.refreshAllAgentTools() } catch (err) {
      console.error(`[plugins] refreshAllAgentTools failed after install "${pluginId}":`, err)
    }
    try { await refreshPluginCatalogs(deps) }
    catch (err) { console.error('[plugins] contribution catalog refresh failed:', err) }
    await deps.catalog.reload()
    deps.notifyPluginsChanged({
      action: 'installed', pluginId: pluginId,
      tools: result.tools, skills: result.skills,
    })

      // C3: drop the registry cache so the next /api/plugins/registry GET shows
      // this plugin with `installed: true` instead of waiting up to 5 min.
      invalidateRegistryCache()

      return {
        success: true,
        data: {
          id: pluginId,
          url: resolved.url,
          tools: result.tools,
          skills: result.skills,
          manifest,
        },
      }
    })
}

const updatePlugin = (deps: PluginManagerDeps) => async (rawPluginId: string): Promise<PluginManagerResult> => {
    if (!deps.mutationsEnabled) return { success: false, error: 'Plugin mutations are disabled for this deployment' }
    const pluginId = rawPluginId.trim()
    if (!VALID_PLUGIN_ID.test(pluginId)) return { success: false, error: `Invalid plugin name "${pluginId}"` }

    // B2: serialise per pluginId so concurrent update_plugin calls on the
    // same plugin don't race on `.prev` cp + git pull.
    return chainFor(pluginId).run(async () => {
    const dirPath = join(deps.pluginsDir, pluginId)
    const prevPath = `${dirPath}.prev`
    try {
      const s = await stat(dirPath)
      if (!s.isDirectory()) return { success: false, error: `Plugin "${pluginId}" is not installed` }
    } catch {
      return { success: false, error: `Plugin "${pluginId}" is not installed` }
    }

    let catalogBeforeUpdate
    try {
      catalogBeforeUpdate = await scanPlugins(deps.pluginsDir)
      resolvePluginLoadOrder(catalogBeforeUpdate)
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : String(error) }
    }

    // Real rollback contract: copy current plugin to <ns>.prev BEFORE any
    // mutation. If anything fails (pull, manifest, loadPlugin), restore from
    // .prev so the operator never loses a working install. install_plugin
    // already gets this for free (no prior state); update_plugin used to
    // rm -rf on partial failure, which destroyed the working version
    // because of one bad tool in the new revision.
    //
    // Existing .prev sibling means a prior update crashed mid-rollback —
    // refuse rather than clobber the recovery copy.
    try {
      const s = await stat(prevPath)
      if (s) {
        return {
          success: false,
          error: `Plugin "${pluginId}" has an orphan .prev sibling at ${prevPath} from a prior failed update. Inspect + remove it before retrying update_plugin.`,
        }
      }
    } catch { /* not present — proceed */ }

    const cp = await $`cp -R ${dirPath} ${prevPath}`.quiet().nothrow()
    if (cp.exitCode !== 0) {
      // Original is untouched; just surface the failure.
      try { await rm(prevPath, { recursive: true, force: true }) } catch { /* clean partial cp */ }
      return { success: false, error: `Could not snapshot plugin for rollback: ${formatShellError(cp, 'cp -R')}` }
    }

    // Helper: restore from .prev. Re-runs loadPlugin against the restored
    // directory so tool + skill registries return to the prior state.
    // Narrow window (sub-ms): between the unregister-by-plugin call and
    // the post-restore loadPlugin, an in-flight agent eval could observe
    // the plugin as empty. Acceptable — alternative is a per-plugin mutex
    // primitive that the rest of the registry doesn't have today.
    const restoreFromPrev = async (): Promise<string | null> => {
      deps.toolRegistry.unregisterByPlugin(pluginId)
      deps.skillStore.removeByPlugin(pluginId)
      try { await rm(dirPath, { recursive: true, force: true }) } catch { /* might be partial */ }
      try {
        await rename(prevPath, dirPath)
      } catch (err) {
        return `Restore failed during rename(.prev → plugin): ${err instanceof Error ? err.message : String(err)}. Manual recovery: mv ${prevPath} ${dirPath}.`
      }
      const restoredManifest = await readManifest(dirPath)
      const restored = await loadPlugin(
        { id: pluginId, dirPath, manifest: restoredManifest },
        deps.toolRegistry,
        deps.skillStore,
      )
      if (restored.errors.length > 0) {
        return `Restore loadPlugin reported errors (plugin on disk but registry partial): ${restored.errors.join('; ')}`
      }
      return null
    }

    const pull = await $`git -C ${dirPath} pull --ff-only`.quiet().nothrow()
    if (pull.exitCode !== 0) {
      // No registry mutation yet; just drop .prev and surface error.
      try { await rm(prevPath, { recursive: true, force: true }) } catch { /* best-effort */ }
      return { success: false, error: `git pull failed: ${formatShellError(pull, 'git pull')}` }
    }

    let manifest: PluginManifest
    try {
      manifest = await readManifest(dirPath)
      if (manifest.descriptor.id !== pluginId) {
        throw new Error(`updated descriptor.id ${manifest.descriptor.id} does not match installed plugin id ${pluginId}`)
      }
      resolvePluginLoadOrder(catalogBeforeUpdate.map(plugin =>
        plugin.id === pluginId ? { id: pluginId, dirPath, manifest } : plugin,
      ))
    } catch (error) {
      const restoreErr = await restoreFromPrev()
      const reason = error instanceof Error ? error.message : String(error)
      return {
        success: false,
        error: `Plugin "${pluginId}" has an invalid update and was rolled back: ${reason}${restoreErr ? ` (rollback also failed: ${restoreErr})` : ''}`,
      }
    }

    // The candidate manifest and dependency graph are valid. Replace the
    // runtime contributions only after those read-only checks complete.
    deps.toolRegistry.unregisterByPlugin(pluginId)
    deps.skillStore.removeByPlugin(pluginId)

    const result = await loadPlugin(
      { id: pluginId, dirPath, manifest },
      deps.toolRegistry,
      deps.skillStore,
    )

    // Transactional contract: if any errors, restore from .prev so the
    // operator's working install survives a bad upstream commit. activePlugins
    // is untouched (we never scrubbed) so rooms reactivate cleanly.
    if (result.errors.length > 0) {
      const restoreErr = await restoreFromPrev()
      const restoreNote = restoreErr ? ` (rollback also failed: ${restoreErr})` : ' — rolled back to previous version.'
      return {
        success: false,
        error: `Plugin "${pluginId}" failed to update cleanly${restoreNote} ${result.errors.length} error(s):\n  • ${result.errors.join('\n  • ')}`,
      }
    }

    // Success: drop the .prev snapshot.
    try { await rm(prevPath, { recursive: true, force: true }) }
    catch (err) { console.warn(`[plugins] failed to clean .prev snapshot for "${pluginId}":`, err) }

    try { await deps.refreshAllAgentTools() } catch (err) {
      console.error(`[plugins] refreshAllAgentTools failed after update "${pluginId}":`, err)
    }
    try { await refreshPluginCatalogs(deps) }
    catch (err) { console.error('[plugins] contribution catalog refresh failed:', err) }
    await deps.catalog.reload()
    deps.notifyPluginsChanged({
      action: 'updated', pluginId: pluginId,
      tools: result.tools, skills: result.skills,
    })

    return {
      success: true,
      data: {
        id: pluginId,
        tools: result.tools,
        skills: result.skills,
        manifest,
        stdout: pull.stdout.toString().trim(),
      },
    }
    })  // chainFor.run
}

const uninstallPlugin = (deps: PluginManagerDeps) => async (rawPluginId: string): Promise<PluginManagerResult> => {
    if (!deps.mutationsEnabled) return { success: false, error: 'Plugin mutations are disabled for this deployment' }
    const pluginId = rawPluginId.trim()
    if (!VALID_PLUGIN_ID.test(pluginId)) return { success: false, error: `Invalid plugin name "${pluginId}"` }

    // B2: serialise per pluginId so concurrent uninstall + install / update
    // on the same pluginId can't interleave.
    return chainFor(pluginId).run(async () => {
    const dirPath = join(deps.pluginsDir, pluginId)
    try {
      const s = await stat(dirPath)
      if (!s.isDirectory()) return { success: false, error: `Plugin "${pluginId}" is not installed` }
    } catch {
      return { success: false, error: `Plugin "${pluginId}" is not installed` }
    }

    try {
      const plugins = await scanPlugins(deps.pluginsDir)
      const dependents = plugins.filter(plugin =>
        plugin.id !== pluginId
        && plugin.manifest.descriptor.dependencies.some(dependency => dependency.id === pluginId),
      )
      if (dependents.length > 0) {
        return {
          success: false,
          error: `Plugin "${pluginId}" is required by: ${dependents.map(plugin => plugin.id).sort().join(', ')}`,
        }
      }
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : String(error) }
    }

    // Step 1: scrub activePlugins across every room before tearing down the
    // registry. Order matters — once tools/skills are unregistered, an
    // agent eval against an active room with a stale activePlugins entry
    // would see the plugin's resolved-to-empty surface and behave oddly.
    // Scrubbing first means rooms transition cleanly from "active with
    // tools" to "no longer active" with no intermediate broken state.
    const scrubbed = await deps.scrubActivePlugins(pluginId)

    // Step 2: registry teardown. unregisterByPlugin returns the keys that
    // were removed so we can report and audit. Both are synchronous so
    // there's no half-state window between them.
    const removedTools = deps.toolRegistry.unregisterByPlugin(pluginId)
    const removedSkills = deps.skillStore.removeByPlugin(pluginId)

    // Step 3: refresh agent surfaces so live evals see the new state on
    // their next call. refreshTools is idempotent; an error here means
    // some agent's tool list is stale until next spawn — log loudly,
    // don't fail the uninstall (the registry teardown already succeeded
    // and rolling back would leave a worse partial state).
    try { await deps.refreshAllAgentTools() } catch (err) {
      console.error(`[plugins] refreshAllAgentTools failed after uninstall "${pluginId}":`, err)
    }
    // Step 4: remove the plugin before refreshing filesystem-derived catalogs.
    // If this fails the runtime state is consistent (registry
    // is clean, rooms are scrubbed, agents refreshed) but the directory
    // lingers — operator can rm by hand. Surface as a partial success so
    // the caller knows manual cleanup is needed.
    const rm = await $`rm -rf ${dirPath}`.quiet().nothrow()
    if (rm.exitCode !== 0) {
      return {
        success: false,
        error: `Unregistered from runtime + scrubbed ${scrubbed.length} room(s), but failed to delete directory: ${formatShellError(rm, 'rm -rf')}`,
      }
    }
    await deps.catalog.reload()
    await refreshPluginCatalogs(deps)

    // Step 5: notify after every deployment catalog reflects removal.
    deps.notifyPluginsChanged({
      action: 'uninstalled', pluginId: pluginId,
      tools: removedTools, skills: removedSkills,
    })

    // C3: drop the registry cache so the next /api/plugins/registry GET shows
    // this plugin with `installed: false` instead of waiting up to 5 min.
    invalidateRegistryCache()

    // B2: cleanup the per-plugin chain entry now that the plugin is gone.
    // Without this, every install/uninstall cycle leaks a chain.
    pluginChains.delete(pluginId)

    return {
      success: true,
      data: {
        id: pluginId,
        removedTools,
        removedSkills,
        // Diagnostic: which rooms were scrubbed and what their new
        // activePlugins lists look like. Useful for auditing + the WS
        // broadcast layer that needs to fan out per-room events.
        scrubbedRooms: scrubbed,
      },
    }
    })  // chainFor.run
}

const listPlugins = (deps: PluginManagerDeps) => async (): Promise<PluginManagerResult> =>
  ({ success: true, data: deps.catalog.list() })

const listAvailablePlugins = (deps: PluginManagerDeps) => async (): Promise<PluginManagerResult> => {
  try {
    return { success: true, data: await deps.catalog.listAvailable() }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err)
    return { success: false, error: `registry fetch failed: ${reason}` }
  }
}

export const createPluginManager = (deps: PluginManagerDeps): PluginManager => ({
  install: installPlugin(deps),
  update: updatePlugin(deps),
  uninstall: uninstallPlugin(deps),
  list: listPlugins(deps),
  listAvailable: listAvailablePlugins(deps),
})
