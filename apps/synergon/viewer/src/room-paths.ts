import { earlyFetch } from "./room-early.ts";
// One address scheme on both sites: the API under /api, the page at / with ?scene= (scene-address.ts).
export const API = "/api";
export const apiRoot = (id:string) => API + "/scenes/" + encodeURIComponent(id);
/** True on the public site once publicSite() has answered (GET /api/health reports public: true there). */
export let PUBLIC_ROOM = false;
let probe: Promise<{ public?: boolean; examples?: string } | null> | undefined;
const health = () => probe ??= earlyFetch(API + "/health", { cache: "no-store" }).then(r => r.json()).catch(() => null);
export function publicSite(): Promise<boolean> {
  return health().then(j => (PUBLIC_ROOM = j?.public === true));
}
/** The id of the site's Examples scene, which "Open demo" opens (GET /api/health); null when the site does not say. */
export const examplesScene = () => health().then(j => typeof j?.examples === "string" ? j.examples : null);
