// The buttons of a driver's panel: which lever each moves, how far, and which keys do the same. Pure.
import type { Data, Named } from '@leitbild/scenario'

export type Button = { readonly name: string; readonly keys: readonly string[]; readonly lever: string; readonly to: 1 | -1 }
/** Those that drive it lie as the keys do, and those that work its bucket or its body lie below. The design site's page has the same keys for them. */
const BUTTONS: readonly Button[] = [
  { name: 'Left', keys: ['KeyA', 'ArrowLeft'], lever: 'turn', to: 1 }, { name: 'Forward', keys: ['KeyW', 'ArrowUp'], lever: 'go', to: 1 }, { name: 'Right', keys: ['KeyD', 'ArrowRight'], lever: 'turn', to: -1 },
  { name: 'Horn', keys: ['KeyH'], lever: 'horn', to: 1 }, { name: 'Back', keys: ['KeyS', 'ArrowDown'], lever: 'go', to: -1 }, { name: 'Brake', keys: ['Space'], lever: 'brake', to: 1 },
  { name: 'Raise the bucket', keys: ['KeyO'], lever: 'lift', to: 1 }, { name: 'Lower the bucket', keys: ['KeyL'], lever: 'lift', to: -1 },
  { name: 'Roll the bucket back', keys: ['KeyU'], lever: 'tilt', to: 1 }, { name: 'Tip the bucket out', keys: ['KeyI'], lever: 'tilt', to: -1 },
  { name: 'Raise the body', keys: ['KeyO'], lever: 'body', to: 1 }, { name: 'Lower the body', keys: ['KeyL'], lever: 'body', to: -1 },
]
const DRIVES: readonly string[] = ['go', 'turn', 'brake', 'horn']
/** The buttons of a machine whose action takes these levers: one it has not is not offered. */
export const buttonsOf = (takes: Named<unknown> = {}): { readonly drives: readonly Button[]; readonly works: readonly Button[] } => {
  const all = BUTTONS.filter(({ lever }) => takes[lever] !== undefined)
  return { drives: all.filter(({ lever }) => DRIVES.includes(lever)), works: all.filter(({ lever }) => !DRIVES.includes(lever)) }
}
/** Where each lever that has a button stands while these are held: at rest where none of its own is, or both are. */
export const leversAt = (buttons: readonly Button[], pressed: readonly string[]): Named<Data> => {
  const at: Record<string, number> = Object.fromEntries(buttons.map(({ lever }) => [lever, 0]))
  for (const { name, lever, to } of buttons) if (pressed.includes(name)) at[lever]! += to
  return at
}
/** The letter of the first key of a button, as a hint on it: "O". */
export const letterOf = ({ keys: [first = ''] }: Button): string => first.replace(/^Key/, '')
