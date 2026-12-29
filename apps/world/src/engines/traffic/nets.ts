// The nets of roads that sessions drive on: the lanes, meeting places and router of an area, worked out once and read by every session with traffic
// there. This is all that this engine holds between sessions, and it is worked out of its files alone: never anything of a session. The cars,
// the places they hold and all that a session changes are in its own law. A net that one session drives on is held; with the last of them it goes.
import { type Net, netIn, type Roads } from '@leitbild/street'

const held = new Map<string, { readonly net: Promise<Net>; users: number }>()
/** How many are held now. */
export const netsHeld = (): number => held.size

/** The whole net of these roads. A town takes seconds: between two squares the engines of other sessions in this worker go on. */
export const wholeNet = async (roads: Roads): Promise<Net> => {
  const net = netIn(roads)
  do await new Promise(goesOn => setTimeout(goesOn, 0)); while (net.grow())
  return net
}

/** The net `of` an edition of the map and the squares of an area, for whoever drives on it and changes nothing of it. `roads` reads its roads, where
 *  nobody has it yet. After `letGo` this one drives on it no more. */
export const sharedNet = async (of: string, roads: () => Promise<Roads>): Promise<{ readonly net: Net; readonly letGo: () => void }> => {
  const one = held.get(of) ?? { net: roads().then(wholeNet), users: 0 }
  held.set(of, one)
  one.users += 1
  let isOn = true
  const letGo = (): void => {
    if (!isOn) return
    isOn = false, one.users -= 1
    if (one.users === 0) held.delete(of)
  }
  try { return { net: await one.net, letGo } } catch (failure) { letGo(); throw failure }
}
