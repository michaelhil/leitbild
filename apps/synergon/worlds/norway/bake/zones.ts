// From another zone of the same national system (UTM 31 to 36) back to longitude and latitude. Only files cut by municipality need it.
import { lonLat, mercator } from "../../../packages/ground/frame.ts";
/** Every zone is the same map turned to another meridian: read the point as if it lay in zone 33, then turn the world. */
export const backFrom = (zone: number) => (e: number, n: number): [number, number] => { const [lon, lat] = lonLat(...mercator(e, n)); return [lon + (zone - 33) * 6, lat]; };
