// How a definition is written into a file: what fits on one line stands on one line, so that a file is read as a table is read.

const WIDTH = 160
export const writtenAsText = (x: unknown, indent = ''): string => {
  const short = (y: unknown): string => Array.isArray(y) ? `[${y.map(short).join(', ')}]`
    : typeof y === 'object' && y !== null ? (Object.keys(y).length === 0 ? '{}' : `{ ${Object.entries(y).map(([name, z]) => `${JSON.stringify(name)}: ${short(z)}`).join(', ')} }`)
    : JSON.stringify(y)
  const one = short(x)
  if (indent !== '' && indent.length + one.length <= WIDTH || typeof x !== 'object' || x === null) return one
  const inside = `${indent}  `
  if (Array.isArray(x)) return `[\n${x.map(y => inside + writtenAsText(y, inside)).join(',\n')}\n${indent}]`
  return `{\n${Object.entries(x).map(([name, y]) => `${inside}${JSON.stringify(name)}: ${writtenAsText(y, inside)}`).join(',\n')}\n${indent}}`
}
