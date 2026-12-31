import type { KnowledgeSnapshot } from './index.ts'

/** The group whose pages everybody may read. A page lies in it when neither the page nor an index above it names another. */
export const PUBLISHED = 'published'
const groupName = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** The group that a page names for itself: `in: harbour-study` between the two lines of dashes at its head. */
export const namedGroup = (path: string, content: string): string | undefined => {
  const lines = content.split(/\r?\n/)
  // A head that is nearly one would leave a page open that somebody meant to close.
  if (lines[0] !== '---' && /^\s*-{3}\s*$/.test(lines[0]!)) throw new Error(`${path}: its first line must be exactly ---`)
  const end = lines[0] === '---' ? lines.indexOf('---', 1) : -1
  const said = lines.slice(1, Math.max(end, 1)).filter(line => /^\s*in\s*:/i.test(line))
  if (said.length === 0) return undefined
  const name = said[0]!.slice(said[0]!.indexOf(':') + 1).trim()
  if (said.length > 1 || !said[0]!.startsWith('in:') || !groupName.test(name)) throw new Error(`${path} must name one group, as "in: harbour-study", in small letters, digits and hyphens: ${said.join(', ')}`)
  return name
}

/** Says of each page which group it lies in: the one it names, else the one of the nearest index above it. */
export const groupsOf = (documents: KnowledgeSnapshot['documents']): ReadonlyMap<string, string> => {
  const named = new Map(documents.map(({ path, content }) => [path, namedGroup(path, content)]))
  const above = (path: string): string => {
    const folders = path.split('/').slice(0, path.endsWith('/index.md') ? -2 : -1)
    for (let deep = folders.length; deep >= 0; deep--) {
      const group = named.get([...folders.slice(0, deep), 'index.md'].join('/'))
      if (group !== undefined) return group
    }
    return PUBLISHED
  }
  return new Map(documents.map(({ path }) => [path, named.get(path) ?? above(path)]))
}
