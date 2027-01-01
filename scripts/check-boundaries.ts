import { relative, resolve, sep } from 'node:path'
import { existsSync } from 'node:fs'

interface Boundary {
  readonly owner: string
  readonly root: string
  readonly forbidden: ReadonlyArray<RegExp>
  /** Folders of the app that are no source of its own: packages installed, working files, a build. */
  readonly skip?: RegExp
}

const repositoryRoot = resolve(import.meta.dir, '..')
const appImport = (names: string): RegExp => new RegExp(`(?:from\\s*|import\\s*)[('"\\x60][^'"\\x60]*apps/(?:${names})(?:/|['"\\x60])`)
const packageImport = (names: string): RegExp => new RegExp(`(?:from\\s*|import\\s*)[('"\\x60]@leitbild/(?:${names})(?:/|['"\\x60])`)

const boundaries: ReadonlyArray<Boundary> = [
  { owner: 'Knowledge', root: resolve(repositoryRoot, 'packages/knowledge'), forbidden: [appImport('world|agents|leitbild|planning|synergon|leitfaden'), packageImport('world|agents|host|planning|contracts|module-runtime')] },
  { owner: 'World', root: resolve(repositoryRoot, 'apps/world'), forbidden: [appImport('agents|leitbild|planning|synergon|leitfaden'), packageImport('agents|host|planning')] },
  // What World's scenarios stand on takes nothing from World's old pages, and neither does the drawing, which both sides take, nor World's core.
  ...['session-server', 'engines', 'scenarios', 'views', 'drawing', 'core/model', 'core/observation', 'core/plugins', 'features'].map((folder): Boundary => ({ owner: `World's ${folder}`, root: resolve(repositoryRoot, 'apps/world/src', folder), forbidden: [/(?:from\s*|import\s*)[('"\x60](?:\.\.\/)+ui\//], skip: /(?:^|[\\/])dist[\\/]/ })),
  // The laws of an engine lie with it, in its folder: it takes nothing from the old plugin, which takes them from there. (Its tests may hold one against the other.)
  ...['dispatch', 'fire', 'grid', 'monitor', 'quarry', 'rail', 'weather'].map((engine): Boundary => ({ owner: `The engine ${engine}`, root: resolve(repositoryRoot, 'apps/world/src/engines', engine), forbidden: [/(?:from\s*|import\s*)[('"\x60](?:\.\.\/)+plugins\//], skip: /(?:^|[\\/])test[\\/]|\.test\.ts$/ })),
  // What makes Norway's grid model out of public data stands by itself: the old plugin may take from it, and not the other way.
  { owner: "The grid's workshop", root: resolve(repositoryRoot, 'apps/world/src/grid-workshop'), forbidden: [/(?:from\s*|import\s*)[('"\x60](?:\.\.\/)+(?:plugins|ui)\//] },
  { owner: 'Agents', root: resolve(repositoryRoot, 'apps/agents'), forbidden: [appImport('world|leitbild|planning|synergon|leitfaden'), packageImport('world|host|planning')] },
  // An AI in a role and the assistant's conversations stand on neither the Rooms nor their agents.
  ...['in-a-role', 'conversation'].map((folder): Boundary => ({ owner: `Agents' ${folder}`, root: resolve(repositoryRoot, 'apps/agents/src', folder), forbidden: [/(?:from\s*|import\s*)[('"\x60](?:\.\.\/)+(?:agents|core\/rooms)\//] })),
  { owner: 'Planning', root: resolve(repositoryRoot, 'apps/planning'), forbidden: [appImport('world|agents|leitbild|synergon|leitfaden'), packageImport('world|agents|host')] },
  { owner: 'Leitbild Host', root: resolve(repositoryRoot, 'apps/leitbild'), forbidden: [appImport('world|agents|planning|synergon|leitfaden'), packageImport('world|agents|planning')] },
  { owner: 'Contracts', root: resolve(repositoryRoot, 'packages/contracts'), forbidden: [appImport('world|agents|leitbild|planning|synergon|leitfaden'), packageImport('world|agents|host|planning')] },
  { owner: 'Components', root: resolve(repositoryRoot, 'packages/components'), forbidden: [appImport('world|agents|leitbild|planning|synergon|leitfaden'), packageImport('world|agents|host|planning|contracts|module-runtime|procmd|knowledge')] },
  { owner: 'Procmd', root: resolve(repositoryRoot, 'packages/procmd'), forbidden: [appImport('world|agents|leitbild|planning|synergon|leitfaden'), packageImport('world|agents|host|planning|contracts|module-runtime')] },
  { owner: 'Street', root: resolve(repositoryRoot, 'packages/street'), forbidden: [appImport('world|agents|leitbild|planning|synergon|leitfaden'), packageImport('world|agents|host|planning|contracts|module-runtime|procmd|components|knowledge')] },
  { owner: 'Sea', root: resolve(repositoryRoot, 'packages/sea'), forbidden: [appImport('world|agents|leitbild|planning|synergon|leitfaden'), packageImport('world|agents|host|planning|contracts|module-runtime|procmd|components|knowledge|street'), /(?:from\s*|import\s*)[('"\x60](?:@shared\/|(?:\.\.\/)+(?:components|map|street|contracts|knowledge|procmd)\/)/] },
  { owner: 'Map', root: resolve(repositoryRoot, 'packages/map'), forbidden: [appImport('world|agents|leitbild|planning|synergon|leitfaden'), packageImport('world|agents|host|planning|contracts|module-runtime|procmd|components|knowledge|street')] },
  { owner: 'Schedule', root: resolve(repositoryRoot, 'packages/schedule'), forbidden: [appImport('world|agents|leitbild|planning|synergon|leitfaden'), packageImport('world|agents|host|planning|procmd|components|knowledge|street|sea|map|scenario')], skip: /^node_modules\// },
  // Workplace is the laws of machines that work in one ground, as the design site wrote them: it uses the shared components' types and nothing else.
  { owner: 'Workplace', root: resolve(repositoryRoot, 'packages/workplace'), forbidden: [appImport('world|agents|leitbild|planning|synergon|leitfaden'), packageImport('world|agents|host|planning|contracts|module-runtime|procmd|components|knowledge')] },
  // Scenario is the model as code, and pure: it uses no app and no other package, by name or by path.
  { owner: 'Scenario', root: resolve(repositoryRoot, 'packages/scenario'), forbidden: [appImport('.+'), packageImport('.+'), /(?:from\s*|import\s*)[('"\x60](?:@shared\/|(?:\.\.\/){2,})/], skip: /^node_modules\// },
  // View is what every view of a session needs: it uses the model as code and nothing else, by name or by path.
  { owner: 'View', root: resolve(repositoryRoot, 'packages/view'), forbidden: [appImport('.+'), packageImport('(?!scenario[\'"\\x60])[^\'"\\x60]+'), /(?:from\s*|import\s*)[('"\x60](?:@shared\/|node:|svelte|(?:\.\.\/){2,})/], skip: /^node_modules\// },
  // Synergon uses packages (components, street, map, sea, scenario and view) and no app. Its component page reads the plant simulation's
  // types as files where World keeps them (apps/synergon/generator/component-cards.ts, at build time): data, not code.
  { owner: 'Synergon', root: resolve(repositoryRoot, 'apps/synergon'), forbidden: [appImport('world|agents|leitbild|planning|leitfaden'), packageImport('world|agents|host|planning')], skip: /^(node_modules|work|private|dist)\// },
  // Leitfaden stands alone: it knows the other two sites only as addresses.
  { owner: 'Leitfaden', root: resolve(repositoryRoot, 'apps/leitfaden'), forbidden: [appImport('world|agents|leitbild|planning|synergon'), packageImport('.+')], skip: /^(node_modules|dist)\// },
]

const sourceGlob = new Bun.Glob('**/*.{ts,tsx,svelte}')
const scanBoundary = async (boundary: Boundary): Promise<ReadonlyArray<string>> => {
  const violations: string[] = []
  if (!existsSync(boundary.root)) return violations
  for await (const localPath of sourceGlob.scan({ cwd: boundary.root, onlyFiles: true })) {
    if (boundary.skip?.test(localPath)) continue
    const absolutePath = resolve(boundary.root, localPath)
    const content = await Bun.file(absolutePath).text()
    for (const forbidden of boundary.forbidden) {
      if (forbidden.test(content)) violations.push(`${boundary.owner}: ${relative(repositoryRoot, absolutePath).split(sep).join('/')}`)
    }
  }
  return violations
}

const violations = (await Promise.all(boundaries.map(scanBoundary))).flat()
if (violations.length > 0) {
  console.error('Application boundary violations:')
  for (const violation of violations) console.error(`- ${violation}`)
  process.exit(1)
}

const browserPluginBuild = await Bun.build({
  entrypoints: [resolve(repositoryRoot, 'apps/world/src/ui/plugin-loader.ts')],
  target: 'browser',
  splitting: true,
  write: false,
})
if (!browserPluginBuild.success) {
  console.error('World browser plugin boundary violations:')
  for (const log of browserPluginBuild.logs) console.error(log)
  process.exit(1)
}
console.log('Application boundaries are intact.')
