import type { Plugin } from './types.ts'

interface Version {
  readonly major: number
  readonly minor: number
  readonly patch: number
}

const parseVersion = (value: string): Version => {
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(value)
  if (!match) throw new Error(`unsupported plugin version ${value}`)
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) }
}

const compareVersions = (left: Version, right: Version): number =>
  left.major - right.major || left.minor - right.minor || left.patch - right.patch

export const satisfiesPluginVersion = (version: string, range: string): boolean => {
  const actual = parseVersion(version)
  if (!range.startsWith('^')) return compareVersions(actual, parseVersion(range)) === 0

  const minimum = parseVersion(range.slice(1))
  if (compareVersions(actual, minimum) < 0) return false
  if (minimum.major > 0) return actual.major === minimum.major
  if (minimum.minor > 0) return actual.major === 0 && actual.minor === minimum.minor
  return actual.major === 0 && actual.minor === 0 && actual.patch === minimum.patch
}

/** Validates plugin identity/dependencies and returns a deterministic dependency-first order. */
export const resolvePluginLoadOrder = (plugins: ReadonlyArray<Plugin>): ReadonlyArray<Plugin> => {
  const byId = new Map<string, Plugin>()
  for (const plugin of plugins) {
    if (byId.has(plugin.id)) throw new Error(`duplicate plugin id ${plugin.id}`)
    byId.set(plugin.id, plugin)
  }

  for (const plugin of plugins) {
    for (const dependency of plugin.manifest.descriptor.dependencies) {
      const installed = byId.get(dependency.id)
      if (!installed) {
        throw new Error(`Plugin ${plugin.id} requires missing plugin ${dependency.id} ${dependency.versionRange}`)
      }
      if (!satisfiesPluginVersion(installed.manifest.descriptor.version, dependency.versionRange)) {
        throw new Error(
          `Plugin ${plugin.id} requires ${dependency.id} ${dependency.versionRange}, installed version is ${installed.manifest.descriptor.version}`,
        )
      }
    }
  }

  const ordered: Plugin[] = []
  const visiting = new Set<string>()
  const visited = new Set<string>()
  const visit = (plugin: Plugin): void => {
    if (visited.has(plugin.id)) return
    if (visiting.has(plugin.id)) {
      throw new Error(`Plugin dependency cycle includes ${plugin.id}`)
    }
    visiting.add(plugin.id)
    for (const dependency of plugin.manifest.descriptor.dependencies) {
      visit(byId.get(dependency.id)!)
    }
    visiting.delete(plugin.id)
    visited.add(plugin.id)
    ordered.push(plugin)
  }
  for (const plugin of [...plugins].sort((left, right) => left.id.localeCompare(right.id))) visit(plugin)
  return ordered
}
