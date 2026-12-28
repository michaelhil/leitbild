// How many digits a display writes after the point: `decimals`, beside the unit of a row or of a variable in its drawing, a whole number from
// 0 to 6. It is the display's own data and no name of the form, so it is held to that here. It changes what is written and nothing else. Pure.
import type { Data, Definition } from '@leitbild/scenario'

type Fault = { readonly in: string; readonly why: string }
const faultsIn = (x: Data, here: string): readonly Fault[] => {
  if (typeof x !== 'object' || x === null) return []
  if (Array.isArray(x)) return x.flatMap((one, i) => faultsIn(one, `${here}[${i}]`))
  const { decimals, decades } = x as { readonly decimals?: Data; readonly decades?: Data }, faults = Object.entries(x).flatMap(([name, one]) => faultsIn(one, `${here}.${name}`))
  if (decimals === undefined) return faults
  if (typeof decimals !== 'number' || !Number.isInteger(decimals) || decimals < 0 || decimals > 6) return [{ in: here, why: `"decimals" is ${JSON.stringify(decimals)}, and is a whole number from 0 to 6, or left out` }, ...faults]
  return decades === undefined ? faults : [{ in: here, why: 'it says "decimals" and "decades": a number over decades is written as a power of ten, so say one of them' }, ...faults]
}
/** What is wrong with the digits that a definition says, where it is one of a display. `of`: the definition of a name. */
export const decimalsWrong = (definition: Definition, of: (name: string) => Definition | undefined): readonly Fault[] => {
  const chain: Definition[] = []
  for (let one: Definition | undefined = definition; one !== undefined && !chain.includes(one); one = one.of === undefined ? undefined : of(one.of.split('#')[0]!)) chain.push(one)
  if (!chain.some(({ visuals }) => visuals?.display !== undefined)) return []
  return ['drawing', 'values'].flatMap(name => faultsIn(definition.properties?.[name]?.is ?? null, `properties.${name}.is`))
}
