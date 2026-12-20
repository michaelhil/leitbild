// ============================================================================
// Plugin registry resolver — discovers available plugins on GitHub so the UI
// can show a browsable list (alongside what's installed).
//
// Sources are configured via LEITBILD_PLUGIN_SOURCES (comma-separated). Each
// entry is one of:
//   - `<owner>`         — list `<owner>/leitbild-plugin-*` repos
//   - `<owner>/<repo>`  — a single specific plugin repo
//
// Default: `leitbild-plugins` (the canonical org once it exists).
//
// The exposed `name` is the canonical install namespace — the repo basename
// with any `leitbild-plugin-` prefix stripped. This matches what install_plugin
// writes under pluginsDir (manifest.name first; stripped basename fallback —
// for canonical plugins the two agree). Downstream consumers can do straight
// equality against installed-plugin namespaces; no prefix-stripping shims.
//
// GitHub API is hit unauthenticated (60 req/hr) by default; set
// LEITBILD_GH_TOKEN to lift to 5000/hr (the same token bug-reporting uses).
// Results are cached for 5 min so the UI Browse view doesn't hammer the API.
// ============================================================================

const PREFIX = 'leitbild-plugin-'
const stripPluginPrefix = (value: string): string => value.replace(/^leitbild-plugin-/, '')
const CACHE_TTL_MS = 5 * 60_000

export interface RegistryPlugin {
  readonly name: string         // canonical install namespace (stripped repo basename)
  readonly repoName: string     // unstripped GitHub repo name (for display + diagnostics)
  readonly source: string       // "owner/repo"
  readonly repoUrl: string      // https URL
  readonly description: string
}

interface CacheEntry {
  readonly fetchedAt: number
  readonly plugins: ReadonlyArray<RegistryPlugin>
}

let cache: CacheEntry | null = null

const parseSources = (raw: string | undefined): ReadonlyArray<string> => {
  const fallback = ['leitbild-plugins']
  if (!raw) return fallback
  const parts = raw.split(',').map(s => s.trim()).filter(Boolean)
  return parts.length > 0 ? parts : fallback
}

// Tokens: registry calls list public repos under arbitrary orgs/users, so
// the right credential is a token with broad public read — NOT the bug-
// reporting PAT which is fine-grained to a single repo and 403s on every
// other endpoint.
//
// Order:
//   1. LEITBILD_PLUGIN_REGISTRY_TOKEN — explicit, intended for this purpose
//   2. unauthenticated — 60 req/hr per IP, fine for a 5-min-cached registry
//
// LEITBILD_GH_TOKEN is intentionally NOT used here — see commit log for
// the symptom (org listing 403'd because the fine-grained scope denied
// every endpoint outside michaelhil/leitbild).
const ghHeaders = (): Record<string, string> => {
  const h: Record<string, string> = {
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'leitbild-plugin-registry',
  }
  const token = process.env.LEITBILD_PLUGIN_REGISTRY_TOKEN
  if (token) h['Authorization'] = `Bearer ${token}`
  return h
}

interface GHRepo {
  name: string
  full_name: string
  description: string | null
  html_url: string
  archived?: boolean
  fork?: boolean
}

const repoToPlugin = (r: GHRepo): RegistryPlugin => ({
  name: stripPluginPrefix(r.name),
  repoName: r.name,
  source: r.full_name,
  repoUrl: r.html_url,
  description: r.description ?? '',
})

// Owners whose repos are ALL treated as plugins (no prefix filter). Anything
// matching `<x>-plugins` is assumed to be a dedicated plugin-hosting org by
// convention — `leitbild-plugins`, `acme-plugins`, etc. Operators putting their
// personal account in LEITBILD_PLUGIN_SOURCES still get the prefix filter so
// random repos don't pollute the registry.
const isPluginOnlyOwner = (owner: string): boolean =>
  /-plugins$/.test(owner) || owner === 'leitbild-plugins'

// Read up to 200 chars of an error body so journal lines carry the
// upstream's actual reason instead of just "HTTP 4xx".
const readErrorSnippet = async (res: Response): Promise<string> => {
  try {
    const t = await res.text()
    return t.slice(0, 200).replace(/\s+/g, ' ').trim()
  } catch { return '' }
}

const fetchOwnerRepos = async (owner: string): Promise<ReadonlyArray<RegistryPlugin>> => {
  // /users/{owner}/repos works for both users and orgs.
  const res = await fetch(`https://api.github.com/users/${encodeURIComponent(owner)}/repos?per_page=100&sort=updated`, {
    headers: ghHeaders(),
  })
  if (!res.ok) {
    const snip = await readErrorSnippet(res)
    console.warn(`[plugins/registry] fetch ${owner} failed: HTTP ${res.status}${snip ? ` body=${snip}` : ''}`)
    return []
  }
  const repos = await res.json() as ReadonlyArray<GHRepo>
  const baseFilter = (r: GHRepo): boolean => !r.archived && !r.fork
  return repos
    .filter(r => baseFilter(r) && (isPluginOnlyOwner(owner) || r.name.startsWith(PREFIX)))
    .map(repoToPlugin)
}

const fetchOneRepo = async (ownerRepo: string): Promise<RegistryPlugin | null> => {
  const res = await fetch(`https://api.github.com/repos/${ownerRepo}`, {
    headers: ghHeaders(),
  })
  if (!res.ok) {
    const snip = await readErrorSnippet(res)
    console.warn(`[plugins/registry] fetch ${ownerRepo} failed: HTTP ${res.status}${snip ? ` body=${snip}` : ''}`)
    return null
  }
  return repoToPlugin(await res.json() as GHRepo)
}

const dedupe = (plugins: ReadonlyArray<RegistryPlugin>): ReadonlyArray<RegistryPlugin> => {
  const seen = new Set<string>()
  const out: RegistryPlugin[] = []
  for (const p of plugins) {
    if (seen.has(p.source)) continue
    seen.add(p.source)
    out.push(p)
  }
  return out
}

export const getAvailablePlugins = async (): Promise<ReadonlyArray<RegistryPlugin>> => {
  const now = Date.now()
  if (cache && now - cache.fetchedAt < CACHE_TTL_MS) return cache.plugins

  const sources = parseSources(process.env.LEITBILD_PLUGIN_SOURCES)
  const all: RegistryPlugin[] = []
  for (const src of sources) {
    if (src.includes('/')) {
      const one = await fetchOneRepo(src)
      if (one) all.push(one)
    } else {
      const list = await fetchOwnerRepos(src)
      all.push(...list)
    }
  }
  const plugins = dedupe(all)
  cache = { fetchedAt: now, plugins }
  return plugins
}

// Test/debug helper — clears the in-memory cache so the next call refetches.
export const invalidateRegistryCache = (): void => { cache = null }
