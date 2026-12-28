// How many digits a display writes after the point: `decimals`, beside the unit of a row or of a variable in its drawing, a whole number from
// 0 to 6. Any visual says the same of what it shows: `"decimals": {"frequency": 3}`, by the names under its `shows`. It is the view's own data and no name of the form, so it is held to that here. It changes what is written and nothing else. Pure.
import type { Data, Definition } from '@leitbild/scenario'

type Fault = { readonly in: string; readonly why: string }
const isDigits = (x: Data | undefined): boolean => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 6
const faultsIn = (x: Data, here: string): readonly Fault[] => {
  if (typeof x !== 'object' || x === null) return []
  if (Array.isArray(x)) return x.flatMap((one, i) => faultsIn(one, `${here}[${i}]`))
  const { decimals, decades } = x as { readonly decimals?: Data; readonly decades?: Data }, faults = Object.entries(x).flatMap(([name, one]) => faultsIn(one, `${here}.${name}`))
  if (decimals === undefined) return faults
  if (!isDigits(decimals)) return [{ in: here, why: `"decimals" is ${JSON.stringify(decimals)}, and is a whole number from 0 to 6, or left out` }, ...faults]
  return decades === undefined ? faults : [{ in: here, why: 'it says "decimals" and "decades": a number over decades is written as a power of ten, so say one of them' }, ...faults]
}
/** What is wrong with the digits that the visuals of a definition say. */
const visualsWrong = ({ visuals = {} }: Definition): readonly Fault[] => Object.entries(visuals).flatMap(([sort, { decimals, shows }]) => {
  if (decimals === undefined) return []
  const here = `visuals.${sort}.decimals`
  if (typeof decimals !== 'object' || decimals === null || Array.isArray(decimals)) return [{ in: here, why: 'it says for each name under "shows" how many digits: {"frequency": 3}' }]
  return Object.entries(decimals).flatMap(([name, digits]) => [
    ...(Object.hasOwn((shows ?? {}) as object, name) ? [] : [{ in: here, why: `"${name}" is no name under "shows"` }]),
    ...(isDigits(digits as Data) ? [] : [{ in: here, why: `"${name}" is ${JSON.stringify(digits)}, and is a whole number from 0 to 6` }]),
  ])
})
/** What is wrong with the digits that a definition says: in its visuals, and in its drawing and rows where it is one of a display. `of`: the definition of a name. */
export const decimalsWrong = (definition: Definition, of: (name: string) => Definition | undefined): readonly Fault[] => {
  const chain: Definition[] = [], wrong = visualsWrong(definition)
  for (let one: Definition | undefined = definition; one !== undefined && !chain.includes(one); one = one.of === undefined ? undefined : of(one.of.split('#')[0]!)) chain.push(one)
  if (!chain.some(({ visuals }) => visuals?.display !== undefined)) return wrong
  return [...wrong, ...['drawing', 'values'].flatMap(name => faultsIn(definition.properties?.[name]?.is ?? null, `properties.${name}.is`))]
}
