// Which AC components run as one island. The one rule for it: the runtime's islands (topology.ts) and the N-1 kernel (contingency.ts), which
// asks it of the network an outage would leave, both go by it. Dependency-free, so the N-1 worker threads load it without the Grid runtime.

export interface SynchronousNetwork {
  readonly busCount: number
  /** 1 on a bus of the Norwegian network, 0 on a boundary bus of an external system (GridTables.norwegianBus). */
  readonly norwegianBus: Uint8Array
  /** The synchronous external system whose boundary bus this is, or -1 (GridTables.synchronousExternalOfBus). */
  readonly synchronousExternalOfBus: Int32Array
}

/**
 * Synchronous islands over AC components holding a Norwegian bus: components holding boundary
 * buses of the same synchronous external system run at that system's frequency and form one
 * island. A component without a Norwegian bus lies in no island (−1): an HVDC terminal, which has
 * no AC branch, or a separated boundary bus of a synchronous system whose ties are all open, which
 * that system holds (boundary-separation.ts). Islands are numbered in the order of their first component.
 */
export const synchronousIslandOfComponent = ({ busCount, norwegianBus, synchronousExternalOfBus }: SynchronousNetwork, componentOfBus: Int32Array, componentCount: number): Int32Array => {
  const norwegian = new Uint8Array(componentCount)
  for (let bus = 0; bus < busCount; bus += 1) if (norwegianBus[bus] === 1) norwegian[componentOfBus[bus]!] = 1
  const parent = Int32Array.from({ length: componentCount }, (_, index) => index)
  const find = (node: number): number => {
    let current = node
    while (parent[current] !== current) {
      parent[current] = parent[parent[current]!]!
      current = parent[current]!
    }
    return current
  }
  // The first component met of each external system; every other one of that system joins it.
  const firstOfSystem: number[] = []
  for (let bus = 0; bus < busCount; bus += 1) {
    const system = synchronousExternalOfBus[bus]!, component = componentOfBus[bus]!
    if (system < 0 || norwegian[component] !== 1) continue
    const first = firstOfSystem[system]
    if (first === undefined) firstOfSystem[system] = component
    else parent[find(component)] = find(first)
  }
  // Islands are numbered in the order of their first component, which is the order of their first bus.
  const islandOfRoot = new Int32Array(componentCount).fill(-1)
  const islandOfComponent = new Int32Array(componentCount)
  let count = 0
  for (let component = 0; component < componentCount; component += 1) {
    if (norwegian[component] !== 1) {
      islandOfComponent[component] = -1
      continue
    }
    const root = find(component)
    if (islandOfRoot[root] === -1) {
      islandOfRoot[root] = count
      count += 1
    }
    islandOfComponent[component] = islandOfRoot[root]!
  }
  return islandOfComponent
}
