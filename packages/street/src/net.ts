// The lanes, meeting places and router of some roads: all that a drive reads and never writes, so that one can carry many drives.
import { addLanes, lanesIn, type Lanes } from "./lanes.ts";
import type { Roads } from "./roads.ts";
import { routerOf, type Router } from "./routes.ts";
import { GRIP, type Conditions } from "./traffic.ts";
import { addZones, zonesIn, type Zones } from "./zones.ts";

/** While drives are on it, its roads take no more parcels (`addRoads`): a drive without a net on the same roads could `fill`, and would change the
 *  roads under the others. Nothing checks that. */
export interface Net { readonly roads: Roads; readonly lanes: Lanes; readonly zones: Zones; readonly router: Router }
/** A net with nothing in it yet. `grow` takes the next parcel of the roads in, and says whether there was one: a big place takes seconds, and
 *  whoever makes it can do something else between two parcels. A net that one drive is to have as its `own` is made of `Roads` read for it alone, not of those of
 *  a shared one: a parcel is put into the roads themselves. */
export function netIn(roads: Roads, conditions: Conditions = "dry"): Net & { grow(): boolean } {
  const lanes = lanesIn(GRIP[conditions]), zones = zonesIn(), router = routerOf(roads, lanes);
  return { roads, lanes, zones, router, grow() { if (lanes.fills >= roads.fills.length) return false; addLanes(roads, lanes); addZones(roads, lanes, zones); router.grow(); return true; } };
}
/** The whole net of the roads, for drives in these conditions. */
export function netOf(roads: Roads, conditions: Conditions = "dry"): Net { const net = netIn(roads, conditions); while (net.grow()); return net; }
